import type { Order, OrderList, OrderStatus } from "@academic-classes/contracts/commerce";
import type { Database, Transaction } from "@academic-classes/db";
import { Inject, Injectable } from "@nestjs/common";
import { and, desc, eq, inArray, type SQL, sql } from "drizzle-orm";
import { ApiError } from "../../http/api-error.js";
import { DATABASE } from "../../infrastructure/database.module.js";
import { courseOffers } from "../catalog/index.js";
import { itemsWithGrant } from "../enrollment/index.js";
import {
  attemptContacts,
  attemptDecisions,
  attemptState,
  channelVersions,
  operations,
  orderInstructions,
  orderItems,
  orders,
  orderState,
  paymentAttempts,
  receipts,
} from "./schema.js";

const PAGE_SIZE = 20;

/** Until when the order takes proof, with the extra days after a rejection. */
const deadline = sql`commerce.order_deadline(${orders.id})`.mapWith(orders.proofEndsAt);
export const isExpired = sql<boolean>`commerce.order_expired(${orders.id})`;

/** What people read out and search for. */
export const orderNumber = (no: number) => `AC-${no}`;

/** The orders of one person, as that person sees them. Someone else's order does not exist. */
@Injectable()
export class OrderReader {
  constructor(@Inject(DATABASE) private readonly db: Database) {}

  async find(userId: string, id: string): Promise<Order> {
    const [order] = await this.read(userId, eq(orders.id, id), 1);
    if (!order) throw new ApiError("NOT_FOUND");
    return order;
  }

  async list(userId: string, after: string | undefined): Promise<OrderList> {
    const older = after
      ? sql`(${orders.createdAt}, ${orders.id}) < (select o.created_at, o.id from ${orders} o
          where o.id = ${after} and o.student_id = ${userId})`
      : undefined;
    const found = await this.read(userId, older, PAGE_SIZE + 1);
    return { orders: found.slice(0, PAGE_SIZE), more: found.length > PAGE_SIZE };
  }

  private read(userId: string, which: SQL | undefined, limit: number): Promise<Order[]> {
    // From one moment, so an order that is paid in between does not look half paid.
    return this.db.transaction(
      async (tx) => {
        const rows = await tx
          .select({
            id: orders.id,
            no: orders.no,
            createdAt: orders.createdAt,
            priceEndsAt: orders.priceEndsAt,
            proofEndsAt: deadline,
            state: orderState.status,
            expired: isExpired,
          })
          .from(orders)
          .innerJoin(orderState, eq(orderState.orderId, orders.id))
          .where(and(eq(orders.studentId, userId), which))
          .orderBy(desc(orders.createdAt), desc(orders.id))
          .limit(limit);
        if (rows.length === 0) return [];
        const parts = await readParts(
          tx,
          rows.map(({ id }) => id),
        );
        return rows.map((row) => toOrder(row, parts(row.id)));
      },
      { isolationLevel: "repeatable read", accessMode: "read only" },
    );
  }
}

type Row = {
  id: string;
  no: number;
  createdAt: Date;
  priceEndsAt: Date;
  proofEndsAt: Date;
  state: "open" | "settled" | "reversed";
  expired: boolean;
};
type Parts = ReturnType<Awaited<ReturnType<typeof readParts>>>;

async function readParts(tx: Transaction, ids: string[]) {
  const items = await tx
    .select()
    .from(orderItems)
    .where(inArray(orderItems.orderId, ids))
    .orderBy(orderItems.id);
  const offers = await courseOffers(tx, [...new Set(items.map(({ courseId }) => courseId))]);
  const granted = await itemsWithGrant(
    tx,
    items.map(({ id }) => id),
  );
  const numbers = await tx
    .select({
      orderId: orderInstructions.orderId,
      id: channelVersions.id,
      provider: channelVersions.provider,
      number: channelVersions.number,
      kind: channelVersions.kind,
    })
    .from(orderInstructions)
    .innerJoin(channelVersions, eq(channelVersions.id, orderInstructions.channelVersionId))
    .where(inArray(orderInstructions.orderId, ids))
    .orderBy(channelVersions.provider, channelVersions.id);
  const lastProofs = await tx
    .selectDistinctOn([paymentAttempts.orderId], {
      orderId: paymentAttempts.orderId,
      at: paymentAttempts.at,
      transactionId: paymentAttempts.claimedTxn,
      sender: attemptContacts.senderPhone,
      status: attemptState.status,
      rejectCode: attemptDecisions.rejectCode,
      reason: operations.reason,
      receivedTaka: receipts.amountTaka,
    })
    .from(paymentAttempts)
    .innerJoin(attemptState, eq(attemptState.attemptId, paymentAttempts.id))
    .leftJoin(attemptContacts, eq(attemptContacts.attemptId, paymentAttempts.id))
    .leftJoin(attemptDecisions, eq(attemptDecisions.attemptId, paymentAttempts.id))
    .leftJoin(operations, eq(operations.id, attemptDecisions.operationId))
    .leftJoin(receipts, eq(receipts.attemptId, paymentAttempts.id))
    .where(inArray(paymentAttempts.orderId, ids))
    .orderBy(paymentAttempts.orderId, desc(paymentAttempts.at), desc(paymentAttempts.id));

  const itemsOf = Map.groupBy(items, ({ orderId }) => orderId);
  const numbersOf = Map.groupBy(numbers, ({ orderId }) => orderId);
  const proofOf = new Map(lastProofs.map((proof) => [proof.orderId, proof]));
  return (id: string) => ({
    items: (itemsOf.get(id) ?? []).map((item) => {
      const course = offers.get(item.courseId);
      // A course that was sold can never lose its address or be deleted.
      if (!course?.slug) throw new Error(`Course ${item.courseId} of order ${id} is gone`);
      const { slug, title } = course;
      return { ...item, slug, title, granted: granted.has(item.id) };
    }),
    numbers: numbersOf.get(id) ?? [],
    proof: proofOf.get(id),
  });
}

function statusOf({ state, expired }: Row, { items, proof }: Parts): OrderStatus {
  if (state === "reversed") return "cancelled";
  if (state === "settled") return items.every(({ granted }) => granted) ? "paid" : "activating";
  if (proof?.status === "awaiting") return "reviewing";
  if (expired) return "expired";
  return proof ? "rejected" : "needsProof";
}

function toOrder(row: Row, parts: Parts): Order {
  const { items, numbers, proof } = parts;
  return {
    id: row.id,
    number: orderNumber(row.no),
    status: statusOf(row, parts),
    createdAt: row.createdAt.toISOString(),
    priceEndsAt: row.priceEndsAt.toISOString(),
    proofEndsAt: row.proofEndsAt.toISOString(),
    totalTaka: items.reduce((sum, { priceTaka }) => sum + priceTaka, 0),
    items,
    shownNumbers: numbers,
    proof: proof
      ? {
          sentAt: proof.at.toISOString(),
          transactionId: proof.transactionId,
          sender: proof.sender,
          rejection: proof.rejectCode && {
            code: proof.rejectCode,
            reason: proof.reason,
            receivedTaka: proof.receivedTaka,
          },
        }
      : null,
  };
}
