import type {
  AttemptList,
  PaymentList,
  PaymentListQuery,
  PaymentPeriod,
  TransactionIdQuery,
  TransactionIdUse,
} from "@academic-classes/contracts/commerce-staff";
import type { Database, Transaction } from "@academic-classes/db";
import { Inject, Injectable } from "@nestjs/common";
import { and, asc, count, desc, eq, inArray, like, ne, or, type SQL, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type { SignedInUser } from "../../http/authenticator.js";
import { DATABASE } from "../../infrastructure/database.module.js";
import { courseOffers } from "../catalog/index.js";
import { accessTo, itemsOpenNow, itemsStillGranted, itemsWithGrant } from "../enrollment/index.js";
import { findPeople, peopleByIds } from "../identity/index.js";
import { correctionRight } from "./correctable.js";
import { orderNumber } from "./order-reader.js";
import {
  allocations,
  attemptContacts,
  attemptDecisions,
  attemptState,
  channelStatus,
  channelVersions,
  corrections,
  incomingIds,
  operations,
  orderItems,
  orderState,
  orders,
  paymentAttempts,
  receipts,
  receiptState,
  reversals,
} from "./schema.js";
import { transactionKey } from "./transaction-id.js";

const PAGE_SIZE = 30;

/**
 * The order of `receipts.orderId` never changes. After a correction the money can be on another.
 * Few payments are ever corrected, so only for those it is looked up.
 */
const orderNow = sql`case when ${receipts.id} in (select c.receipt_id from ${corrections} c)
  then coalesce(
    (select i.order_id from ${allocations} a join ${orderItems} i on i.id = a.order_item_id
     where a.receipt_id = ${receipts.id}
       and not exists (select from ${reversals} v where v.allocation_id = a.id)
     limit 1),
    ${receipts.orderId})
  else ${receipts.orderId} end`;
const firstOrders = alias(orders, "first_orders");

/** What the staff see: the proofs that wait, and the money that came. */
@Injectable()
export class PaymentLists {
  constructor(@Inject(DATABASE) private readonly db: Database) {}

  waiting(actorId: string, after: string | undefined): Promise<AttemptList> {
    return this.atOneMoment(async (tx) => {
      const rows = await tx
        .select({
          id: paymentAttempts.id,
          orderId: orders.id,
          no: orders.no,
          studentId: orders.studentId,
          orderedAt: orders.createdAt,
          sentAt: paymentAttempts.at,
          transactionId: paymentAttempts.claimedTxn,
          sender: attemptContacts.senderPhone,
          numberId: paymentAttempts.channelVersionId,
        })
        .from(attemptState)
        .innerJoin(paymentAttempts, eq(paymentAttempts.id, attemptState.attemptId))
        .innerJoin(orders, eq(orders.id, attemptState.orderId))
        .leftJoin(attemptContacts, eq(attemptContacts.attemptId, attemptState.attemptId))
        .where(
          and(
            eq(attemptState.status, "awaiting"),
            // Also when that one was decided in between, so nobody is skipped.
            after
              ? sql`(${paymentAttempts.at}, ${paymentAttempts.id}) > (select a.at, a.id
                  from ${paymentAttempts} a where a.id = ${after})`
              : undefined,
          ),
        )
        .orderBy(asc(paymentAttempts.at), asc(paymentAttempts.id))
        .limit(PAGE_SIZE + 1);
      const page = rows.slice(0, PAGE_SIZE);
      const orderOf = await readOrders(tx, page);
      const attempts: AttemptList["attempts"] = [];
      for (const { orderId, no, studentId, orderedAt, sentAt, ...row } of page) {
        const { student, items } = orderOf({ orderId, studentId });
        const courseIds = items.map(({ courseId }) => courseId);
        const owned = await accessTo(tx, studentId, courseIds);
        const others = await otherOrders(tx, { orderId, studentId, courseIds });
        attempts.push({
          ...row,
          orderNumber: orderNumber(no),
          student,
          courses: items.map(({ courseId, title, priceTaka }) => ({
            id: courseId,
            title,
            priceTaka,
            isOwned: owned.has(courseId),
            otherOrder: others.get(courseId) ?? null,
          })),
          totalTaka: totalOf(items),
          orderedAt: orderedAt.toISOString(),
          sentAt: sentAt.toISOString(),
          isOwn: studentId === actorId,
          ownsAll: courseIds.every((id) => owned.has(id)),
        });
      }
      return {
        attempts,
        more: rows.length > PAGE_SIZE,
        waiting: await countWaiting(tx),
        numbers: await this.numbers(tx),
      };
    });
  }

  async transactionId({ provider, id }: TransactionIdQuery): Promise<TransactionIdUse> {
    const [used] = await this.db
      .select({ no: orders.no })
      .from(incomingIds)
      .innerJoin(receipts, eq(receipts.id, incomingIds.receiptId))
      .innerJoin(orders, eq(orders.id, orderNow))
      .where(and(eq(incomingIds.provider, provider), eq(incomingIds.txnKey, transactionKey(id))));
    return { usedBy: used ? orderNumber(used.no) : null };
  }

  payments(
    user: SignedInUser,
    { search, courseId, period, after }: PaymentListQuery,
  ): Promise<PaymentList> {
    return this.atOneMoment(async (tx) => {
      const rows = await tx
        .select({
          id: receipts.id,
          orderId: orders.id,
          no: orders.no,
          studentId: orders.studentId,
          firstNo: firstOrders.no,
          amountTaka: receipts.amountTaka,
          transactionId: receipts.txnRaw,
          receivedAt: receipts.providerTime,
          checkedAt: operations.at,
          checkedBy: operations.actorId,
          rejectCode: attemptDecisions.rejectCode,
          state: {
            firstStudentId: firstOrders.studentId,
            writtenBy: operations.actorId,
            placedTaka: receiptState.placedTaka,
            voided: receiptState.voided,
            neverCame: receiptState.neverCame,
            investigating: receiptState.investigating,
            provenTaka: receiptState.provenTaka,
          },
          number: {
            id: channelVersions.id,
            provider: channelVersions.provider,
            number: channelVersions.number,
            kind: channelVersions.kind,
          },
        })
        .from(receipts)
        .innerJoin(orders, eq(orders.id, orderNow))
        .innerJoin(firstOrders, eq(firstOrders.id, receipts.orderId))
        .innerJoin(receiptState, eq(receiptState.receiptId, receipts.id))
        .innerJoin(operations, eq(operations.id, receipts.operationId))
        .innerJoin(channelVersions, eq(channelVersions.id, receipts.channelVersionId))
        .leftJoin(attemptDecisions, eq(attemptDecisions.attemptId, receipts.attemptId))
        .where(
          and(
            search ? await matching(tx, search) : undefined,
            courseId
              ? inArray(
                  orders.id,
                  tx
                    .select({ id: orderItems.orderId })
                    .from(orderItems)
                    .where(eq(orderItems.courseId, courseId)),
                )
              : undefined,
            checkedIn(period),
            after
              ? sql`(${operations.at}, ${receipts.id}) < (select o.at, r.id from ${receipts} r
                  join ${operations} o on o.id = r.operation_id where r.id = ${after})`
              : undefined,
          ),
        )
        .orderBy(desc(operations.at), desc(receipts.id))
        .limit(PAGE_SIZE + 1);
      const page = rows.slice(0, PAGE_SIZE);
      const orderOf = await readOrders(tx, page);
      const corrected = await lastCorrections(
        tx,
        page.map(({ id }) => id),
      );
      const people = await peopleByIds(
        tx,
        [...page.map(({ checkedBy }) => checkedBy), ...[...corrected.values()].map(({ by }) => by)].flatMap(
          (id) => id ?? [],
        ),
      );
      const nameOf = (id: string | null) => people.get(id ?? "")?.name ?? "";
      return {
        payments: page.map(({ orderId, no, studentId, firstNo, rejectCode, state, ...row }) => {
          const { student, items } = orderOf({ orderId, studentId });
          const correction = corrected.get(row.id);
          return {
            ...row,
            orderNumber: orderNumber(no),
            student,
            courses: items.map(({ courseId, title, isOpen }) => ({ id: courseId, title, isOpen })),
            outcome:
              rejectCode === "underpaid" || rejectCode === "alreadyOwned" ? rejectCode : "settled",
            correction: correction
              ? {
                  kind: correction.kind,
                  onOrder: correction.onOrder,
                  firstOrder: orderNumber(firstNo),
                  at: correction.at.toISOString(),
                  by: nameOf(correction.by),
                }
              : null,
            canCorrect:
              user.staffRole === "superAdmin"
                ? correctionRight(user.id, state, {
                    studentIds: [studentId],
                    openedCourses: state.placedTaka > 0 || correction !== undefined,
                  })
                : "no",
            totalTaka: totalOf(items),
            receivedAt: row.receivedAt.toISOString(),
            checkedAt: row.checkedAt.toISOString(),
            checkedBy: nameOf(row.checkedBy),
          };
        }),
        more: rows.length > PAGE_SIZE,
        waiting: await countWaiting(tx),
        courses: await paidCourses(tx),
      };
    });
  }

  private numbers(tx: Transaction): Promise<AttemptList["numbers"]> {
    return tx
      .select({
        id: channelVersions.id,
        provider: channelVersions.provider,
        number: channelVersions.number,
        kind: channelVersions.kind,
        active: sql<boolean>`${channelStatus.status} = 'active'`,
      })
      .from(channelVersions)
      .innerJoin(channelStatus, eq(channelStatus.channelVersionId, channelVersions.id))
      .where(ne(channelStatus.status, "closed"))
      .orderBy(channelVersions.provider, channelStatus.status, desc(channelVersions.id));
  }

  /** So the list and the number next to it say the same. */
  private atOneMoment<T>(read: (tx: Transaction) => Promise<T>): Promise<T> {
    return this.db.transaction(read, {
      isolationLevel: "repeatable read",
      accessMode: "read only",
    });
  }
}

const totalOf = (items: { priceTaka: number }[]) =>
  items.reduce((sum, { priceTaka }) => sum + priceTaka, 0);

async function countWaiting(tx: Transaction): Promise<number> {
  const [row] = await tx
    .select({ waiting: count() })
    .from(attemptState)
    .where(eq(attemptState.status, "awaiting"));
  return row?.waiting ?? 0;
}

/**
 * For each of these courses, another order of this student that is paid or has proof that waits. A
 * paid one comes first, then the newest. Not one whose course has ended: buying it again is fine.
 */
async function otherOrders(
  tx: Transaction,
  { orderId, studentId, courseIds }: { orderId: string; studentId: string; courseIds: string[] },
) {
  const isPaid = sql<boolean>`${orderState.status} = 'settled'`;
  const rows = await tx
    .select({ itemId: orderItems.id, courseId: orderItems.courseId, no: orders.no, isPaid })
    .from(orderItems)
    .innerJoin(orders, eq(orders.id, orderItems.orderId))
    .innerJoin(orderState, eq(orderState.orderId, orders.id))
    .where(
      and(
        eq(orders.studentId, studentId),
        ne(orders.id, orderId),
        inArray(orderItems.courseId, courseIds),
        or(
          isPaid,
          inArray(
            orders.id,
            tx
              .select({ id: attemptState.orderId })
              .from(attemptState)
              .where(eq(attemptState.status, "awaiting")),
          ),
        ),
      ),
    )
    .orderBy(asc(isPaid), asc(orders.no));
  const itemIds = rows.map(({ itemId }) => itemId);
  const opened = await itemsWithGrant(tx, itemIds);
  const open = await itemsOpenNow(tx, itemIds);
  // The last one of a course stays.
  return new Map(
    rows
      .filter(({ itemId }) => !opened.has(itemId) || open.has(itemId))
      .map(({ courseId, no, isPaid }) => [courseId, { orderNumber: orderNumber(no), isPaid }]),
  );
}

/** The last correction of each of these receipts that has one. */
async function lastCorrections(tx: Transaction, receiptIds: string[]) {
  const rows = await tx
    .selectDistinctOn([corrections.receiptId], {
      receiptId: corrections.receiptId,
      kind: corrections.kind,
      at: operations.at,
      by: operations.actorId,
      onOrder: sql<boolean>`exists (select from ${allocations} a where a.receipt_id = ${corrections.receiptId}
        and not exists (select from ${reversals} v where v.allocation_id = a.id))`,
    })
    .from(corrections)
    .innerJoin(operations, eq(operations.id, corrections.operationId))
    .where(inArray(corrections.receiptId, receiptIds))
    .orderBy(corrections.receiptId, desc(operations.at), desc(corrections.id));
  return new Map(rows.map(({ receiptId, ...row }) => [receiptId, row]));
}

/** Who bought, and what, for a page of orders. */
async function readOrders(tx: Transaction, page: { orderId: string; studentId: string }[]) {
  const people = await peopleByIds(
    tx,
    page.map(({ studentId }) => studentId),
  );
  const items = await tx
    .select()
    .from(orderItems)
    .where(
      inArray(
        orderItems.orderId,
        page.map(({ orderId }) => orderId),
      ),
    )
    .orderBy(orderItems.id);
  const offers = await courseOffers(tx, [...new Set(items.map(({ courseId }) => courseId))]);
  const open = await itemsStillGranted(
    tx,
    items.map(({ id }) => id),
  );
  const itemsOf = Map.groupBy(items, ({ orderId }) => orderId);
  return ({ orderId, studentId }: { orderId: string; studentId: string }) => {
    const student = people.get(studentId);
    if (!student) throw new Error(`User ${studentId} of order ${orderId} is gone`);
    return {
      student,
      items: (itemsOf.get(orderId) ?? []).map((item) => {
        const course = offers.get(item.courseId);
        if (!course) throw new Error(`Course ${item.courseId} of order ${orderId} is gone`);
        return { ...item, title: course.title, isOpen: open.has(item.id) };
      }),
    };
  };
}

/** A name, an email address, "AC-1025" or only its number, or the start of a Transaction ID. */
async function matching(tx: Transaction, search: string): Promise<SQL | undefined> {
  const key = transactionKey(search);
  const no = /^(?:AC)?(\d{1,15})$/.exec(key)?.[1];
  const found = await findPeople(tx, search);
  return or(
    inArray(orders.studentId, found),
    inArray(firstOrders.studentId, found),
    no ? or(eq(orders.no, Number(no)), eq(firstOrders.no, Number(no))) : undefined,
    // One letter would find everything. Only letters and digits, so nothing means "anything" here.
    /^[A-Z0-9]{4,}$/.test(key) ? like(receipts.txnKey, `${key}%`) : undefined,
  );
}

/** Days and months are the ones of Dhaka. */
function checkedIn(period: PaymentPeriod): SQL | undefined {
  if (period === "all") return undefined;
  const start = (unit: "day" | "month", back = "0 months") =>
    sql`((date_trunc(${sql.raw(`'${unit}'`)}, now() at time zone 'Asia/Dhaka')
      - ${back}::interval) at time zone 'Asia/Dhaka')`;
  if (period === "today") return sql`${operations.at} >= ${start("day")}`;
  if (period === "thisMonth") return sql`${operations.at} >= ${start("month")}`;
  return sql`${operations.at} >= ${start("month", "1 month")} and ${operations.at} < ${start("month")}`;
}

async function paidCourses(tx: Transaction): Promise<PaymentList["courses"]> {
  const rows = await tx
    .selectDistinct({ id: orderItems.courseId })
    .from(orderItems)
    .innerJoin(receipts, eq(orderItems.orderId, orderNow));
  const offers = await courseOffers(
    tx,
    rows.map(({ id }) => id),
  );
  return [...offers.values()]
    .map(({ id, title }) => ({ id, title }))
    .sort((a, b) => a.title.bn.localeCompare(b.title.bn, "bn"));
}
