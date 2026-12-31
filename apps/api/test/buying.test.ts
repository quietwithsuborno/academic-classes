import { randomUUID } from "node:crypto";
import {
  cartSchema,
  orderListSchema,
  orderSchema,
  paymentInstructionsSchema,
} from "@academic-classes/contracts/commerce";
import { auditLog } from "@academic-classes/db";
import { desc, eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { boss, manager, move, newCourse, staff, teacher } from "./course-app.js";
import { Ledger } from "./ledger.js";
import {
  activeId,
  askFor,
  buy,
  cartOf,
  chemistry,
  count,
  courseFor,
  daysPass,
  give,
  instructions,
  itemsOf,
  lastAttempt,
  numbers,
  openShop,
  ordered,
  orderOf,
  owner,
  physics,
  press,
  prove,
  setNumber,
  setPrice,
} from "./shop.js";

openShop();

/** The staff finding the money, without their own routes. */
let ledger: Ledger;
beforeAll(async () => {
  ledger = await Ledger.open(staff.appUrl, await activeId("bkash"));
});
afterAll(() => ledger?.close());

describe("the numbers students pay to", () => {
  it("are only for a Super Admin", async () => {
    const helper = await staff.person("subAdmin", "commerce.verifyPayments", "site.edit");
    for (const who of [helper, teacher, await staff.person()]) {
      expect(await who.call("GET", "/staff/payment-numbers")).toMatchObject({ status: 403 });
      const body = { from: null, to: { number: "01700000000", kind: "payment" } };
      const answer = await press(who, "PUT", "/staff/payment-numbers/nagad", body);
      expect(answer).toMatchObject({ status: 403 });
    }
  });

  it("are refused for someone who just lost the role", async () => {
    const former = await staff.person("superAdmin");
    // The route now has an answer to use for a minute, so only the work itself can notice.
    await former.call("GET", "/staff/payment-numbers");
    await staff.setRole(former.id, "subAdmin");
    const answer = await setNumber("nagad", { number: "01700000000", kind: "payment" }, former);
    expect(answer).toMatchObject({ status: 403 });
  });

  it("change at once, and keep the old one for money on its way", async () => {
    await setNumber("nagad", { number: "+88 01800-000001", kind: "payment" });
    const before = await activeId("nagad");
    await setNumber("nagad", { number: "০১৮০০০০০০০২", kind: "payment" });
    const now = (await numbers()).filter(({ provider }) => provider === "nagad");
    expect(now).toMatchObject([{ number: "01800000002", kind: "payment" }]);
    const { rows } = await owner.query(
      "select status from commerce.channel_status where channel_version_id = $1",
      [before],
    );
    expect(rows).toEqual([{ status: "watched" }]);

    // The first one again is the same row, not a third one.
    await setNumber("nagad", { number: "01800000001", kind: "payment" });
    expect(await activeId("nagad")).toBe(before);
    await setNumber("nagad", null);
    expect(await activeId("nagad")).toBe("");
  });

  it("are written down without the whole number", async () => {
    await setNumber("rocket", { number: "019000000017", kind: "sendMoney" });
    const [entry] = await staff.db
      .select()
      .from(auditLog)
      .where(eq(auditLog.action, "paymentNumber.changed"))
      .orderBy(desc(auditLog.id))
      .limit(1);
    expect(entry).toMatchObject({
      actorId: boss.id,
      targetId: "rocket",
      details: { from: null, to: { number: "…017", kind: "sendMoney" } },
    });
    expect(JSON.stringify(entry)).not.toContain("019000000017");
    await setNumber("rocket", null);
  });

  it("change for one of two people who start from the same number", async () => {
    const second = await staff.person("superAdmin");
    const from = await activeId("nagad");
    const to = (number: string) => ({ from: from || null, to: { number, kind: "payment" } });
    const answers = await Promise.all([
      press(boss, "PUT", "/staff/payment-numbers/nagad", to("01800000003")),
      press(second, "PUT", "/staff/payment-numbers/nagad", to("01800000004")),
    ]);
    expect(answers.map(({ status }) => status).sort()).toEqual([200, 409]);
    expect((await numbers()).filter(({ provider }) => provider === "nagad")).toHaveLength(1);
    await setNumber("nagad", null);
  });

  it("are not saved without their line in the audit log", async () => {
    await staff.refuseAudit("paymentNumber.changed", async () => {
      const answer = await setNumber("nagad", { number: "01800000009", kind: "payment" });
      expect(answer.status).toBeGreaterThanOrEqual(400);
    });
    expect(await activeId("nagad")).toBe("");
  });

  it.each([
    ["bkash", "0171111111"],
    ["bkash", "01211111111"],
    // Only Rocket has one digit more.
    ["bkash", "017111111112"],
  ] as const)("are real numbers (%s %s)", async (provider, number) => {
    expect(await setNumber(provider, { number, kind: "sendMoney" })).toMatchObject({
      status: 400,
      fields: ["to.number"],
    });
  });
});

describe("the cart", () => {
  it("holds a course once, with the price of now", async () => {
    const who = await staff.person();
    await who.call("PUT", `/me/cart/${physics}`);
    await who.call("PUT", `/me/cart/${chemistry}`);
    const again = await who.call("PUT", `/me/cart/${physics}`);
    expect(cartSchema.parse(again.data)).toMatchObject({
      buyingOpen: true,
      courses: [
        { courseId: physics, priceTaka: 1500, canBuy: true },
        { courseId: chemistry, priceTaka: 1200, canBuy: true },
      ],
    });
    await who.call("DELETE", `/me/cart/${physics}`);
    await who.call("DELETE", `/me/cart/${physics}`);
    expect((await cartOf(who)).courses.map(({ courseId }) => courseId)).toEqual([chemistry]);
    expect((await cartOf(await staff.person())).courses).toEqual([]);
  });

  it("takes only what can be bought", async () => {
    const who = await staff.person();
    const free = await courseFor(0);
    const draft = await newCourse();
    for (const id of [free, draft, randomUUID()])
      expect(await who.call("PUT", `/me/cart/${id}`)).toMatchObject({ code: "COURSE_NOT_FOR_SALE" });
    await give(who, physics);
    expect(await who.call("PUT", `/me/cart/${physics}`)).toMatchObject({
      code: "ALREADY_HAVE_COURSE",
    });
  });

  it("says which course left the site, and drops the ones this person has", async () => {
    const who = await staff.person();
    const leaving = await courseFor(700);
    await who.call("PUT", `/me/cart/${leaving}`);
    await who.call("PUT", `/me/cart/${physics}`);
    await move(leaving, "archive");
    await give(who, physics);
    expect((await cartOf(who)).courses).toMatchObject([
      { courseId: leaving, priceTaka: null, canBuy: false },
    ]);
  });
});

describe("an order", () => {
  it("has the price and the terms of the server, and empties the cart of its courses", async () => {
    const who = await staff.person();
    const ending = await courseFor(900);
    await staff.db.execute(sql`update catalog.courses set ends_on = '2027-06-30',
      after_end = 'untilDate', visible_until = '2027-12-31' where id = ${ending}`);
    for (const id of [ending, physics, chemistry]) await who.call("PUT", `/me/cart/${id}`);
    const order = await ordered(who, [ending, 900], [physics, 1500]);
    expect(order).toMatchObject({
      status: "needsProof",
      totalTaka: 2400,
      proof: null,
      shownNumbers: [],
    });
    expect(order.number).toMatch(/^AC-\d{4,}$/);
    const days = (until: string) =>
      Math.round((Date.parse(until) - Date.parse(order.createdAt)) / 86_400_000);
    expect([days(order.priceEndsAt), days(order.proofEndsAt)]).toEqual([3, 10]);
    expect((await cartOf(who)).courses.map(({ courseId }) => courseId)).toEqual([chemistry]);

    const { rows } = await owner.query(
      `select ends_on::text, after_end, visible_until::text from commerce.order_items
       where order_id = $1 and course_id = $2`,
      [order.id, ending],
    );
    expect(rows).toEqual([
      { ends_on: "2027-06-30", after_end: "untilDate", visible_until: "2027-12-31" },
    ]);
  });

  it("is refused when the browser says another price, and names the course", async () => {
    const who = await staff.person();
    for (const price of [1, 1199, 1201])
      expect(await buy(who, [[physics, 1500], [chemistry, price]])).toMatchObject({
        status: 409,
        code: "PRICE_CHANGED",
        fields: ["courses.1"],
      });
    expect(await count("orders", "student_id", who.id)).toBe(0);
    expect(await count("operations", "actor_id", who.id)).toBe(0);
  });

  it("is refused for what is not for sale", async () => {
    const who = await staff.person();
    const archived = await courseFor(800);
    await move(archived, "archive");
    for (const id of [archived, await newCourse(), randomUUID()])
      expect(await buy(who, [[physics, 1500], [id, 800]])).toMatchObject({
        status: 409,
        code: "COURSE_NOT_FOR_SALE",
        fields: ["courses.1"],
      });
  });

  it.each([
    ["exams", 2],
    ["live classes", 4],
  ])("is refused for a course that waits for %s, also when it is free", async (_, layout) => {
    const who = await staff.person();
    const waiting = await courseFor(800);
    // In the cart since before the course got this layout.
    await who.call("PUT", `/me/cart/${waiting}`);
    expect((await cartOf(who)).courses).toMatchObject([{ courseId: waiting, priceTaka: 800 }]);
    await staff.db.execute(sql`insert into learning.course_outlines (course_id, qb_class_id, layout)
      values (${waiting}, ${randomUUID()}, ${layout})
      on conflict (course_id) do update set layout = ${layout}`);
    expect((await cartOf(who)).courses).toMatchObject([{ courseId: waiting, priceTaka: null }]);
    expect(await buy(who, [[physics, 1500], [waiting, 800]])).toMatchObject({
      status: 409,
      code: "COURSE_NOT_FOR_SALE",
      fields: ["courses.1"],
    });
    await setPrice(waiting, 0);
    expect(await press(who, "POST", "/me/courses", { courseId: waiting })).toMatchObject({
      status: 409,
      code: "COURSE_NOT_FOR_SALE",
    });
  });

  it("is refused for a course this person has, until that ends", async () => {
    const who = await staff.person();
    const grant = await give(who, physics);
    expect(await buy(who, [[physics, 1500]])).toMatchObject({ code: "ALREADY_HAVE_COURSE" });
    await staff.db.execute(sql`update enrollment.grants set revoked_at = now(),
      revoke_reason = 'test' where id = ${grant}`);
    expect(await buy(who, [[physics, 1500]])).toMatchObject({ status: 200 });
  });

  it.each([
    ["last day is today", 0, "ALREADY_HAVE_COURSE"],
    ["last day was yesterday", -1, undefined],
  ])("knows whether the access has ended (%s)", async (_, days, code) => {
    const who = await staff.person();
    const grant = await give(who, physics);
    await owner.query(
      `update enrollment.grants set after_end = 'none',
         ends_on = (now() at time zone 'Asia/Dhaka')::date + $2::int where id = $1`,
      [grant, days],
    );
    expect((await buy(who, [[physics, 1500]])).code).toBe(code);
  });

  it("is refused while there is no number to pay to", async () => {
    const who = await staff.person();
    const order = await ordered(who);
    await setNumber("bkash", null);
    try {
      expect(await buy(who, [[chemistry, 1200]])).toMatchObject({ code: "BUYING_CLOSED" });
      expect(await instructions(who, order)).toMatchObject({ code: "BUYING_CLOSED" });
      expect((await cartOf(who)).buyingOpen).toBe(false);
    } finally {
      await setNumber("bkash", { number: "01711111111", kind: "sendMoney" });
    }
  });

  it("is the same one when nothing about it is different", async () => {
    const who = await staff.person();
    const first = await ordered(who, [physics, 1500], [chemistry, 1200]);
    const second = await ordered(who, [chemistry, 1200], [physics, 1500]);
    expect(second.id).toBe(first.id);
    expect(await count("operations", "actor_id", who.id)).toBe(1);
    expect((await ordered(who, [physics, 1500])).id).not.toBe(first.id);
  });

  it("is a new one after the price, the terms or the time changed", async () => {
    const who = await staff.person();
    const course = await courseFor(500);
    const first = await ordered(who, [course, 500]);
    await setPrice(course, 600);
    const second = await ordered(who, [course, 600]);
    await staff.db.execute(sql`update catalog.courses set ends_on = '2027-06-30',
      after_end = 'always' where id = ${course}`);
    const third = await ordered(who, [course, 600]);
    await daysPass(third, 4);
    const fourth = await ordered(who, [course, 600]);
    expect(new Set([first.id, second.id, third.id, fourth.id]).size).toBe(4);
  });

  it("stays the same one while its proof is looked at, also after the price ended", async () => {
    const who = await staff.person();
    const order = await ordered(who);
    await prove(who, order, { transactionId: "8N7A6B5C4D" });
    await daysPass(order, 5);
    expect((await ordered(who)).id).toBe(order.id);
  });

  it("is made at most five times, also with ten requests at once", async () => {
    const who = await staff.person();
    const courses = await Promise.all(Array.from({ length: 5 }, (_, at) => courseFor(101 + at)));
    // Ten different orders, so none of them is the same as another.
    const wanted = courses.flatMap((id, at): [string, number][][] => [
      [[id, 101 + at]],
      [[id, 101 + at], [physics, 1500]],
    ]);
    const answers = await Promise.all(
      wanted.map((order) =>
        who.call("POST", "/me/orders", askFor(order), { "idempotency-key": randomUUID() }),
      ),
    );
    const codes = answers.map(({ code }) => code ?? "ok").sort();
    expect(codes).toEqual([
      ...Array<string>(5).fill("TOO_MANY_OPEN_ORDERS"),
      ...Array<string>(5).fill("ok"),
    ]);
    expect(await count("orders", "student_id", who.id)).toBe(5);

    // One that has ended makes room.
    const { orders } = orderListSchema.parse((await who.call("GET", "/me/orders")).data);
    await daysPass(orders[0] ?? { id: "" }, 11);
    expect(await buy(who, [[chemistry, 1200]])).toMatchObject({ status: 200 });
  }, 40_000);

  it("needs a login, a key, and different courses", async () => {
    const who = await staff.person();
    const path = `${staff.url}/api/v1/me/orders`;
    expect((await fetch(path)).status).toBe(401);
    expect(await who.call("POST", "/me/orders", askFor([[physics, 1500]]))).toMatchObject({
      status: 400,
      fields: ["Idempotency-Key"],
    });
    expect(await buy(who, [[physics, 1500], [physics, 1500]])).toMatchObject({ status: 400 });
    expect(await buy(who, [])).toMatchObject({ status: 400 });
  });

  it("is refused for an account that was just closed", async () => {
    const who = await staff.person();
    // The route now has an answer to use for a minute, so only the work itself can notice.
    await cartOf(who);
    await staff.db.execute(sql`update identity.users set status = 'suspended' where id = ${who.id}`);
    expect(await buy(who, [[physics, 1500]])).toMatchObject({ status: 403 });
    expect(await who.call("PUT", `/me/cart/${physics}`)).toMatchObject({ status: 403 });
  });

  it("can be asked for ten times a minute", async () => {
    const who = await staff.person();
    const ask = () =>
      who.call("POST", "/me/orders", askFor([[physics, 1500]]), { "idempotency-key": randomUUID() });
    for (let call = 0; call < 10; call++) expect((await ask()).status).toBe(200);
    expect(await ask()).toMatchObject({ status: 429, code: "RATE_LIMITED" });
  });
});

describe("the same key", () => {
  it("makes one order, one after the other and at once", async () => {
    for (const atOnce of [false, true]) {
      const who = await staff.person();
      const key = randomUUID();
      // In capitals it is still the same key.
      const calls = [key, key.toUpperCase()].map(
        (one) => () => buy(who, [[physics, 1500]], one),
      );
      const answers = [];
      if (atOnce) answers.push(...(await Promise.all(calls.map((call) => call()))));
      else for (const call of calls) answers.push(await call());
      const ids = answers.map(({ data }) => orderSchema.parse(data).id);
      expect(ids[0]).toBe(ids[1]);
      expect(await count("orders", "student_id", who.id)).toBe(1);
    }
  });

  it("still gives that order after the price changed", async () => {
    const who = await staff.person();
    const course = await courseFor(500);
    const key = randomUUID();
    const first = await buy(who, [[course, 500]], key);
    await setPrice(course, 600);
    expect((await buy(who, [[course, 500]], key)).data).toEqual(first.data);
  });

  it("is refused with other data, for other work and from someone else", async () => {
    const [who, other] = [await staff.person(), await staff.person()];
    const key = randomUUID();
    const order = orderSchema.parse((await buy(who, [[physics, 1500]], key)).data);
    const refused = { status: 409, code: "KEY_REUSED" };
    expect(await buy(who, [[chemistry, 1200]], key)).toMatchObject(refused);
    expect(await buy(other, [[physics, 1500]], key)).toMatchObject(refused);
    expect(await prove(who, order, { transactionId: "A1" }, key)).toMatchObject(refused);
  });

  it("takes one proof, one after the other and at once", async () => {
    for (const atOnce of [false, true]) {
      const who = await staff.person();
      const order = await ordered(who);
      const key = randomUUID();
      const send = () => prove(who, order, { senderPhone: "01712345678" }, key);
      const answers = atOnce ? await Promise.all([send(), send()]) : [await send(), await send()];
      expect(answers.map(({ status }) => status)).toEqual([200, 200]);
      expect(await count("payment_attempts", "order_id", order.id)).toBe(1);
      const other = await prove(who, order, { senderPhone: "01712345679" }, key);
      expect(other).toMatchObject({ code: "KEY_REUSED" });
    }
  });
});

describe("where to pay", () => {
  it("shows the numbers of now, and remembers which ones were shown", async () => {
    const who = await staff.person();
    const order = await ordered(who, [physics, 1500], [chemistry, 1200]);
    const first = paymentInstructionsSchema.parse((await instructions(who, order)).data);
    expect(first).toMatchObject({ totalTaka: 2700, numbers: [{ number: "01711111111" }] });
    await setNumber("bkash", { number: "01722222222", kind: "sendMoney" });
    const second = paymentInstructionsSchema.parse((await instructions(who, order)).data);
    expect(second.numbers.map(({ number }) => number)).toEqual(["01722222222"]);
    expect((await orderOf(who, order)).shownNumbers.map(({ number }) => number).sort()).toEqual([
      "01711111111",
      "01722222222",
    ]);
    await setNumber("bkash", { number: "01711111111", kind: "sendMoney" });
  });

  it("is not told once the price has ended, or while a proof is looked at", async () => {
    const who = await staff.person();
    const old = await ordered(who);
    await daysPass(old, 4);
    expect(await instructions(who, old)).toMatchObject({ code: "ORDER_CLOSED" });
    const sent = await ordered(who, [chemistry, 1200]);
    await prove(who, sent, { lastDigits: "4521" });
    expect(await instructions(who, sent)).toMatchObject({ code: "PROOF_PENDING" });
  });
});

describe("a proof", () => {
  it("is taken with any one of the three, and shown to its owner", async () => {
    const cases = [
      [{ transactionId: " 8n7a 6b5c " }, "8n7a 6b5c", null],
      [{ senderPhone: "+৮৮ ০১৭১২-৩৪৫৬৭৮" }, null, "01712345678"],
      [{ lastDigits: "৪৫২১" }, null, "4521"],
      [{ transactionId: "X1", senderPhone: "01712345678", lastDigits: "678" }, "X1", "01712345678"],
    ] as const;
    for (const [proof, transactionId, sender] of cases) {
      const who = await staff.person();
      const order = await ordered(who);
      const answer = await prove(who, order, proof);
      expect(answer.status).toBe(200);
      expect(orderSchema.parse(answer.data)).toMatchObject({
        status: "reviewing",
        proof: { transactionId, sender, rejection: null },
      });
    }
  });

  it.each([
    [{}],
    [{ transactionId: "  " }],
    [{ transactionId: "--" }],
    [{ senderPhone: "0171234567" }],
    [{ lastDigits: "12" }],
    [{ transactionId: "X1", amount: 5 }],
  ])("is refused when it says nothing that can be found (%j)", async (proof) => {
    const who = await staff.person();
    expect(await prove(who, await ordered(who), proof)).toMatchObject({ status: 400 });
  });

  it("names only a number this student was shown", async () => {
    const who = await staff.person();
    const order = await ordered(who);
    const numberId = await activeId("bkash");
    const proof = { transactionId: "X1", numberId };
    expect(await prove(who, order, proof)).toMatchObject({ status: 400, fields: ["numberId"] });
    await instructions(who, order);
    expect(await prove(who, order, proof)).toMatchObject({ status: 200 });
  });

  it("waits for the answer to the one before", async () => {
    const who = await staff.person();
    const order = await ordered(who);
    const answers = await Promise.all(["A1", "B2"].map((transactionId) => prove(who, order, { transactionId })));
    expect(answers.map(({ code }) => code ?? "ok").sort()).toEqual(["PROOF_PENDING", "ok"]);
  });

  it("does not say that someone else sent the same ID", async () => {
    const [one, two] = [await staff.person(), await staff.person()];
    await prove(one, await ordered(one), { transactionId: "SAMEID01" });
    const answer = await prove(two, await ordered(two), { transactionId: "SAMEID01" });
    expect(answer.status).toBe(200);
  });

  it("is taken until the tenth day, and not after it", async () => {
    const who = await staff.person();
    const order = await ordered(who);
    await daysPass(order, 9);
    expect((await orderOf(who, order)).status).toBe("needsProof");
    await daysPass(order, 2);
    expect((await orderOf(who, order)).status).toBe("expired");
    expect(await prove(who, order, { transactionId: "X1" })).toMatchObject({ code: "ORDER_CLOSED" });
  });

  it("can follow a rejected one for three days more", async () => {
    const who = await staff.person();
    const order = await ordered(who);
    await prove(who, order, { transactionId: "WRONG1" });
    await daysPass(order, 12);
    // In time, so it does not end while the staff take long.
    expect((await orderOf(who, order)).status).toBe("reviewing");
    await ledger.reject({ id: order.id, items: [] }, await lastAttempt(order));
    const rejected = await orderOf(who, order);
    expect(rejected).toMatchObject({
      status: "rejected",
      proof: { transactionId: "WRONG1", rejection: { code: "notFound" } },
    });
    const left = (Date.parse(rejected.proofEndsAt) - Date.now()) / 86_400_000;
    expect(left).toBeGreaterThan(2.9);
    expect(left).toBeLessThan(3.1);
    const second = await prove(who, order, { transactionId: "RIGHT1" });
    expect(orderSchema.parse(second.data)).toMatchObject({
      status: "reviewing",
      proof: { transactionId: "RIGHT1", rejection: null },
    });
  });
});

describe("a paid order", () => {
  it("opens its courses before it is called paid, and takes nothing more", async () => {
    const who = await staff.person();
    const order = await ordered(who, [physics, 1500], [chemistry, 1200]);
    const items = await itemsOf(order);
    await prove(who, order, { transactionId: "PAID1" });
    const attempt = await lastAttempt(order);
    const prices = order.items.map(({ priceTaka }) => priceTaka);
    await ledger.settle({ id: order.id, items }, prices, { attempt });
    const status = async () => (await orderOf(who, order)).status;
    expect(await status()).toBe("activating");
    await give(who, order.items[0]?.courseId ?? "", items[0]);
    expect(await status()).toBe("activating");
    const last = await give(who, order.items[1]?.courseId ?? "", items[1]);
    expect(await status()).toBe("paid");
    // Taking a course away later does not make the order wait again.
    await staff.db.execute(sql`update enrollment.grants set revoked_at = now(),
      revoke_reason = 'test' where id = ${last}`);
    expect(await status()).toBe("paid");

    const closed = { status: 409, code: "ORDER_CLOSED" };
    expect(await prove(who, order, { transactionId: "PAID2" })).toMatchObject(closed);
    expect(await instructions(who, order)).toMatchObject(closed);
  });
});

describe("the orders of someone else", () => {
  it("do not exist", async () => {
    const [who, other] = [await staff.person(), await staff.person()];
    const order = await ordered(who);
    const missing = { status: 404, code: "NOT_FOUND" };
    for (const person of [other, manager, boss]) {
      expect(await person.call("GET", `/me/orders/${order.id}`)).toMatchObject(missing);
      expect(await instructions(person, order)).toMatchObject(missing);
      expect(await prove(person, order, { transactionId: "X1" })).toMatchObject(missing);
    }
    expect((await orderOf(who, order)).status).toBe("needsProof");
    const list = async (after = "") =>
      orderListSchema.parse((await other.call("GET", `/me/orders${after}`)).data).orders;
    await ordered(other);
    expect(await list()).toHaveLength(1);
    // Someone else's id as a place to start from gives nothing.
    expect(await list(`?after=${order.id}`)).toEqual([]);
  });
});

describe("the list of orders", () => {
  it("comes newest first, twenty at a time", async () => {
    const who = await staff.person();
    const made: string[] = [];
    for (let at = 0; at < 23; at++) {
      const order = await ordered(who);
      made.unshift(order.id);
      await daysPass(order, 100 - at);
    }
    const page = async (after = "") =>
      orderListSchema.parse((await who.call("GET", `/me/orders${after}`)).data);
    const first = await page();
    const second = await page(`?after=${first.orders.at(-1)?.id}`);
    expect([first.more, second.more]).toEqual([true, false]);
    expect([...first.orders, ...second.orders].map(({ id }) => id)).toEqual(made);
  }, 40_000);
});
