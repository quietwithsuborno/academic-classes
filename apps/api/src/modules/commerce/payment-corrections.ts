import type {
  CorrectionPreview,
  CorrectionPreviewRequest,
  CorrectionRequest,
} from "@academic-classes/contracts/commerce-staff";
import {
  type CorrectionKind,
  itemAccessRevocationRequestedSchema,
} from "@academic-classes/contracts/events";
import type { Database, Transaction } from "@academic-classes/db";
import { Inject, Injectable } from "@nestjs/common";
import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { ApiError } from "../../http/api-error.js";
import { writeAudit } from "../../infrastructure/audit.js";
import { DATABASE } from "../../infrastructure/database.module.js";
import { writeEvent } from "../../infrastructure/outbox.js";
import { courseOffers } from "../catalog/index.js";
import { accessTo } from "../enrollment/index.js";
import { authorizeSuperAdmin, peopleByIds } from "../identity/index.js";
import { lockOrders, runOperation } from "./operation.js";
import { orderNumber } from "./order-reader.js";
import {
  allocations,
  attemptContacts,
  attemptDecisions,
  attemptState,
  corrections,
  operations,
  orderItems,
  orders,
  orderState,
  outbox,
  paymentAttempts,
  receipts,
  receiptState,
  reversals,
  voids,
} from "./schema.js";
import { deriveStatus, type OrderToPay, settle } from "./settle.js";

/**
 * Someone said that the money came, and that was wrong. Real money of another order goes to that
 * order, or waits. Money that does not exist is crossed out. Only another Super Admin can do it.
 */
@Injectable()
export class PaymentCorrections {
  constructor(@Inject(DATABASE) private readonly db: Database) {}

  /** What would happen, or the reason why it cannot. */
  preview(
    actorId: string,
    receiptId: string,
    request: CorrectionPreviewRequest,
  ): Promise<CorrectionPreview> {
    return this.db.transaction(
      async (tx) => {
        const { from, to, proof, leftTaka } = await readCorrection(tx, actorId, receiptId, request);
        const sides = [from, to].filter((order) => order !== null);
        const items = sides.flatMap((order) => order.items);
        const people = await peopleByIds(tx, sides.map(({ studentId }) => studentId));
        const offers = await courseOffers(tx, [...new Set(items.map(({ courseId }) => courseId))]);
        const describe = (order: ReadOrder) => {
          const student = people.get(order.studentId);
          if (!student) throw new Error(`User ${order.studentId} of order ${order.id} is gone`);
          const courses = order.items.map(({ courseId }) => {
            const course = offers.get(courseId);
            if (!course) throw new Error(`Course ${courseId} of order ${order.id} is gone`);
            return { id: courseId, title: course.title };
          });
          return { orderNumber: orderNumber(order.no), student, courses };
        };
        const kept = from ? await accessWithout(tx, from, from) : new Set<string>();
        const losing = from && describe(from);
        return {
          from: losing && {
            ...losing,
            courses: losing.courses.map((course) => ({ ...course, staysOpen: kept.has(course.id) })),
          },
          to: to && {
            ...describe(to),
            totalTaka: totalOf(to),
            proof: proof && { transactionId: proof.transactionId, sender: proof.sender },
          },
          leftTaka,
        };
      },
      { isolationLevel: "repeatable read", accessMode: "read only" },
    );
  }

  async correct(actorId: string, key: string, receiptId: string, request: CorrectionRequest) {
    const operation = {
      key,
      kind: "payment.correct",
      actorId,
      asked: { receiptId, ...request },
    } as const;
    await runOperation(this.db, operation, {
      authorize: (tx) => authorizeSuperAdmin(tx, actorId),
      again: () => Promise.resolve(),
      work: async (tx) => {
        await this.lock(tx, key, receiptId, [request.fromOrder, targetOf(request)]);
        const correction = await readCorrection(tx, actorId, receiptId, request);
        const { from, to, proof, receipt } = correction;
        if ((from && orderNumber(from.no)) !== request.fromOrder) throw new ApiError("STATE_CHANGED");

        await this.takeBack(tx, key, receiptId, request, from);
        if (to) {
          if (proof)
            await tx
              .insert(attemptDecisions)
              .values({ attemptId: proof.attemptId, verdict: "confirmed", operationId: key });
          await settle(tx, key, to, receiptId);
        }
        await writeAudit(tx, {
          actorId,
          action: "correction.made",
          target: { type: "order", id: from?.id ?? receipt.firstOrderId },
          // Not what was checked: people may write a phone number in it. The correction keeps it.
          details: {
            kind: request.kind,
            orderNumber: request.fromOrder ?? orderNumber(receipt.firstOrderNo),
            toOrder: targetOf(request),
            amountTaka: receipt.amountTaka,
            provider: receipt.provider,
          },
        });
      },
    });
  }

  /** Everything the page named. What the money is really on is read after this. */
  private async lock(
    tx: Transaction,
    key: string,
    receiptId: string,
    numbers: (string | null)[],
  ) {
    const [receipt] = await tx
      .select({ id: receipts.id })
      .from(receipts)
      .where(eq(receipts.id, receiptId));
    if (!receipt) throw new ApiError("NOT_FOUND");
    const named = numbers.flatMap((number) => (number ? [numberIn(number)] : []));
    const found = await tx.select({ id: orders.id }).from(orders).where(inArray(orders.no, named));
    await lockOrders(tx, key, found.map(({ id }) => id), [receiptId]);
  }

  /**
   * The only place that takes money off an order. The database does not check that the event goes
   * with it, or that the kind fits what is written, so nothing else may write these rows.
   */
  private async takeBack(
    tx: Transaction,
    key: string,
    receiptId: string,
    { kind, checked }: { kind: CorrectionKind; checked: string },
    from: PaidOrder | null,
  ) {
    const [correction] = await tx
      .insert(corrections)
      .values({ receiptId, kind, evidenceRef: checked, operationId: key })
      .returning({ id: corrections.id });
    if (!correction) throw new Error("The correction was not saved");
    const correctionId = correction.id;
    if (from) {
      await tx
        .insert(reversals)
        .values(from.allocationIds.map((allocationId) => ({ allocationId, receiptId, correctionId })));
      await deriveStatus(tx, from.id);
      for (const { id, courseId } of from.items)
        await writeEvent(tx, outbox, {
          type: "ItemAccessRevocationRequested",
          subjectId: id,
          payload: itemAccessRevocationRequestedSchema.parse({
            orderItemId: id,
            studentId: from.studentId,
            courseId,
            reason: kind,
          }),
        });
    }
    if (kind === "neverCame") await tx.insert(voids).values({ receiptId, correctionId });
  }
}

type ReadOrder = OrderToPay & { no: number };
type PaidOrder = ReadOrder & { allocationIds: string[] };

const numberIn = (orderNumber: string) => Number(orderNumber.replace("AC-", ""));
const targetOf = (request: CorrectionPreviewRequest) =>
  request.kind === "moved" ? request.toOrder : null;
const totalOf = ({ items }: OrderToPay) => items.reduce((sum, { priceTaka }) => sum + priceTaka, 0);

/** What the correction is about. Refuses everything that is not allowed, for the preview too. */
async function readCorrection(
  tx: Transaction,
  actorId: string,
  receiptId: string,
  request: CorrectionPreviewRequest,
) {
  const receipt = await readReceipt(tx, receiptId);
  const from = await readPaidOrder(tx, receiptId);
  const target = targetOf(request);
  const to = target === null ? null : await readOrder(tx, eq(orders.no, numberIn(target)));

  if ([receipt.firstStudentId, from?.studentId, to?.studentId].includes(actorId))
    throw new ApiError("OWN_ORDER");
  const { voided, neverCame, investigating, provenTaka } = receipt;
  if (voided || neverCame || investigating || provenTaka !== null)
    throw new ApiError("NOT_CORRECTABLE");
  // Too little money, or for courses the student had: no course was opened, so nothing was wrong.
  if (!from && !(await wasCorrected(tx, receiptId))) throw new ApiError("NOT_CORRECTABLE");
  if (receipt.writtenBy === actorId) throw new ApiError("SECOND_PERSON_NEEDED");

  const availableTaka = receipt.unplacedTaka + receipt.placedTaka;
  if (request.kind === "neverCame") return { receipt, from, to: null, proof: null, leftTaka: 0 };
  if (target === null) {
    if (!from) throw ApiError.invalid("toOrder");
    return { receipt, from, to: null, proof: null, leftTaka: availableTaka };
  }
  if (!to || to.id === from?.id) throw ApiError.invalid("toOrder");
  const leftTaka = availableTaka - totalOf(to);
  await checkTarget(tx, to, from, leftTaka);
  return { receipt, from, to, proof: await waitingProof(tx, to.id), leftTaka };
}

async function readReceipt(tx: Transaction, receiptId: string) {
  const [receipt] = await tx
    .select({
      firstOrderId: orders.id,
      firstOrderNo: orders.no,
      firstStudentId: orders.studentId,
      amountTaka: receipts.amountTaka,
      provider: receipts.provider,
      writtenBy: operations.actorId,
      unplacedTaka: receiptState.unplacedTaka,
      placedTaka: receiptState.placedTaka,
      voided: receiptState.voided,
      neverCame: receiptState.neverCame,
      investigating: receiptState.investigating,
      provenTaka: receiptState.provenTaka,
    })
    .from(receipts)
    .innerJoin(receiptState, eq(receiptState.receiptId, receipts.id))
    .innerJoin(operations, eq(operations.id, receipts.operationId))
    .innerJoin(orders, eq(orders.id, receipts.orderId))
    .where(eq(receipts.id, receiptId));
  if (!receipt) throw new ApiError("NOT_FOUND");
  return receipt;
}

/** The order this money pays for now. It is never more than one: an order is paid whole. */
async function readPaidOrder(tx: Transaction, receiptId: string): Promise<PaidOrder | null> {
  const placed = await tx
    .select({ id: allocations.id, orderId: orderItems.orderId })
    .from(allocations)
    .innerJoin(orderItems, eq(orderItems.id, allocations.orderItemId))
    .leftJoin(reversals, eq(reversals.allocationId, allocations.id))
    .where(and(eq(allocations.receiptId, receiptId), isNull(reversals.allocationId)));
  const [orderId, ...more] = new Set(placed.map((row) => row.orderId));
  if (!orderId) return null;
  if (more.length > 0) throw new Error(`Receipt ${receiptId} pays for several orders`);
  const order = await readOrder(tx, eq(orders.id, orderId));
  return order && { ...order, allocationIds: placed.map(({ id }) => id) };
}

async function readOrder(tx: Transaction, which: ReturnType<typeof eq>): Promise<ReadOrder | null> {
  const [order] = await tx
    .select({ id: orders.id, no: orders.no, studentId: orders.studentId })
    .from(orders)
    .where(which);
  if (!order) return null;
  const items = await tx
    .select()
    .from(orderItems)
    .where(eq(orderItems.orderId, order.id))
    .orderBy(orderItems.id);
  return { ...order, items };
}

async function wasCorrected(tx: Transaction, receiptId: string) {
  const [row] = await tx
    .select({ id: corrections.id })
    .from(corrections)
    .where(eq(corrections.receiptId, receiptId))
    .limit(1);
  return row !== undefined;
}

/** Whether the other order can be paid now, and whether that would give its student anything. */
async function checkTarget(tx: Transaction, to: ReadOrder, from: PaidOrder | null, leftTaka: number) {
  const [state] = await tx
    .select({
      status: orderState.status,
      expired: sql<boolean>`commerce.order_expired(${orderState.orderId})`,
    })
    .from(orderState)
    .where(eq(orderState.orderId, to.id));
  if (state?.status !== "open" || state.expired) throw new ApiError("ORDER_CLOSED");
  if (leftTaka < 0) throw new ApiError("NOT_ENOUGH_MONEY");
  const owned = await accessWithout(tx, to, from);
  if (to.items.every(({ courseId }) => owned.has(courseId))) throw new ApiError("ALREADY_HAVE_COURSE");
}

/** Which courses of `order` its student can open when `lost` is not paid any more. */
const accessWithout = (tx: Transaction, order: ReadOrder, lost: ReadOrder | null) =>
  accessTo(
    tx,
    order.studentId,
    order.items.map(({ courseId }) => courseId),
    { withoutItems: lost?.items.map(({ id }) => id) },
  );

async function waitingProof(tx: Transaction, orderId: string) {
  const [proof] = await tx
    .select({
      attemptId: attemptState.attemptId,
      transactionId: paymentAttempts.claimedTxn,
      sender: attemptContacts.senderPhone,
    })
    .from(attemptState)
    .innerJoin(paymentAttempts, eq(paymentAttempts.id, attemptState.attemptId))
    .leftJoin(attemptContacts, eq(attemptContacts.attemptId, attemptState.attemptId))
    .where(and(eq(attemptState.orderId, orderId), eq(attemptState.status, "awaiting")));
  return proof ?? null;
}
