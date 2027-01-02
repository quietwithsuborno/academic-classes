import type { Database, Transaction } from "@academic-classes/db";
import { and, DrizzleQueryError, eq, inArray, sql } from "drizzle-orm";
import {
  jsonb,
  type PgSchema,
  type PgUpdateSetSource,
  smallint,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { z } from "zod";

// Work that must happen after something was saved, also when the server stops in between: the event
// is saved in the same transaction, and the Worker does the rest until it succeeds.

/** The outbox of one module. The tables themselves are in the migrations. */
export const outboxTable = <Type extends string>(
  schema: PgSchema,
  types: readonly [Type, ...Type[]],
) =>
  schema.table("outbox", {
    id: uuid().primaryKey().default(sql`uuidv7()`),
    type: text({ enum: types as [Type, ...Type[]] }).notNull(),
    subjectId: uuid("subject_id").notNull(),
    payload: jsonb().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    status: text({ enum: ["pending", "delivered", "quarantined", "closed"] })
      .notNull()
      .default("pending"),
    tries: smallint().notNull().default(0),
    nextTryAt: timestamp("next_try_at", { withTimezone: true }).notNull().defaultNow(),
    lastError: text("last_error"),
    doneAt: timestamp("done_at", { withTimezone: true }),
  });
export type OutboxTable = ReturnType<typeof outboxTable<string>>;

/**
 * Takes the transaction of the work itself, so neither is ever saved without the other. Names only
 * the columns that the app may write: Drizzle's own insert names every column of the table.
 */
export async function writeEvent<Type extends string>(
  tx: Transaction,
  table: ReturnType<typeof outboxTable<Type>>,
  { type, subjectId, payload }: { type: Type; subjectId: string; payload: object },
) {
  await tx.execute(sql`insert into ${table} (type, subject_id, payload)
    values (${type}, ${subjectId}, ${JSON.stringify(payload)}::jsonb)`);
}

/** What to do with an event. It may come twice, so doing it again must change nothing. */
export type Consumer = (db: Database, payload: unknown) => Promise<void>;

/** Checks the payload first. One that does not fit will never fit, so it is not tried again. */
export const consumer =
  <T>(schema: z.ZodType<T>, work: (db: Database, payload: T) => Promise<unknown>): Consumer =>
  async (db, payload) => {
    await work(db, schema.parse(payload));
  };

export type Outbox = {
  /** For the logs. */
  module: string;
  table: OutboxTable;
  consumers: Record<string, Consumer>;
};

export const BATCH = 20;
/** About an hour, with the pauses below. */
export const MOST_TRIES = 12;
/** If the Worker dies with an event in hand, another one takes it after this time. */
const HELD_SECONDS = 30;
const pauseAfter = (tries: number) => Math.min(5 * 2 ** (tries - 1), 15 * 60);

type Report = {
  /** The event is in quarantine: someone has to look. */
  stuck: (event: { module: string; id: string; type: string; error: unknown }) => void;
  retried: (event: { module: string; id: string; type: string; error: unknown }) => void;
};

/** Delivers the events that are due. Gives how many there were. */
export async function deliverDue(
  db: Database,
  { module, table, consumers }: Outbox,
  report: Report,
): Promise<number> {
  // Counted and pushed back before the work starts. So no transaction stays open for long, and an
  // event that kills the Worker cannot do that for ever.
  const due = db
    .select({ id: table.id })
    .from(table)
    .where(
      and(
        eq(table.status, "pending"),
        sql`${table.nextTryAt} <= now()`,
        // One that only a newer Worker knows waits for that Worker.
        inArray(table.type, Object.keys(consumers)),
      ),
    )
    .orderBy(table.nextTryAt)
    .limit(BATCH)
    .for("update", { skipLocked: true });
  const taken = await db
    .update(table)
    .set({
      tries: sql`${table.tries} + 1`,
      nextTryAt: sql`now() + make_interval(secs => ${HELD_SECONDS})`,
    })
    .where(inArray(table.id, due))
    .returning({
      id: table.id,
      type: table.type,
      payload: table.payload,
      tries: table.tries,
    });

  for (const { id, type, payload, tries } of taken) {
    const finish = (change: PgUpdateSetSource<OutboxTable>) =>
      db
        .update(table)
        .set(change)
        .where(and(eq(table.id, id), eq(table.status, "pending")));
    try {
      if (tries > MOST_TRIES) throw new Error("The Worker stopped every time in the middle of it");
      await consumers[type]?.(db, payload);
      await finish({ status: "delivered", doneAt: sql`now()`, lastError: null });
    } catch (error) {
      const lastError = describe(error);
      if (tries >= MOST_TRIES || error instanceof z.ZodError) {
        await finish({ status: "quarantined", lastError });
        report.stuck({ module, id, type, error });
      } else {
        const nextTryAt = sql`now() + make_interval(secs => ${pauseAfter(tries)})`;
        await finish({ nextTryAt, lastError });
        report.retried({ module, id, type, error });
      }
    }
  }
  return taken.length;
}

/** A working Worker needs seconds. After this someone has to look. */
const LATE_MINUTES = 5;

/**
 * The events that need someone: put aside, or still waiting after a while, also when no Worker knows
 * their type. Two conditions for two queries: one query for both would read every old event.
 */
export const stuckIn = (table: OutboxTable) => ({
  putAside: eq(table.status, "quarantined"),
  late: and(
    eq(table.status, "pending"),
    sql`${table.createdAt} < now() - make_interval(mins => ${LATE_MINUTES})`,
  ),
});

/** A failed query repeats the values it was sent with. Those stay out of the table. */
function describe(error: unknown): string {
  if (error instanceof z.ZodError)
    return `Invalid payload: ${error.issues.map(({ path }) => path.join(".")).join(", ")}`;
  const cause = error instanceof DrizzleQueryError ? error.cause : error;
  return (cause instanceof Error ? cause.message : String(cause)).slice(0, 500);
}
