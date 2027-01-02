import { createHash } from "node:crypto";
import type { ErrorCode } from "@academic-classes/contracts/errors";
import type { Database, Transaction } from "@academic-classes/db";
import { eq, sql } from "drizzle-orm";
import { ApiError } from "../../http/api-error.js";
import { brokenRule, sqlState } from "../../infrastructure/broken-rule.js";
import { operations } from "./schema.js";

type Operation = {
  /** The Idempotency-Key of the request. */
  key: string;
  kind:
    | "order.create"
    | "proof.submit"
    | "paymentNumber.change"
    | "payment.confirm"
    | "payment.reject"
    | "payment.correct";
  actorId: string;
  /**
   * Everything that was asked. The same key with something else in it is refused. Only a hash is
   * kept, but for ever, so no phone number: there are few enough to try them all.
   */
  asked: unknown;
  /** What the student reads about it. */
  reason?: string;
};

type Steps<T> = {
  /** Checks the person in this transaction. The route's own answer may be a minute old. */
  authorize: (tx: Transaction) => Promise<void>;
  work: (tx: Transaction) => Promise<T>;
  /** The key has done its work before: gives the result of that time, and writes nothing. */
  again: (tx: Transaction) => Promise<T>;
};

const MOST_TRIES = 3;
/** Two transactions were in each other's way. Nothing was saved, so it can simply run again. */
const inTheWay = new Set(["40P01", "40001"]);

/** What a rule of the database means for the person who asked. */
const refusals: Record<string, ErrorCode> = {
  order_closed: "ORDER_CLOSED",
  one_awaiting: "PROOF_PENDING",
  own_order: "OWN_ORDER",
  approval_missing: "SECOND_PERSON_NEEDED",
  incoming_id_once: "TRANSACTION_ID_TAKEN",
  own_transfer_id: "TRANSACTION_ID_TAKEN",
};

/** Thrown when there is nothing to do after all: nothing is saved, not even the key. */
export class NothingToDo<T> extends Error {
  constructor(readonly result: T) {
    super("Nothing to do");
  }
}

/**
 * The only way to change anything about money. One request is one transaction: all of it is saved,
 * or nothing. Sending the same request again, also at the same moment, does the work once.
 */
export async function runOperation<T>(
  db: Database,
  operation: Operation,
  steps: Steps<T>,
): Promise<T> {
  for (let tries = 1; ; tries++) {
    try {
      // Not a stricter level: after waiting for a lock the next query must see what changed.
      return await db.transaction((tx) => runOnce(tx, operation, steps), {
        isolationLevel: "read committed",
      });
    } catch (error) {
      if (error instanceof NothingToDo) return error.result as T;
      const state = sqlState(error) ?? "";
      if (inTheWay.has(state) && tries < MOST_TRIES) continue;
      if (state === "23514" || state === "23505") {
        throw new ApiError(refusals[brokenRule(error) ?? ""] ?? "STATE_CHANGED");
      }
      throw error;
    }
  }
}

async function runOnce<T>(tx: Transaction, operation: Operation, steps: Steps<T>): Promise<T> {
  const { key, kind, actorId, asked, reason } = operation;
  const fingerprint = createHash("sha256").update(JSON.stringify(asked)).digest("hex");
  await steps.authorize(tx);
  // Waits here while the same key is at work in another transaction.
  const added = await tx
    .insert(operations)
    .values({ id: key, kind, actorId, fingerprint, reason })
    .onConflictDoNothing({ target: operations.id })
    .returning({ id: operations.id });
  if (added.length > 0) return steps.work(tx);

  const [before] = await tx.select().from(operations).where(eq(operations.id, key));
  if (
    before?.kind !== kind ||
    before.actorId !== actorId ||
    before.fingerprint !== fingerprint
  ) {
    throw new ApiError("KEY_REUSED");
  }
  return steps.again(tx);
}

/**
 * Locks every order of the operation, and every receipt that is there already. Once for each
 * operation, and before reading what depends on it.
 */
export async function lockOrders(
  tx: Transaction,
  key: string,
  orderIds: string[],
  receiptIds: string[] = [],
) {
  await tx.execute(
    sql`select commerce.lock_rows(${key}, ${sql.param(orderIds)}::uuid[], ${sql.param(receiptIds)}::uuid[])`,
  );
}

/** Lets one transaction at a time through for this name, when there is no row to lock yet. */
export async function takeTurns(tx: Transaction, name: string) {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`commerce.${name}`}, 0))`);
}
