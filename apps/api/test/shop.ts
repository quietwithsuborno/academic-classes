import { randomUUID } from "node:crypto";
import {
  type Cart,
  cartSchema,
  type Order,
  orderSchema,
  type PaymentNumberRequest,
  paymentNumbersSchema,
  type PaymentProvider,
} from "@academic-classes/contracts/commerce";
import { connectTo, type TestConnection } from "@academic-classes/testing";
import { sql } from "drizzle-orm";
import type { Redis } from "ioredis";
import { afterAll, beforeAll } from "vitest";
import { VALKEY } from "../src/infrastructure/valkey.module.js";
import { enrollments, grants } from "../src/modules/enrollment/schema.js";
import { boss, complete, move, newCourse, staff, startCourses } from "./course-app.js";
import { confirmRequestSchema } from "@academic-classes/contracts/commerce-staff";
import { deliverDue } from "../src/infrastructure/outbox.js";
import { outboxes } from "../src/worker/outboxes.js";
import type { Person } from "./staff-app.js";

// The API with two courses for sale, and what buyers and staff do there.

/** Can do what the API cannot: make time pass for an order. */
export let owner: TestConnection;
/** On the site for 1500 and 1200 taka. */
export let physics: string;
export let chemistry: string;

/** Once in each test file, before its tests. */
export function openShop() {
  beforeAll(async () => {
    await startCourses();
    owner = await connectTo(staff.ownerUrl);
    physics = await courseFor(1500);
    chemistry = await courseFor(1200);
    await setNumber("bkash", { number: "01711111111", kind: "sendMoney" });
  }, 60_000);
  afterAll(() => owner?.end());
}

export const setPrice = (id: string, taka: number) =>
  staff.db.execute(sql`update catalog.courses set price_taka = ${taka} where id = ${id}`);
export async function courseFor(taka: number) {
  const id = await newCourse();
  await complete(id);
  await setPrice(id, taka);
  await move(id, "publish");
  return id;
}

/** One press of a button. The limits of a minute have a test of their own. */
export async function press(who: Person, method: string, path: string, body: object, key: string = randomUUID()) {
  const valkey = staff.app.get<Redis>(VALKEY);
  const counted = await valkey.keys(`rate:*:${who.id}`);
  if (counted.length > 0) await valkey.del(counted);
  return who.call(method, path, body, { "idempotency-key": key });
}

export const numbers = async () =>
  paymentNumbersSchema.parse((await boss.call("GET", "/staff/payment-numbers")).data).numbers;
export const activeId = async (provider: PaymentProvider) =>
  (await numbers()).find((number) => number.provider === provider)?.id ?? "";
export const setNumber = async (provider: PaymentProvider, to: PaymentNumberRequest["to"], who = boss) =>
  press(who, "PUT", `/staff/payment-numbers/${provider}`, {
    from: (await activeId(provider)) || null,
    to,
  });

export const askFor = (courses: [id: string, taka: number][]) => ({
  courses: courses.map(([courseId, priceTaka]) => ({ courseId, priceTaka })),
});
export const buy = (who: Person, courses: [id: string, taka: number][], key?: string) =>
  press(who, "POST", "/me/orders", askFor(courses), key);
export async function ordered(who: Person, ...courses: [id: string, taka: number][]): Promise<Order> {
  const answer = await buy(who, courses.length > 0 ? courses : [[physics, 1500]]);
  if (answer.status !== 200) throw new Error(`No order: ${JSON.stringify(answer)}`);
  return orderSchema.parse(answer.data);
}
export const orderOf = async (who: Person, { id }: { id: string }): Promise<Order> =>
  orderSchema.parse((await who.call("GET", `/me/orders/${id}`)).data);
export const instructions = (who: Person, { id }: { id: string }) =>
  who.call("POST", `/me/orders/${id}/instructions`, {});
export const prove = (who: Person, { id }: { id: string }, proof: object, key?: string) =>
  press(who, "POST", `/me/orders/${id}/proof`, proof, key);
export const cartOf = async (who: Person): Promise<Cart> =>
  cartSchema.parse((await who.call("GET", "/me/cart")).data);

export async function count(table: string, where: string, value: string) {
  const found = await owner.query<{ count: number }>(
    `select count(*)::int as count from commerce.${table} where ${where} = $1`,
    [value],
  );
  return found.rows[0]?.count;
}
/** Everything about the order happened this many days earlier. */
export async function daysPass({ id }: { id: string }, days: number) {
  await owner.query(
    `update commerce.orders set created_at = created_at - make_interval(days => $2),
       price_ends_at = price_ends_at - make_interval(days => $2),
       proof_ends_at = proof_ends_at - make_interval(days => $2),
       late_claim_ends_at = late_claim_ends_at - make_interval(days => $2) where id = $1`,
    [id, days],
  );
}
export async function lastAttempt({ id }: { id: string }) {
  const { rows } = await owner.query<{ id: string }>(
    "select id from commerce.payment_attempts where order_id = $1 order by id desc limit 1",
    [id],
  );
  return rows[0]?.id ?? "";
}
export async function itemsOf({ id }: { id: string }) {
  const { rows } = await owner.query<{ id: string }>(
    "select id from commerce.order_items where order_id = $1 order by id",
    [id],
  );
  return rows.map((row) => row.id);
}
/** The student gets the course, as the Worker will do it. */
export async function give(who: Person, courseId: string, orderItemId?: string) {
  const [enrolled] = await staff.db
    .insert(enrollments)
    .values({ studentId: who.id, courseId })
    .returning();
  const [grant] = await staff.db
    .insert(grants)
    .values({
      enrollmentId: enrolled?.id ?? "",
      source: orderItemId ? "purchase" : "free",
      orderItemId,
    })
    .returning({ id: grants.id });
  return grant?.id ?? "";
}

let payments = 0;
/** Orders, pays and is confirmed. The courses open when the Worker comes by. */
export async function pay(who: Person, ...courses: [id: string, taka: number][]): Promise<Order> {
  const order = await ordered(who, ...courses);
  await prove(who, order, { lastDigits: "678" });
  const answer = await press(
    boss,
    "POST",
    `/staff/payment-attempts/${await lastAttempt(order)}/confirm`,
    confirmRequestSchema.parse({
      numberId: await activeId("bkash"),
      amountTaka: order.totalTaka,
      transactionId: `PAID${++payments}`,
      receivedAt: new Date().toISOString(),
      outcome: "settled",
    }),
  );
  if (answer.status !== 204) throw new Error(`Not paid: ${JSON.stringify(answer)}`);
  return order;
}

/** What the Worker does, until nothing is left. */
export async function workerComesBy() {
  const fail = ({ error }: { error: unknown }) => {
    throw error;
  };
  for (const outbox of outboxes)
    while ((await deliverDue(staff.db, outbox, { stuck: fail, retried: fail })) > 0);
}
export async function receiptOf({ id }: { id: string }) {
  const { rows } = await owner.query<{ id: string }>(
    "select id from commerce.receipts where order_id = $1",
    [id],
  );
  return rows[0]?.id ?? "";
}
