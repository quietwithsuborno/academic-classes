import type {
  NewOrder,
  PaymentInstructions,
  ProofRequest,
} from "@academic-classes/contracts/commerce";
import type { ErrorCode } from "@academic-classes/contracts/errors";
import type { Database, Transaction } from "@academic-classes/db";
import { Inject, Injectable } from "@nestjs/common";
import { and, eq, exists, inArray, not, sql, sum } from "drizzle-orm";
import { ApiError } from "../../http/api-error.js";
import { DATABASE } from "../../infrastructure/database.module.js";
import { requireActiveUser } from "../identity/index.js";
import { readChoices } from "./for-sale.js";
import { lockOrders, NothingToDo, runOperation, takeTurns } from "./operation.js";
import { isExpired } from "./order-reader.js";
import { activeNumbers } from "./payment-numbers.js";
import {
  attemptContacts,
  attemptState,
  cartItems,
  orderInstructions,
  orderItems,
  orders,
  orderState,
  paymentAttempts,
  settings,
} from "./schema.js";

type NewItem = Omit<typeof orderItems.$inferInsert, "id" | "orderId">;

/** What a student does to get a course: order, see where to pay, and say that it is paid. */
@Injectable()
export class Buying {
  constructor(@Inject(DATABASE) private readonly db: Database) {}

  /** Gives the id of the order. That is an older one when it asks for exactly the same. */
  order(userId: string, key: string, { courses }: NewOrder): Promise<string> {
    // The order in which the courses were chosen says nothing.
    const asked = [...courses].sort((a, b) => a.courseId.localeCompare(b.courseId));
    return runOperation(
      this.db,
      { key, kind: "order.create", actorId: userId, asked },
      {
        authorize: (tx) => requireActiveUser(tx, userId),
        again: async (tx) => {
          const [made] = await tx
            .select({ id: orders.id })
            .from(orders)
            .where(eq(orders.operationId, key));
          if (!made) throw new Error(`Operation ${key} made no order`);
          return made.id;
        },
        work: async (tx) => {
          // Or two requests at once could both find room for one more order.
          await takeTurns(tx, `order:${userId}`);
          if ((await activeNumbers(tx)).length === 0) throw new ApiError("BUYING_CLOSED");
          const items = await this.checkedItems(tx, userId, courses);
          const open = await this.openOrders(tx, userId);
          const same = open.find(
            (order) => order.reusable && fingerprintOf(order.items) === fingerprintOf(items),
          );
          if (same) throw new NothingToDo(same.id);

          const [rules] = await tx.select().from(settings);
          if (!rules) throw new Error("commerce.settings is empty");
          if (open.length >= rules.openOrderLimit) throw new ApiError("TOO_MANY_OPEN_ORDERS");
          return this.addOrder(tx, userId, key, items, rules);
        },
      },
    );
  }

  /** The numbers of now. Which ones were shown is kept, because they can change before the money comes. */
  async instructions(userId: string, orderId: string): Promise<PaymentInstructions> {
    return this.db.transaction(async (tx) => {
      await requireActiveUser(tx, userId);
      const order = await this.ownOrder(tx, userId, orderId);
      // Whoever has just paid must not be told to pay.
      if (order.awaiting) throw new ApiError("PROOF_PENDING");
      if (!order.isOpen || !order.priceHolds) throw new ApiError("ORDER_CLOSED");
      const numbers = await activeNumbers(tx);
      if (numbers.length === 0) throw new ApiError("BUYING_CLOSED");
      await tx
        .insert(orderInstructions)
        .values(numbers.map(({ id }) => ({ orderId, channelVersionId: id })))
        .onConflictDoNothing();
      const [total] = await tx
        .select({ taka: sum(orderItems.priceTaka).mapWith(Number) })
        .from(orderItems)
        .where(eq(orderItems.orderId, orderId));
      return { totalTaka: total?.taka ?? 0, numbers };
    });
  }

  async submitProof(userId: string, key: string, orderId: string, proof: ProofRequest) {
    const { transactionId, numberId } = proof;
    const sender = proof.senderPhone ?? proof.lastDigits;
    const asked = { orderId, transactionId, numberId, hasSender: sender !== undefined };
    await runOperation(
      this.db,
      { key, kind: "proof.submit", actorId: userId, asked },
      {
        authorize: (tx) => requireActiveUser(tx, userId),
        again: async (tx) => {
          // The phone number is not in what the operation remembers, so it is compared here.
          const [before] = await tx
            .select({ sender: attemptContacts.senderPhone })
            .from(paymentAttempts)
            .innerJoin(attemptContacts, eq(attemptContacts.attemptId, paymentAttempts.id))
            .where(eq(paymentAttempts.operationId, key));
          if (before && before.sender !== sender) throw new ApiError("KEY_REUSED");
        },
        work: async (tx) => {
          await this.ownOrder(tx, userId, orderId);
          await lockOrders(tx, key, [orderId]);
          // Again, now that nobody else can change it.
          const order = await this.ownOrder(tx, userId, orderId);
          if (order.awaiting) throw new ApiError("PROOF_PENDING");
          // The database would still take a late one, for a page that does not exist yet (D-301).
          if (!order.isOpen || order.expired) throw new ApiError("ORDER_CLOSED");
          if (numberId && !(await this.wasShown(tx, orderId, numberId)))
            throw ApiError.invalid("numberId");

          const [attempt] = await tx
            .insert(paymentAttempts)
            .values({
              orderId,
              channelVersionId: numberId,
              claimedTxn: transactionId,
              hasContact: sender !== undefined,
              operationId: key,
            })
            .returning({ id: paymentAttempts.id });
          if (attempt && sender)
            await tx.insert(attemptContacts).values({ attemptId: attempt.id, senderPhone: sender });
        },
      },
    );
  }

  /** The courses with the price and the terms of the server. Refuses what cannot be bought. */
  private async checkedItems(
    tx: Transaction,
    userId: string,
    asked: NewOrder["courses"],
  ): Promise<NewItem[]> {
    const choices = await readChoices(
      tx,
      userId,
      asked.map(({ courseId }) => courseId),
    );
    const refuse = (code: ErrorCode, wrong: (choice: (typeof choices)[number], at: number) => boolean) => {
      const fields = choices.flatMap((choice, at) =>
        wrong(choice, at) ? [{ path: `courses.${at}`, code: "INVALID" as const }] : [],
      );
      if (fields.length > 0) throw new ApiError(code, { fields });
    };
    refuse("COURSE_NOT_FOR_SALE", ({ priceTaka }) => priceTaka === null);
    refuse("ALREADY_HAVE_COURSE", ({ owned }) => owned);
    refuse("PRICE_CHANGED", ({ priceTaka }, at) => priceTaka !== asked[at]?.priceTaka);
    return choices.map(({ courseId, course, priceTaka }) => {
      if (!course || priceTaka === null) throw new Error("Not reached: refused above");
      return { courseId, priceTaka, ...course.terms };
    });
  }

  /** The orders that still take proof. */
  private async openOrders(tx: Transaction, userId: string) {
    const rows = await tx
      .select({
        id: orders.id,
        // Once the price has ended nobody is shown where to pay, so asking again needs a new order.
        reusable: sql<boolean>`${orders.priceEndsAt} > now() or ${isAwaiting(tx)}`,
      })
      .from(orders)
      .innerJoin(orderState, eq(orderState.orderId, orders.id))
      .where(
        and(eq(orders.studentId, userId), eq(orderState.status, "open"), not(isExpired)),
      )
      .orderBy(orders.createdAt, orders.id);
    const items = await tx
      .select()
      .from(orderItems)
      .where(
        inArray(
          orderItems.orderId,
          rows.map(({ id }) => id),
        ),
      );
    const itemsOf = Map.groupBy(items, ({ orderId }) => orderId);
    return rows.map((row) => ({ ...row, items: itemsOf.get(row.id) ?? [] }));
  }

  private async addOrder(
    tx: Transaction,
    userId: string,
    key: string,
    items: NewItem[],
    rules: typeof settings.$inferSelect,
  ): Promise<string> {
    const inDays = (days: number) => sql`now() + make_interval(days => ${days})`;
    const proofDays = rules.priceDays + rules.proofExtraDays;
    const [order] = await tx
      .insert(orders)
      .values({
        studentId: userId,
        priceEndsAt: inDays(rules.priceDays),
        proofEndsAt: inDays(proofDays),
        lateClaimEndsAt: inDays(proofDays + rules.lateClaimDays),
        resubmitDays: rules.resubmitDays,
        operationId: key,
      })
      .returning({ id: orders.id });
    if (!order) throw new Error("The order was not saved");
    await tx.insert(orderItems).values(items.map((item) => ({ ...item, orderId: order.id })));
    await tx.delete(cartItems).where(
      and(
        eq(cartItems.studentId, userId),
        inArray(
          cartItems.courseId,
          items.map(({ courseId }) => courseId),
        ),
      ),
    );
    return order.id;
  }

  /** Someone else's order does not exist. */
  private async ownOrder(tx: Transaction, userId: string, orderId: string) {
    const [order] = await tx
      .select({
        isOpen: sql<boolean>`${orderState.status} = 'open'`,
        expired: isExpired,
        priceHolds: sql<boolean>`${orders.priceEndsAt} > now()`,
        awaiting: isAwaiting(tx),
      })
      .from(orders)
      .innerJoin(orderState, eq(orderState.orderId, orders.id))
      .where(and(eq(orders.id, orderId), eq(orders.studentId, userId)));
    if (!order) throw new ApiError("NOT_FOUND");
    return order;
  }

  private async wasShown(tx: Transaction, orderId: string, channelVersionId: string) {
    const rows = await tx
      .select({ id: orderInstructions.orderId })
      .from(orderInstructions)
      .where(
        and(
          eq(orderInstructions.orderId, orderId),
          eq(orderInstructions.channelVersionId, channelVersionId),
        ),
      );
    return rows.length > 0;
  }
}

/** The staff are looking at a proof of this order. */
const isAwaiting = (tx: Transaction) =>
  exists(
    tx
      .select({ one: sql`1` })
      .from(attemptState)
      .where(and(eq(attemptState.orderId, orders.id), eq(attemptState.status, "awaiting"))),
  ) as ReturnType<typeof sql<boolean>>;

/** Two orders with the same courses, prices and terms promise the same. */
const fingerprintOf = (items: NewItem[]) =>
  items
    .map(({ courseId, priceTaka, endsOn, afterEnd, visibleUntil }) =>
      [courseId, priceTaka, endsOn, afterEnd, visibleUntil].join(),
    )
    .sort()
    .join(";");
