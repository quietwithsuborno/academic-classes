import {
  type ConfirmRequest,
  paymentOutcome,
  type RejectRequest,
} from "@academic-classes/contracts/commerce-staff";
import {
  paymentConfirmedSchema,
  paymentProofRejectedSchema,
} from "@academic-classes/contracts/events";
import type { Database, Transaction } from "@academic-classes/db";
import { Inject, Injectable } from "@nestjs/common";
import { and, eq, inArray, sql } from "drizzle-orm";
import { ApiError } from "../../http/api-error.js";
import { writeAudit } from "../../infrastructure/audit.js";
import { DATABASE } from "../../infrastructure/database.module.js";
import { writeEvent } from "../../infrastructure/outbox.js";
import { accessTo } from "../enrollment/index.js";
import { authorize } from "../identity/index.js";
import { lockOrders, runOperation } from "./operation.js";
import { orderNumber } from "./order-reader.js";
import {
  allocations,
  attemptDecisions,
  attemptState,
  channelStatus,
  channelVersions,
  orderItems,
  orders,
  outbox,
  receipts,
} from "./schema.js";
import { KEY_VERSION, transactionKey } from "./transaction-id.js";

/** The clock of a phone may be ahead of ours. */
const CLOCK_DIFFERENCE_MS = 5 * 60_000;

/** The staff say what they saw in the app of the provider: the money came, or it did not. */
@Injectable()
export class PaymentChecks {
  constructor(@Inject(DATABASE) private readonly db: Database) {}

  async confirm(actorId: string, key: string, attemptId: string, request: ConfirmRequest) {
    if (Date.parse(request.receivedAt) > Date.now() + CLOCK_DIFFERENCE_MS)
      throw ApiError.invalid("receivedAt");
    const operation = {
      key,
      kind: "payment.confirm",
      actorId,
      asked: { attemptId, ...request },
    } as const;
    await runOperation(this.db, operation, {
      authorize: (tx) => authorize(tx, actorId, "commerce.verifyPayments"),
      again: () => Promise.resolve(),
      work: async (tx) => {
        const order = await this.lockedOrder(tx, key, actorId, attemptId);
        const provider = await this.providerOf(tx, request.numberId);
        const outcome = await this.outcomeOf(tx, order, request.amountTaka);
        if (outcome !== request.outcome) throw new ApiError("STATE_CHANGED");

        await tx.insert(attemptDecisions).values({
          attemptId,
          operationId: key,
          ...(outcome === "settled"
            ? { verdict: "confirmed" }
            : { verdict: "rejected", rejectCode: outcome }),
        });
        const [receipt] = await tx
          .insert(receipts)
          .values({
            orderId: order.id,
            attemptId,
            provider,
            channelVersionId: request.numberId,
            amountTaka: request.amountTaka,
            txnRaw: request.transactionId,
            txnKey: transactionKey(request.transactionId),
            keyVersion: KEY_VERSION,
            providerTime: new Date(request.receivedAt),
            seenIn: "providerApp",
            operationId: key,
          })
          .returning({ id: receipts.id });
        if (!receipt) throw new Error("The receipt was not saved");
        if (outcome === "settled") await this.settle(tx, key, order, receipt.id);
        else await this.tellRejected(tx, order, attemptId);
        await writeAudit(tx, {
          actorId,
          action: "payment.confirmed",
          target: { type: "order", id: order.id },
          details: {
            orderNumber: orderNumber(order.no),
            amountTaka: request.amountTaka,
            totalTaka: order.totalTaka,
            provider,
            outcome,
          },
        });
      },
    });
  }

  async reject(actorId: string, key: string, attemptId: string, { reason }: RejectRequest) {
    const operation = {
      key,
      kind: "payment.reject",
      actorId,
      asked: { attemptId, reason },
      reason,
    } as const;
    await runOperation(this.db, operation, {
      authorize: (tx) => authorize(tx, actorId, "commerce.verifyPayments"),
      again: () => Promise.resolve(),
      work: async (tx) => {
        const order = await this.lockedOrder(tx, key, actorId, attemptId);
        await tx.insert(attemptDecisions).values({
          attemptId,
          verdict: "rejected",
          rejectCode: "notFound",
          operationId: key,
        });
        await this.tellRejected(tx, order, attemptId);
        await writeAudit(tx, {
          actorId,
          action: "payment.rejected",
          target: { type: "order", id: order.id },
          // Not the reason: people may write a phone number in it. The operation keeps it.
          details: { orderNumber: orderNumber(order.no) },
        });
      },
    });
  }

  /** The order of this proof, which nobody else can change now, and nobody has decided on. */
  private async lockedOrder(tx: Transaction, key: string, actorId: string, attemptId: string) {
    const [order] = await tx
      .select({ id: orders.id, no: orders.no, studentId: orders.studentId })
      .from(attemptState)
      .innerJoin(orders, eq(orders.id, attemptState.orderId))
      .where(eq(attemptState.attemptId, attemptId));
    if (!order) throw new ApiError("NOT_FOUND");
    if (order.studentId === actorId) throw new ApiError("OWN_ORDER");
    await lockOrders(tx, key, [order.id]);
    const [attempt] = await tx
      .select({ status: attemptState.status })
      .from(attemptState)
      .where(eq(attemptState.attemptId, attemptId));
    if (attempt?.status !== "awaiting") throw new ApiError("STATE_CHANGED");
    const items = await tx
      .select()
      .from(orderItems)
      .where(eq(orderItems.orderId, order.id))
      .orderBy(orderItems.id);
    const totalTaka = items.reduce((sum, { priceTaka }) => sum + priceTaka, 0);
    return { ...order, items, totalTaka };
  }

  private async providerOf(tx: Transaction, numberId: string) {
    const [number] = await tx
      .select({ provider: channelVersions.provider })
      .from(channelVersions)
      .innerJoin(channelStatus, eq(channelStatus.channelVersionId, channelVersions.id))
      .where(
        and(eq(channelVersions.id, numberId), inArray(channelStatus.status, ["active", "watched"])),
      );
    if (!number) throw ApiError.invalid("numberId");
    return number.provider;
  }

  private async outcomeOf(tx: Transaction, order: LockedOrder, amountTaka: number) {
    const courseIds = order.items.map(({ courseId }) => courseId);
    const owned = await accessTo(tx, order.studentId, courseIds);
    return paymentOutcome(amountTaka, {
      totalTaka: order.totalTaka,
      ownsAll: courseIds.every((id) => owned.has(id)),
    });
  }

  /** Every course of the order is paid. What is left of the money stays on the receipt. */
  private async settle(tx: Transaction, key: string, order: LockedOrder, receiptId: string) {
    await tx.insert(allocations).values(
      order.items.map(({ id, priceTaka }) => ({
        receiptId,
        orderItemId: id,
        amountTaka: priceTaka,
        operationId: key,
      })),
    );
    await tx.execute(sql`select commerce.derive_status(${sql.param([order.id])}::uuid[])`);
    await writeEvent(tx, outbox, {
      type: "PaymentConfirmed",
      subjectId: order.id,
      payload: paymentConfirmedSchema.parse({
        orderId: order.id,
        studentId: order.studentId,
        items: order.items.map(({ id, courseId, endsOn, afterEnd, visibleUntil }) => ({
          orderItemId: id,
          courseId,
          endsOn,
          afterEnd,
          visibleUntil,
        })),
      }),
    });
  }

  private async tellRejected(tx: Transaction, order: LockedOrder, attemptId: string) {
    await writeEvent(tx, outbox, {
      type: "PaymentProofRejected",
      subjectId: attemptId,
      payload: paymentProofRejectedSchema.parse({
        attemptId,
        orderId: order.id,
        studentId: order.studentId,
      }),
    });
  }
}

type LockedOrder = {
  id: string;
  no: number;
  studentId: string;
  items: (typeof orderItems.$inferSelect)[];
  totalTaka: number;
};
