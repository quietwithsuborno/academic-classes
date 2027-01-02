import { randomUUID } from "node:crypto";
import type { Order } from "@academic-classes/contracts/commerce";
import {
  correctionPreviewSchema,
  type CorrectionRequest,
  paymentListSchema,
  transactionIdUseSchema,
} from "@academic-classes/contracts/commerce-staff";
import { notificationListSchema } from "@academic-classes/contracts/notification";
import { auditLog, type Database } from "@academic-classes/db";
import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { accessTo } from "../src/modules/enrollment/index.js";
import { revokePurchase } from "../src/modules/enrollment/setup.js";
import { boss, staff, teacher, waitForLock } from "./course-app.js";
import {
  activeId,
  chemistry,
  count,
  courseFor,
  daysPass,
  give,
  itemsOf,
  lastAttempt,
  openShop,
  ordered,
  orderOf,
  owner,
  pay,
  physics,
  press,
  prove,
  receiptOf,
  workerComesBy,
} from "./shop.js";
import type { Person } from "./staff-app.js";

// "The money came" was pressed for the wrong order, or there was no money. In these tests `boss`
// pressed it, and `second` puts it right.

openShop();

let second: Person;
beforeAll(async () => {
  second = await staff.person("superAdmin");
});

type Paid = { who: Person; order: Order; receipt: string };
async function paid(...courses: [string, number][]): Promise<Paid> {
  const who = await staff.person();
  const order = await pay(who, ...(courses.length > 0 ? courses : [[physics, 1500] as [string, number]]));
  return { who, order, receipt: await receiptOf(order) };
}
const idOf = async ({ receipt }: Paid) =>
  (await owner.query<{ id: string }>("select txn_raw as id from commerce.receipts where id = $1", [receipt]))
    .rows[0]?.id ?? "";
/** The one whose money it really was, and who still waits. */
async function buyer(payment: Paid, ...courses: [string, number][]) {
  const who = await staff.person();
  const order = await ordered(who, ...courses);
  await prove(who, order, { transactionId: await idOf(payment), senderPhone: "01812345678" });
  return { who, order };
}

const moved = (from: Order | null, to: Order | null) =>
  ({ kind: "moved", fromOrder: from?.number ?? null, toOrder: to?.number ?? null }) as const;
const neverCame = (from: Order | null) =>
  ({ kind: "neverCame", fromOrder: from?.number ?? null }) as const;
type What = ReturnType<typeof moved> | ReturnType<typeof neverCame>;
const correct = (receipt: string, what: What, { by = second, key = randomUUID() as string } = {}) =>
  press(by, "POST", `/staff/receipts/${receipt}/corrections`, {
    ...what,
    checked: "Looked in the bKash app",
  } satisfies CorrectionRequest, key);
const ask = (receipt: string, what: What, by = second) =>
  press(by, "POST", `/staff/receipts/${receipt}/corrections/preview`,
    what.kind === "moved" ? { kind: what.kind, toOrder: what.toOrder } : { kind: what.kind });
const preview = async (receipt: string, what: What) =>
  correctionPreviewSchema.parse((await ask(receipt, what)).data);

const approve = async (order: Order, transactionId: string, by = boss) =>
  press(by, "POST", `/staff/payment-attempts/${await lastAttempt(order)}/confirm`, {
    numberId: await activeId("bkash"),
    amountTaka: order.totalTaka,
    transactionId,
    receivedAt: new Date(Date.now() - 60_000).toISOString(),
    outcome: "settled",
  });
const statusOf = async ({ who, order }: { who: Person; order: Order }) => (await orderOf(who, order)).status;
const opens = async (who: Person, course: string) =>
  (await accessTo(staff.db, who.id, [course])).has(course);
const found = async (search: string) =>
  paymentListSchema.parse(
    (await boss.call("GET", `/staff/payments?period=all&search=${encodeURIComponent(search)}`)).data,
  ).payments;
/** What this person may do with the payment, as their own list says. */
const rightOf = async ({ order }: { order: Order }, by: Person) =>
  paymentListSchema.parse(
    (await by.call("GET", `/staff/payments?period=all&search=${order.number}`)).data,
  ).payments[0]?.canCorrect;
/** The courses that this student was told were closed. */
const closedNews = async (who: Person) =>
  notificationListSchema
    .parse((await who.call("GET", "/me/notifications")).data)
    .notifications.flatMap((item) => (item.kind === "courseClosed" ? [item.courseId] : []));
const usedBy = async (id: string) =>
  transactionIdUseSchema.parse(
    (await boss.call("GET", `/staff/transaction-ids?provider=bkash&id=${id}`)).data,
  ).usedBy;
const removals = async (order: Order) =>
  (
    await owner.query<{ subject_id: string; payload: unknown }>(
      `select subject_id, payload from commerce.outbox
       where type = 'ItemAccessRevocationRequested' and subject_id = any($1) order by subject_id`,
      [await itemsOf(order)],
    )
  ).rows;
/** Nothing of a correction was saved, and the order still has its money. */
async function untouched(payment: Paid) {
  expect(await count("corrections", "receipt_id", payment.receipt)).toBe(0);
  expect(await count("reversals", "receipt_id", payment.receipt)).toBe(0);
  expect(await removals(payment.order)).toEqual([]);
  expect(["activating", "paid"]).toContain(await statusOf(payment));
}

describe("who may correct a payment", () => {
  it("is only a Super Admin", async () => {
    const payment = await paid();
    const checker = await staff.person("subAdmin", "commerce.verifyPayments");
    for (const by of [checker, teacher, payment.who]) {
      expect(await correct(payment.receipt, neverCame(payment.order), { by })).toMatchObject({ status: 403 });
      expect(await ask(payment.receipt, neverCame(payment.order), by)).toMatchObject({ status: 403 });
    }
    const url = `${staff.url}/api/v1/staff/receipts/${payment.receipt}/corrections`;
    expect((await fetch(url, { method: "POST" })).status).toBeGreaterThanOrEqual(401);
    await untouched(payment);
  });

  it("is not someone who just lost the role", async () => {
    const payment = await paid();
    const former = await staff.person("superAdmin");
    // The route now has an answer to use for a minute, so only the work itself can notice.
    await ask(payment.receipt, neverCame(payment.order), former);
    await staff.setRole(former.id, null);
    expect(await correct(payment.receipt, neverCame(payment.order), { by: former })).toMatchObject({ status: 403 });
    await untouched(payment);
  });

  it("is not the one who said that the money came", async () => {
    const payment = await paid();
    const refused = { status: 409, code: "SECOND_PERSON_NEEDED" };
    expect(await ask(payment.receipt, neverCame(payment.order), boss)).toMatchObject(refused);
    expect(await correct(payment.receipt, neverCame(payment.order), { by: boss })).toMatchObject(refused);
    await untouched(payment);
    // Also not in two steps.
    await correct(payment.receipt, moved(payment.order, null));
    const real = await buyer(payment);
    expect(await correct(payment.receipt, moved(null, real.order), { by: boss })).toMatchObject(refused);
  });

  it("is not the buyer of either order", async () => {
    const refused = { status: 403, code: "OWN_ORDER" };
    const payment = await paid();
    const own = { who: second, order: await ordered(second) };
    expect(await ask(payment.receipt, moved(payment.order, own.order))).toMatchObject(refused);
    expect(await correct(payment.receipt, moved(payment.order, own.order))).toMatchObject(refused);
    await untouched(payment);
    const bought = await pay(second, [chemistry, 1200]);
    const receipt = await receiptOf(bought);
    expect(await ask(receipt, neverCame(bought))).toMatchObject(refused);
    expect(await correct(receipt, neverCame(bought))).toMatchObject(refused);
  });
});

describe("money of another order", () => {
  it("goes there, and only the wrong order closes", async () => {
    const wrong = await paid([physics, 1500], [chemistry, 1200]);
    await workerComesBy();
    const real = await buyer(wrong, [chemistry, 1200], [physics, 1500]);
    const id = await idOf(wrong);
    const what = moved(wrong.order, real.order);

    expect(await preview(wrong.receipt, what)).toMatchObject({
      from: {
        orderNumber: wrong.order.number,
        student: { id: wrong.who.id },
        courses: [{ staysOpen: false }, { staysOpen: false }],
      },
      to: {
        orderNumber: real.order.number,
        student: { id: real.who.id },
        totalTaka: 2700,
        proof: { transactionId: id, sender: "01812345678" },
      },
      leftTaka: 0,
    });
    await untouched(wrong);

    expect(await correct(wrong.receipt, what)).toMatchObject({ status: 204 });
    expect(await statusOf(wrong)).toBe("cancelled");
    expect(await statusOf(real)).toBe("activating");
    await workerComesBy();
    expect(await statusOf(real)).toBe("paid");
    for (const course of [physics, chemistry]) {
      expect(await opens(wrong.who, course)).toBe(false);
      expect(await opens(real.who, course)).toBe(true);
    }
    // The same money: one receipt, and nobody can use its ID again.
    expect(await count("receipts", "order_id", real.order.id)).toBe(0);
    expect(await usedBy(id)).toBe(real.order.number);
  });

  it("waits when the buyer is not known yet, and its ID stays taken", async () => {
    const wrong = await paid();
    await workerComesBy();
    expect(await correct(wrong.receipt, moved(wrong.order, null))).toMatchObject({ status: 204 });
    await workerComesBy();
    expect(await opens(wrong.who, physics)).toBe(false);
    const real = await buyer(wrong);
    const id = await idOf(wrong);
    expect(await approve(real.order, id)).toMatchObject({ status: 409, code: "TRANSACTION_ID_TAKEN" });
    expect(await statusOf(real)).toBe("reviewing");

    expect(await preview(wrong.receipt, moved(null, real.order))).toMatchObject({ from: null, leftTaka: 0 });
    expect(await correct(wrong.receipt, moved(null, real.order))).toMatchObject({ status: 204 });
    await workerComesBy();
    expect(await statusOf(real)).toBe("paid");
  });

  it("can be moved again, and leaves what is too much on no order", async () => {
    const wrong = await paid();
    const other = await buyer(wrong, [chemistry, 1200]);
    expect((await preview(wrong.receipt, moved(wrong.order, other.order))).leftTaka).toBe(300);
    await correct(wrong.receipt, moved(wrong.order, other.order));
    const real = await buyer(wrong);
    expect(await correct(wrong.receipt, moved(other.order, real.order))).toMatchObject({ status: 204 });
    await workerComesBy();
    expect([await statusOf(wrong), await statusOf(other), await statusOf(real)]).toEqual([
      "cancelled",
      "cancelled",
      "paid",
    ]);
    expect(await opens(other.who, chemistry)).toBe(false);
  });

  it("can go to an order without a proof, also of the same student", async () => {
    const wrong = await paid();
    const order = await ordered(wrong.who, [chemistry, 1200]);
    expect((await preview(wrong.receipt, moved(wrong.order, order))).to?.proof).toBeNull();
    expect(await correct(wrong.receipt, moved(wrong.order, order))).toMatchObject({ status: 204 });
    await workerComesBy();
    expect(await opens(wrong.who, physics)).toBe(false);
    expect(await opens(wrong.who, chemistry)).toBe(true);
  });

  it("does not move at all when the other order cannot take it", async () => {
    const wrong = await paid();
    const [dear, late, had] = [await staff.person(), await staff.person(), await staff.person()];
    const tooDear = await ordered(dear, [physics, 1500], [chemistry, 1200]);
    const tooLate = await ordered(late);
    await daysPass(tooLate, 400);
    const hasIt = await ordered(had);
    await give(had, physics);
    const isPaid = (await paid()).order;
    const closed = await paid();
    await correct(closed.receipt, moved(closed.order, null));
    for (const [order, code] of [
      [tooDear, "NOT_ENOUGH_MONEY"],
      [tooLate, "ORDER_CLOSED"],
      [isPaid, "ORDER_CLOSED"],
      [closed.order, "ORDER_CLOSED"],
      [hasIt, "ALREADY_HAVE_COURSE"],
    ] as const) {
      expect(await ask(wrong.receipt, moved(wrong.order, order))).toMatchObject({ status: 409, code });
      expect(await correct(wrong.receipt, moved(wrong.order, order))).toMatchObject({ status: 409, code });
    }
    const nowhere = { ...wrong.order, number: "AC-999999" };
    for (const to of [nowhere, wrong.order])
      expect(await correct(wrong.receipt, moved(wrong.order, to))).toMatchObject({
        status: 400,
        fields: ["toOrder"],
      });
    await untouched(wrong);
  });
});

describe("money that never came", () => {
  it("closes the whole order, and frees the Transaction ID", async () => {
    const payment = await paid([physics, 1500], [chemistry, 1200]);
    await workerComesBy();
    expect(await opens(payment.who, physics)).toBe(true);
    const id = await idOf(payment);
    expect(await preview(payment.receipt, neverCame(payment.order))).toMatchObject({ to: null, leftTaka: 0 });
    expect(await correct(payment.receipt, neverCame(payment.order))).toMatchObject({ status: 204 });
    await workerComesBy();
    expect(await statusOf(payment)).toBe("cancelled");
    expect(await opens(payment.who, physics)).toBe(false);
    expect(await opens(payment.who, chemistry)).toBe(false);
    expect(await count("voids", "receipt_id", payment.receipt)).toBe(1);

    expect(await usedBy(id)).toBeNull();
    const real = await buyer(payment, [physics, 1500]);
    expect(await approve(real.order, id)).toMatchObject({ status: 204 });
    // This money cannot be used for anything any more.
    for (const what of [neverCame(null), moved(null, real.order)])
      expect(await correct(payment.receipt, what)).toMatchObject({ status: 409, code: "NOT_CORRECTABLE" });
  });

  it("can be found out after the money was taken off the order", async () => {
    const payment = await paid();
    await correct(payment.receipt, moved(payment.order, null));
    expect(await correct(payment.receipt, neverCame(null))).toMatchObject({ status: 204 });
    expect(await usedBy(await idOf(payment))).toBeNull();
  });
});

describe("a correction that makes no sense", () => {
  it("is refused when the page showed the money on another order", async () => {
    const payment = await paid();
    for (const from of [null, { ...payment.order, number: "AC-999999" }])
      expect(await correct(payment.receipt, neverCame(from))).toMatchObject({
        status: 409,
        code: "STATE_CHANGED",
      });
    await untouched(payment);
  });

  it("is refused for money that paid for nothing", async () => {
    const who = await staff.person();
    const order = await ordered(who);
    await prove(who, order, { transactionId: "LITTLE1" });
    await press(boss, "POST", `/staff/payment-attempts/${await lastAttempt(order)}/confirm`, {
      numberId: await activeId("bkash"),
      amountTaka: 100,
      transactionId: "LITTLE1",
      receivedAt: new Date(Date.now() - 60_000).toISOString(),
      outcome: "underpaid",
    });
    expect(await correct(await receiptOf(order), neverCame(null))).toMatchObject({ code: "NOT_CORRECTABLE" });
  });

  it("is refused when it would change nothing, or asks for something else", async () => {
    const payment = await paid();
    await correct(payment.receipt, moved(payment.order, null));
    expect(await correct(payment.receipt, moved(null, null))).toMatchObject({ status: 400, fields: ["toOrder"] });
    expect(await correct(randomUUID(), neverCame(null))).toMatchObject({ status: 404 });
    const send = (body: object) => press(second, "POST", `/staff/receipts/${payment.receipt}/corrections`, body);
    for (const body of [
      { kind: "miswritten", fromOrder: null, checked: "Looked" },
      { kind: "neverCame", toOrder: "AC-1001", fromOrder: null, checked: "Looked" },
      { kind: "neverCame", fromOrder: null, checked: " " },
    ])
      expect(await send(body)).toMatchObject({ status: 400 });
  });
});

describe("the course", () => {
  it("stays open when the student has it in another way, and for everyone else", async () => {
    const other = await paid();
    const who = await staff.person();
    // Both orders were made before the first was paid.
    const orders = [await ordered(who), await ordered(who, [physics, 1500], [chemistry, 1200])] as const;
    for (const order of orders) {
      await prove(who, order, { transactionId: order.number });
      expect(await approve(order, order.number)).toMatchObject({ status: 204 });
      await workerComesBy();
    }
    const [, twice] = orders;
    const receipt = await receiptOf(twice);
    const { from } = await preview(receipt, neverCame(twice));
    expect(new Map(from?.courses.map(({ id, staysOpen }) => [id, staysOpen]))).toEqual(
      new Map([[physics, true], [chemistry, false]]),
    );
    await correct(receipt, neverCame(twice));
    await workerComesBy();
    expect(await opens(who, physics)).toBe(true);
    expect(await opens(who, chemistry)).toBe(false);
    expect(await opens(other.who, physics)).toBe(true);
  });

  it("closes too when it is being opened at that moment", async () => {
    const payment = await paid();
    await correct(payment.receipt, neverCame(payment.order));
    const [item] = await itemsOf(payment.order);
    const { rows } = await owner.query<{ id: string }>(
      "insert into enrollment.enrollments (student_id, course_id) values ($1, $2) returning id",
      [payment.who.id, physics],
    );
    // Another Worker has opened it, and has not saved that yet.
    await owner.query("begin");
    await owner.query(
      "insert into enrollment.grants (enrollment_id, source, order_item_id) values ($1, 'purchase', $2)",
      [rows[0]?.id, item],
    );
    await owner.query(
      "update commerce.outbox set status = 'delivered', done_at = now() where type = 'PaymentConfirmed' and subject_id = $1",
      [payment.order.id],
    );
    const worker = workerComesBy();
    try {
      await waitForLock(10_000);
    } finally {
      await owner.query("commit");
    }
    await worker;
    expect(await opens(payment.who, physics)).toBe(false);
  });

  it("never opens when the removal comes before the opening", async () => {
    const payment = await paid();
    await correct(payment.receipt, neverCame(payment.order));
    await owner.query(
      `update commerce.outbox set next_try_at = now() + interval '1 hour'
       where type = 'PaymentConfirmed' and subject_id = $1`,
      [payment.order.id],
    );
    await workerComesBy();
    await owner.query("update commerce.outbox set next_try_at = now() where subject_id = $1", [payment.order.id]);
    await workerComesBy();
    expect(await opens(payment.who, physics)).toBe(false);
  });

  it("is closed once, also when the Worker gets the event twice", async () => {
    const payment = await paid();
    await workerComesBy();
    await correct(payment.receipt, neverCame(payment.order));
    await workerComesBy();
    const [item] = await itemsOf(payment.order);
    const grant = async () =>
      (await owner.query("select * from enrollment.grants where order_item_id = $1", [item])).rows;
    const before = await grant();
    expect(before).toMatchObject([{ was_active: true, revoke_reason: "neverCame" }]);
    await owner.query(
      "update commerce.outbox set status = 'pending', done_at = null, next_try_at = now() where subject_id = $1",
      [item],
    );
    await workerComesBy();
    expect(await grant()).toEqual(before);
  });
});

describe("the student whose course closes", () => {
  /** The Worker comes to the closing before it comes to the opening of this order. */
  async function closesFirst(order: Order) {
    for (const wait of ["1 hour", "0 seconds"]) {
      await owner.query(
        `update commerce.outbox set next_try_at = now() + $2::interval
         where type = 'PaymentConfirmed' and subject_id = $1`,
        [order.id, wait],
      );
      await workerComesBy();
    }
  }

  it("is told once for each course, also when the events come twice", async () => {
    const payment = await paid([physics, 1500], [chemistry, 1200]);
    await workerComesBy();
    await correct(payment.receipt, neverCame(payment.order));
    await workerComesBy();
    expect((await closedNews(payment.who)).sort()).toEqual([physics, chemistry].sort());
    await owner.query(
      `update commerce.outbox set status = 'pending', done_at = null, next_try_at = now()
       where type = 'ItemAccessRevocationRequested' and subject_id = any($1)`,
      [await itemsOf(payment.order)],
    );
    await owner.query(
      `update enrollment.outbox set status = 'pending', done_at = null, next_try_at = now()
       where payload->>'studentId' = $1`,
      [payment.who.id],
    );
    await workerComesBy();
    expect(await closedNews(payment.who)).toHaveLength(2);
  });

  it("is not told when the course was never open, or is over", async () => {
    const early = await paid();
    await correct(early.receipt, neverCame(early.order));
    await closesFirst(early.order);
    expect(await opens(early.who, physics)).toBe(false);
    expect(await closedNews(early.who)).toEqual([]);

    const over = await paid();
    await workerComesBy();
    await owner.query(
      "update enrollment.grants set ends_on = '2020-01-01', after_end = 'none', visible_until = null where order_item_id = any($1)",
      [await itemsOf(over.order)],
    );
    await correct(over.receipt, neverCame(over.order));
    await workerComesBy();
    expect(await closedNews(over.who)).toEqual([]);
  });

  it("is not told when the same money opens it again with another order", async () => {
    const wrong = await paid([physics, 1500], [chemistry, 1200]);
    // Made before the first was opened.
    const order = await ordered(wrong.who, [physics, 1500]);
    await workerComesBy();
    expect(await correct(wrong.receipt, moved(wrong.order, order))).toMatchObject({ status: 204 });
    await closesFirst(order);
    expect(await opens(wrong.who, physics)).toBe(true);
    expect(await closedNews(wrong.who)).toEqual([chemistry]);
  });

  it("is told when two orders with the same course close at the same moment", async () => {
    const who = await staff.person();
    // The second has one more course, or its money would open nothing.
    const orders = [await ordered(who), await ordered(who, [physics, 1500], [chemistry, 1200])];
    for (const order of orders) {
      await prove(who, order, { transactionId: order.number });
      expect(await approve(order, order.number)).toMatchObject({ status: 204 });
      await workerComesBy();
    }
    const { rows } = await owner.query<{ id: string }>(
      `select g.order_item_id as id from enrollment.grants g
       join enrollment.enrollments e on e.id = g.enrollment_id
       where e.student_id = $1 and e.course_id = $2`,
      [who.id, physics],
    );
    expect(rows).toHaveLength(2);
    const [first = "", last = ""] = rows.map(({ id }) => id);
    const close = (db: Database, orderItemId: string) =>
      revokePurchase(db, {
        orderItemId,
        studentId: who.id,
        courseId: physics,
        reason: "neverCame",
        opensAgain: false,
      });
    let other: Promise<void> | undefined;
    await staff.db.transaction(async (tx) => {
      await close(tx as unknown as Database, first);
      // Starts before the first is saved. It has to wait, or it still sees that one open.
      other = close(staff.db, last);
      await Promise.race([other, waitForLock(10_000)]);
    });
    await other;
    await workerComesBy();
    expect(await opens(who, physics)).toBe(false);
    expect(await closedNews(who)).toEqual([physics]);
  });
});

describe("what is written about it", () => {
  it("says the same word everywhere, and nothing private in the log or the event", async () => {
    for (const kind of ["moved", "neverCame"] as const) {
      const payment = await paid([physics, 1500], [chemistry, 1200]);
      await workerComesBy();
      await correct(payment.receipt, kind === "moved" ? moved(payment.order, null) : neverCame(payment.order));
      await workerComesBy();
      const events = await removals(payment.order);
      expect(events.map(({ subject_id }) => subject_id)).toEqual(await itemsOf(payment.order));
      for (const { payload } of events)
        expect(payload).toMatchObject({ reason: kind, studentId: payment.who.id });
      const { rows } = await owner.query(
        "select kind, evidence_ref from commerce.corrections where receipt_id = $1",
        [payment.receipt],
      );
      expect(rows).toEqual([{ kind, evidence_ref: "Looked in the bKash app" }]);
      const grants = await owner.query(
        "select distinct revoke_reason from enrollment.grants where order_item_id = any($1)",
        [await itemsOf(payment.order)],
      );
      expect(grants.rows).toEqual([{ revoke_reason: kind }]);
      const entries = await staff.db.select().from(auditLog).where(eq(auditLog.targetId, payment.order.id));
      const entry = entries.find(({ action }) => action === "correction.made");
      expect(entry).toMatchObject({ actorId: second.id, details: { kind, amountTaka: 2700 } });
      const text = JSON.stringify([entry, events]);
      for (const secret of [await idOf(payment), "bKash app"]) expect(text).not.toContain(secret);
    }
  });

  it("is seen in the list of payments", async () => {
    const wrong = await paid();
    await workerComesBy();
    const id = await idOf(wrong);
    expect((await found(id))[0]).toMatchObject({ correction: null, courses: [{ isOpen: true }] });

    await correct(wrong.receipt, moved(wrong.order, null));
    await workerComesBy();
    const first = { firstOrder: wrong.order.number, kind: "moved" };
    expect(await found(id)).toMatchObject([
      { orderNumber: wrong.order.number, correction: { ...first, onOrder: false }, courses: [{ isOpen: false }] },
    ]);
    expect((await found(id))[0]?.correction?.by).toBeTruthy();

    const real = await buyer(wrong, [chemistry, 1200]);
    await correct(wrong.receipt, moved(null, real.order));
    await workerComesBy();
    // Found by both orders and both students.
    for (const search of [id, wrong.order.number, real.order.number, wrong.who.email, real.who.email])
      expect(await found(search)).toMatchObject([
        {
          orderNumber: real.order.number,
          student: { id: real.who.id },
          correction: { ...first, onOrder: true },
          courses: [{ id: chemistry, isOpen: true }],
          totalTaka: 1200,
          amountTaka: 1500,
        },
      ]);
    const gone = await paid();
    await correct(gone.receipt, neverCame(gone.order));
    expect(await found(gone.order.number)).toMatchObject([{ correction: { kind: "neverCame", onOrder: false } }]);
  });
});

describe("the list", () => {
  it("says who may correct a payment", async () => {
    const payment = await paid();
    const checker = await staff.person("subAdmin", "commerce.verifyPayments");
    expect(await rightOf(payment, second)).toBe("yes");
    expect(await rightOf(payment, boss)).toBe("secondPerson");
    expect(await rightOf(payment, checker)).toBe("no");

    // Waiting for its buyer, then on another order: still the same people.
    await correct(payment.receipt, moved(payment.order, null));
    expect([await rightOf(payment, second), await rightOf(payment, boss)]).toEqual(["yes", "secondPerson"]);
    const real = await buyer(payment);
    await correct(payment.receipt, moved(null, real.order));
    expect([await rightOf(real, second), await rightOf(real, boss)]).toEqual(["yes", "secondPerson"]);
    await correct(payment.receipt, neverCame(real.order));
    expect([await rightOf(payment, second), await rightOf(payment, boss)]).toEqual(["no", "no"]);
  });

  it("says no for the buyer, and for money that opened nothing", async () => {
    const order = await pay(second, [await courseFor(500), 500]);
    expect(await rightOf({ order }, second)).toBe("no");

    const who = await staff.person();
    const little = await ordered(who);
    await prove(who, little, { transactionId: "LITTLE2" });
    await press(boss, "POST", `/staff/payment-attempts/${await lastAttempt(little)}/confirm`, {
      numberId: await activeId("bkash"),
      amountTaka: 100,
      transactionId: "LITTLE2",
      receivedAt: new Date(Date.now() - 60_000).toISOString(),
      outcome: "underpaid",
    });
    expect([await rightOf({ order: little }, second), await rightOf({ order: little }, boss)]).toEqual(["no", "no"]);
  });
});

describe("saved together", () => {
  it("or not at all, wherever it stops", async () => {
    const wrong = await paid();
    const real = await buyer(wrong);
    const what = moved(wrong.order, real.order);
    const failing = async (table: string, rule: string) => {
      await owner.query(`alter table commerce.${table} add constraint refused check (${rule}) not valid`);
      try {
        expect((await correct(wrong.receipt, what)).status).toBeGreaterThanOrEqual(400);
      } finally {
        await owner.query(`alter table commerce.${table} drop constraint refused`);
      }
    };
    await failing("outbox", "type <> 'ItemAccessRevocationRequested'");
    await failing("outbox", "type <> 'PaymentConfirmed'");
    await staff.refuseAudit("correction.made", async () => {
      expect((await correct(wrong.receipt, what)).status).toBeGreaterThanOrEqual(400);
    });
    await untouched(wrong);
    expect(await statusOf(real)).toBe("reviewing");
    expect(await correct(wrong.receipt, what)).toMatchObject({ status: 204 });
  });
});

describe("pressed twice", () => {
  it("with the same key is done once, and another request cannot use that key", async () => {
    for (const atOnce of [true, false]) {
      const payment = await paid();
      const key = randomUUID();
      const send = () => correct(payment.receipt, neverCame(payment.order), { key });
      const answers = atOnce ? await Promise.all([send(), send()]) : [await send(), await send()];
      expect(answers.map(({ status }) => status)).toEqual([204, 204]);
      expect(await count("corrections", "receipt_id", payment.receipt)).toBe(1);
      expect(await correct(payment.receipt, moved(payment.order, null), { key })).toMatchObject({
        code: "KEY_REUSED",
      });
    }
  });

  it("by two people is done once", async () => {
    const payment = await paid();
    const third = await staff.person("superAdmin");
    const answers = await Promise.all([
      correct(payment.receipt, neverCame(payment.order)),
      correct(payment.receipt, moved(payment.order, null), { by: third }),
    ]);
    expect(answers.map(({ status }) => status).sort()).toEqual([204, 409]);
    expect(await count("corrections", "receipt_id", payment.receipt)).toBe(1);
  });

  it("while someone approves the same Transaction ID leaves one payment with it", async () => {
    for (const kind of ["moved", "neverCame"] as const) {
      const payment = await paid();
      const real = await buyer(payment);
      const id = await idOf(payment);
      // The correction has to stop just before it is saved, and the approval comes in between.
      await owner.query("begin");
      await owner.query("lock table platform.audit_log in access exclusive mode");
      const correction = correct(
        payment.receipt,
        kind === "moved" ? moved(payment.order, null) : neverCame(payment.order),
      );
      try {
        await waitForLock(10_000);
      } finally {
        await owner.query("commit");
      }
      const [first, approval] = await Promise.all([correction, approve(real.order, id)]);
      expect(first).toMatchObject({ status: 204 });
      expect([204, 409]).toContain(approval.status);
      if (kind === "moved") expect(approval).toMatchObject({ code: "TRANSACTION_ID_TAKEN" });
      const held = await owner.query("select from commerce.incoming_ids where txn_key = $1", [id]);
      expect(held.rowCount).toBe(approval.status === 204 || kind === "moved" ? 1 : 0);
    }
  });
});
