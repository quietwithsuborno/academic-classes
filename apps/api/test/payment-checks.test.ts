import { randomUUID } from "node:crypto";
import type { Order } from "@academic-classes/contracts/commerce";
import {
  attemptListSchema,
  type ConfirmRequest,
  paymentListSchema,
  transactionIdUseSchema,
} from "@academic-classes/contracts/commerce-staff";
import { paymentConfirmedSchema } from "@academic-classes/contracts/events";
import { auditLog } from "@academic-classes/db";
import { eq, inArray } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { boss, staff, teacher } from "./course-app.js";
import {
  activeId,
  chemistry,
  count,
  give,
  itemsOf,
  lastAttempt,
  openShop,
  ordered,
  orderOf,
  owner,
  physics,
  press,
  prove,
  setNumber,
  workerComesBy,
} from "./shop.js";
import type { Person } from "./staff-app.js";

openShop();

let checker: Person;
beforeAll(async () => {
  checker = await staff.person("subAdmin", "commerce.verifyPayments");
});

let made = 0;
/** No two payments of these tests have the same one, unless they mean to. */
const newId = () => `TXN${String(++made).padStart(7, "0")}`;

type Sent = { who: Person; order: Order; attempt: string; id: string };
/** Someone who has ordered, paid, and said so. */
async function sent(courses: [string, number][] = [[physics, 1500]], who?: Person): Promise<Sent> {
  const student = who ?? (await staff.person());
  const order = await ordered(student, ...courses);
  const id = newId();
  await prove(student, order, { transactionId: id, senderPhone: "01712345678" });
  return { who: student, order, attempt: await lastAttempt(order), id };
}
const seen = async ({ order, id }: Sent, changes: Partial<ConfirmRequest> = {}) => ({
  numberId: await activeId("bkash"),
  amountTaka: order.totalTaka,
  transactionId: id,
  receivedAt: new Date(Date.now() - 60_000).toISOString(),
  outcome: "settled" as const,
  ...changes,
});
const confirm = async (
  payment: Sent,
  changes?: Partial<ConfirmRequest>,
  { by = checker, key = randomUUID() as string } = {},
) =>
  press(by, "POST", `/staff/payment-attempts/${payment.attempt}/confirm`, await seen(payment, changes), key);
const reject = ({ attempt }: Sent, reason: string, by = checker, key?: string) =>
  press(by, "POST", `/staff/payment-attempts/${attempt}/reject`, { reason }, key);
const waiting = async (who = checker, after = "") =>
  attemptListSchema.parse((await who.call("GET", `/staff/payment-attempts${after}`)).data);
const payments = async (query = "") =>
  paymentListSchema.parse((await checker.call("GET", `/staff/payments?${query}`)).data);
const events = async (subject: string) =>
  (
    await owner.query<{ type: string; payload: unknown }>(
      "select type, payload from commerce.outbox where subject_id = $1",
      [subject],
    )
  ).rows;

describe("who may check payments", () => {
  it("is only someone with that permission", async () => {
    const payment = await sent();
    const helper = await staff.person("subAdmin");
    for (const by of [helper, teacher, await staff.person()]) {
      expect(await confirm(payment, {}, { by })).toMatchObject({ status: 403 });
      expect(await reject(payment, "Not found", by)).toMatchObject({ status: 403 });
      for (const path of ["payment-attempts", "payments", "transaction-ids?provider=bkash&id=A1"])
        expect(await by.call("GET", `/staff/${path}`)).toMatchObject({ status: 403 });
    }
    expect((await fetch(`${staff.url}/api/v1/staff/payments`)).status).toBe(401);
  });

  it("is not someone who just lost it", async () => {
    const former = await staff.person("subAdmin", "commerce.verifyPayments");
    // The route now has an answer to use for a minute, so only the work itself can notice.
    await waiting(former);
    await staff.setRole(former.id, null);
    const payment = await sent();
    expect(await confirm(payment, {}, { by: former })).toMatchObject({ status: 403 });
    expect(await reject(payment, "Not found", former)).toMatchObject({ status: 403 });
  });

  it("is never the buyer, not even a Super Admin", async () => {
    const payment = await sent([[physics, 1500]], boss);
    const refused = { status: 403, code: "OWN_ORDER" };
    expect(await confirm(payment, {}, { by: boss })).toMatchObject(refused);
    expect(await reject(payment, "Not found", boss)).toMatchObject(refused);
    const own = (await waiting(boss)).attempts.find(({ id }) => id === payment.attempt);
    expect(own?.isOwn).toBe(true);
    expect(await confirm(payment)).toMatchObject({ status: 204 });
  });
});

describe("the money came", () => {
  it("pays the order, and tells the Worker which courses to open", async () => {
    const payment = await sent([[physics, 1500], [chemistry, 1200]]);
    expect(await confirm(payment)).toMatchObject({ status: 204 });
    expect((await orderOf(payment.who, payment.order)).status).toBe("activating");
    const [event, ...more] = await events(payment.order.id);
    expect(more).toEqual([]);
    expect(event?.type).toBe("PaymentConfirmed");
    const { studentId, items } = paymentConfirmedSchema.parse(event?.payload);
    expect(studentId).toBe(payment.who.id);
    expect(items.map(({ orderItemId }) => orderItemId)).toEqual(await itemsOf(payment.order));
  });

  it("is written down when it is too little, and opens nothing", async () => {
    const payment = await sent();
    expect(await confirm(payment, { amountTaka: 1000, outcome: "underpaid" })).toMatchObject({
      status: 204,
    });
    expect(await orderOf(payment.who, payment.order)).toMatchObject({
      status: "rejected",
      proof: { rejection: { code: "underpaid", receivedTaka: 1000 } },
    });
    const placed = await owner.query(
      `select from commerce.allocations a join commerce.receipts r on r.id = a.receipt_id
       where r.order_id = $1`,
      [payment.order.id],
    );
    expect(placed.rowCount).toBe(0);
    const [event] = await events(payment.attempt);
    expect(event?.type).toBe("PaymentProofRejected");
  });

  it("opens the courses when it is too much, and the rest is seen in the list", async () => {
    const payment = await sent();
    expect(await confirm(payment, { amountTaka: 1700 })).toMatchObject({ status: 204 });
    const { payments: found } = await payments(`search=${payment.order.number}`);
    expect(found).toMatchObject([{ amountTaka: 1700, totalTaka: 1500, outcome: "settled" }]);
  });

  it("opens nothing for someone who has all the courses already", async () => {
    const payment = await sent();
    await give(payment.who, physics);
    const listed = (await waiting()).attempts.find(({ id }) => id === payment.attempt);
    expect(listed?.ownsAll).toBe(true);
    // The page was opened before that, so it still promised to open the course.
    expect(await confirm(payment)).toMatchObject({ status: 409, code: "STATE_CHANGED" });
    expect(await confirm(payment, { outcome: "alreadyOwned" })).toMatchObject({ status: 204 });
    expect((await orderOf(payment.who, payment.order)).proof?.rejection?.code).toBe("alreadyOwned");
  });

  it("does nothing when the page promised something else", async () => {
    const payment = await sent();
    expect(await confirm(payment, { amountTaka: 1499 })).toMatchObject({ code: "STATE_CHANGED" });
    expect(await count("receipts", "order_id", payment.order.id)).toBe(0);
    expect((await orderOf(payment.who, payment.order)).status).toBe("reviewing");
  });

  it("can have come to a number that students do not see any more", async () => {
    const old = await activeId("bkash");
    const payment = await sent();
    await setNumber("bkash", { number: "01733333333", kind: "sendMoney" });
    const { numbers } = await waiting();
    expect(numbers.find(({ id }) => id === old)).toMatchObject({ active: false });
    expect(await confirm(payment, { numberId: old })).toMatchObject({ status: 204 });
    await setNumber("bkash", { number: "01711111111", kind: "sendMoney" });
  });

  it.each([
    ["another number", { numberId: randomUUID() }, "numberId"],
    ["a time that has not come", { receivedAt: "2099-01-01T00:00:00.000Z" }, "receivedAt"],
    ["no money", { amountTaka: 0 }, "amountTaka"],
    ["half a taka", { amountTaka: 1500.5 }, "amountTaka"],
    ["an ID of signs only", { transactionId: "- -" }, "transactionId"],
  ])("is refused with %s", async (_, changes, field) => {
    const payment = await sent();
    expect(await confirm(payment, changes)).toMatchObject({ status: 400, fields: [field] });
  });
});

describe("a Transaction ID", () => {
  it("pays once, however it is typed", async () => {
    const first = await sent();
    await confirm(first);
    const second = await sent();
    const typed = `${first.id.slice(0, 4).toLowerCase()} ${first.id.slice(4)}`;
    expect(await confirm(second, { transactionId: typed })).toMatchObject({
      status: 409,
      code: "TRANSACTION_ID_TAKEN",
    });
    expect((await orderOf(second.who, second.order)).status).toBe("reviewing");
    const look = async (provider: string, id: string) =>
      transactionIdUseSchema.parse(
        (await checker.call("GET", `/staff/transaction-ids?provider=${provider}&id=${id}`)).data,
      ).usedBy;
    expect(await look("bkash", encodeURIComponent(typed))).toBe(first.order.number);
    expect(await look("bkash", second.id)).toBeNull();
    // Another provider can have the same one.
    expect(await look("nagad", first.id)).toBeNull();
  });

  it("pays once when two people check two orders with it at the same moment", async () => {
    const [one, two] = [await sent(), await sent()];
    const other = await staff.person("superAdmin");
    const answers = await Promise.all([
      confirm(one),
      confirm(two, { transactionId: one.id }, { by: other }),
    ]);
    expect(answers.map(({ status }) => status).sort()).toEqual([204, 409]);
  });
});

describe("the money did not come", () => {
  it("lets the student read why, and answer again", async () => {
    const payment = await sent();
    const reason = "এই Transaction ID-তে কোনো টাকা পাইনি।";
    expect(await reject(payment, reason)).toMatchObject({ status: 204 });
    expect(await orderOf(payment.who, payment.order)).toMatchObject({
      status: "rejected",
      proof: { rejection: { code: "notFound", reason, receivedTaka: null } },
    });
    expect((await events(payment.attempt)).map(({ type }) => type)).toEqual([
      "PaymentProofRejected",
    ]);
    await prove(payment.who, payment.order, { transactionId: newId() });
    const again = { ...payment, attempt: await lastAttempt(payment.order), id: newId() };
    expect(await confirm(again)).toMatchObject({ status: 204 });
  });

  it("needs a reason", async () => {
    expect(await reject(await sent(), " ")).toMatchObject({ status: 400 });
  });
});

describe("two people at the same payment", () => {
  it("decide on it once", async () => {
    const other = await staff.person("superAdmin");
    for (const second of ["confirm", "reject"]) {
      const payment = await sent();
      const answers = await Promise.all([
        confirm(payment),
        second === "confirm"
          ? confirm(payment, {}, { by: other })
          : reject(payment, "Not found", other),
      ]);
      expect(answers.map(({ status }) => status).sort()).toEqual([204, 409]);
      expect(answers.find(({ status }) => status === 409)?.code).toBe("STATE_CHANGED");
      expect(await count("attempt_decisions", "attempt_id", payment.attempt)).toBe(1);
    }
  });
});

describe("the same key", () => {
  it("does the work once, also when the first answer was lost", async () => {
    for (const atOnce of [true, false]) {
      const payment = await sent();
      const key = randomUUID();
      const body = await seen(payment);
      const send = () =>
        press(checker, "POST", `/staff/payment-attempts/${payment.attempt}/confirm`, body, key);
      const answers = atOnce ? await Promise.all([send(), send()]) : [await send(), await send()];
      expect(answers.map(({ status }) => status)).toEqual([204, 204]);
      expect(await count("receipts", "order_id", payment.order.id)).toBe(1);
    }
  });

  it("is refused with another amount, for a rejection, and from someone else", async () => {
    const payment = await sent();
    const key = randomUUID();
    await confirm(payment, {}, { key });
    const refused = { status: 409, code: "KEY_REUSED" };
    expect(await confirm(payment, { amountTaka: 1600 }, { key })).toMatchObject(refused);
    expect(await reject(payment, "Not found", checker, key)).toMatchObject(refused);
    expect(await confirm(payment, {}, { key, by: boss })).toMatchObject(refused);
  });
});

describe("the audit log", () => {
  it("says who decided what, without a phone number or a Transaction ID", async () => {
    const [good, bad] = [await sent(), await sent()];
    await confirm(good);
    await reject(bad, "No money from 01712345678");
    const entries = await staff.db
      .select()
      .from(auditLog)
      .where(inArray(auditLog.targetId, [good.order.id, bad.order.id]))
      .orderBy(auditLog.id);
    expect(entries).toMatchObject([
      { actorId: checker.id, action: "payment.confirmed", details: { amountTaka: 1500 } },
      { actorId: checker.id, action: "payment.rejected" },
    ]);
    const text = JSON.stringify(entries);
    for (const secret of [good.id, bad.id, "01712345678"]) expect(text).not.toContain(secret);
  });

  it("is saved with the payment, or neither is", async () => {
    const payment = await sent();
    await staff.refuseAudit("payment.confirmed", async () => {
      expect((await confirm(payment)).status).toBeGreaterThanOrEqual(400);
    });
    expect(await count("receipts", "order_id", payment.order.id)).toBe(0);
    expect((await orderOf(payment.who, payment.order)).status).toBe("reviewing");
    const written = await staff.db
      .select()
      .from(auditLog)
      .where(eq(auditLog.targetId, payment.order.id));
    expect(written).toEqual([]);
  });
});

describe("the list of proofs", () => {
  it("has the oldest first, thirty at a time, with all that is needed to compare", async () => {
    const payment = await sent([[physics, 1500], [chemistry, 1200]]);
    for (let at = 0; at < 31; at++) await sent();
    const first = await waiting();
    expect(first.attempts).toHaveLength(30);
    expect(first.more).toBe(true);
    const all = [...first.attempts];
    let page = first;
    while (page.more) {
      page = await waiting(checker, `?after=${page.attempts.at(-1)?.id}`);
      all.push(...page.attempts);
    }
    expect(all).toHaveLength(first.waiting);
    expect(new Set(all.map(({ id }) => id)).size).toBe(all.length);
    const times = all.map(({ sentAt }) => sentAt);
    expect(times).toEqual([...times].sort());
    expect(all.find(({ id }) => id === payment.attempt)).toMatchObject({
      orderNumber: payment.order.number,
      student: { id: payment.who.id, email: payment.who.email },
      totalTaka: 2700,
      transactionId: payment.id,
      sender: "01712345678",
      orderedAt: payment.order.createdAt,
      isOwn: false,
      ownsAll: false,
    });
  }, 60_000);
});

describe("a course in the list of proofs", () => {
  /** What the list says about each course of this proof. */
  async function courses({ attempt }: Sent) {
    for (let after = ""; ; ) {
      const { attempts, more } = await waiting(checker, after);
      const found = attempts.find(({ id }) => id === attempt);
      if (found || !more)
        return found?.courses.map(({ id, isOwned, otherOrder }) => ({ id, isOwned, otherOrder }));
      after = `?after=${attempts.at(-1)?.id}`;
    }
  }
  const nothing = { isOwned: false, otherOrder: null };
  /** The last day of everything this student has was two days ago. */
  const endAccess = ({ id }: Person) =>
    owner.query(
      `update enrollment.grants set starts_at = now() - interval '9 days', after_end = 'none',
         ends_on = (now() at time zone 'Asia/Dhaka')::date - 2
       where enrollment_id in (select id from enrollment.enrollments where student_id = $1)`,
      [id],
    );

  it("is marked when the student has it already, and only that course", async () => {
    const payment = await sent([[physics, 1500], [chemistry, 1200]]);
    expect(await courses(payment)).toEqual([
      { id: physics, ...nothing },
      { id: chemistry, ...nothing },
    ]);
    await give(payment.who, physics);
    expect(await courses(payment)).toEqual([
      { id: physics, isOwned: true, otherOrder: null },
      { id: chemistry, ...nothing },
    ]);
  });

  it("names the other order of the same student that waits or is paid", async () => {
    const first = await sent();
    const second = await sent([[physics, 1500], [chemistry, 1200]], first.who);
    const stranger = await sent();
    const other = (order: Order, isPaid: boolean) => ({
      id: physics,
      isOwned: false,
      otherOrder: { orderNumber: order.number, isPaid },
    });
    expect(await courses(first)).toEqual([other(second.order, false)]);
    expect(await courses(second)).toEqual([
      other(first.order, false),
      { id: chemistry, ...nothing },
    ]);
    expect(await courses(stranger)).toEqual([{ id: physics, ...nothing }]);

    // Paid, and the Worker has not opened it yet.
    expect((await confirm(first)).status).toBe(204);
    expect((await courses(second))?.[0]).toEqual(other(first.order, true));
    await workerComesBy();
    expect((await courses(second))?.[0]).toEqual({ ...other(first.order, true), isOwned: true });
  });

  it("is not marked for an order without proof, a refused one, or a course that has ended", async () => {
    const refused = await sent();
    await reject(refused, "কোনো টাকা পাইনি।");
    await ordered(refused.who, [physics, 1500]);
    const again = await sent([[physics, 1500], [chemistry, 1200]], refused.who);
    expect((await courses(again))?.[0]).toEqual({ id: physics, ...nothing });

    const before = await sent();
    const now = await sent([[physics, 1500], [chemistry, 1200]], before.who);
    await confirm(before);
    await workerComesBy();
    await endAccess(before.who);
    expect((await courses(now))?.[0]).toEqual({ id: physics, ...nothing });
  });
});

describe("the list of payments", () => {
  it("is found by person, order and Transaction ID, and says who checked", async () => {
    const payment = await sent();
    await confirm(payment);
    const [item] = await itemsOf(payment.order);
    const digits = payment.order.number.replace("AC-", "");
    for (const search of [payment.who.email, payment.order.number, digits, payment.id.toLowerCase()]) {
      const { payments: found } = await payments(`search=${encodeURIComponent(search)}`);
      expect(found.map(({ orderNumber }) => orderNumber)).toContain(payment.order.number);
    }
    const one = async () => (await payments(`search=${payment.order.number}`)).payments[0];
    expect(await one()).toMatchObject({
      transactionId: payment.id,
      number: { number: "01711111111" },
      courses: [{ id: physics, isOpen: false }],
    });
    expect((await one())?.checkedBy).toBeTruthy();
    await give(payment.who, physics, item);
    expect((await one())?.courses[0]?.isOpen).toBe(true);
    expect((await payments("search=%25%25")).payments).toEqual([]);
  });

  it("is narrowed by course and by the month in Dhaka", async () => {
    const payment = await sent([[chemistry, 1200]]);
    await confirm(payment);
    const has = async (query: string) =>
      (await payments(`${query}&search=${payment.order.number}`)).payments.length === 1;
    expect(await has(`courseId=${chemistry}`)).toBe(true);
    expect(await has(`courseId=${physics}`)).toBe(false);
    const when = async () =>
      [await has("period=today"), await has(""), await has("period=lastMonth"), await has("period=all")];
    expect(await when()).toEqual([true, true, false, true]);
    // The last second of the month before, in Dhaka.
    await owner.query(
      `update commerce.operations set at = (date_trunc('month', now() at time zone 'Asia/Dhaka')
         - interval '1 second') at time zone 'Asia/Dhaka'
       where id = (select operation_id from commerce.receipts where order_id = $1)`,
      [payment.order.id],
    );
    expect(await when()).toEqual([false, false, true, true]);
    const { courses } = await payments();
    expect(courses.map(({ id }) => id)).toContain(chemistry);
  });

  it("goes on after the last one shown", async () => {
    const all = await payments("period=all");
    const second = all.payments[1];
    const rest = await payments(`period=all&after=${second?.id}`);
    expect(rest.payments[0]?.id).toBe(all.payments[2]?.id);
  });
});
