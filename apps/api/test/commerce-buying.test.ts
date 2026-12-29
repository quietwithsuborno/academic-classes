import { randomUUID } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import { outcomeOf } from "@academic-classes/testing";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { anik, bina, createLedgerDatabase, Ledger, newId, type Order, student } from "./ledger.js";

// What the database itself allows when a student buys. The money that comes back is in
// commerce-refunds.test.ts, and our own mistakes are in commerce-corrections.test.ts.

let ledger: Ledger;
beforeAll(async () => {
  ledger = await Ledger.open((await createLedgerDatabase()).appUrl);
});
afterAll(() => ledger?.close());

const confirm = (order: Order, attempt: string, by = anik) =>
  ledger.operation(by, [order.id], [], () =>
    ledger.add("attempt_decisions", { attempt_id: attempt, verdict: "confirmed" }),
  );
const expired = async (order: Order) =>
  (await ledger.row("select commerce.order_expired($1) as expired", [order.id])).expired;

describe("an order", () => {
  it("gets a number from 1001 on, which nobody can choose or change", async () => {
    const [first, second] = [await ledger.order([100]), await ledger.order([100])];
    const [a, b] = await ledger.rows<{ no: string }>(
      "select no from commerce.orders where id in ($1, $2) order by no",
      [first.id, second.id],
    );
    expect(Number(a?.no)).toBeGreaterThanOrEqual(1001);
    expect(Number(b?.no)).toBeGreaterThan(Number(a?.no));
    const chosen = ledger.rows(
      `insert into commerce.orders (no, student_id, price_ends_at, proof_ends_at,
         late_claim_ends_at, resubmit_days, operation_id)
       values (5, uuidv7(), now(), now(), now(), 3, uuidv7())`,
    );
    expect(await outcomeOf(chosen)).toBe("428C9");
    expect(await outcomeOf(ledger.rows("update commerce.orders set no = default"))).toBe("42501");
  });

  it("has at least one course, and gets no course later", async () => {
    expect(await outcomeOf(ledger.order([]))).toBe("order_empty");
    const order = await ledger.order([500]);
    const more = ledger.operation(anik, [order.id], [], () =>
      ledger.add("order_items", { order_id: order.id, course_id: randomUUID(), price_taka: 5 }),
    );
    expect(await outcomeOf(more)).toBe("order_closed");
  });

  it("is paid with one event, which carries what was promised for each course", async () => {
    const paid = await ledger.paid([1500, 1000], { total: 3000 });
    expect(await ledger.money(paid)).toBe("U500 F2500 H0 R0 X0");
    expect(await ledger.orderStatus(paid.order)).toBe("settled");
    const events = await ledger.rows<{ payload: { items: object[] } }>(
      "select payload from commerce.outbox where type = 'PaymentConfirmed' and subject_id = $1",
      [paid.order.id],
    );
    expect(events).toHaveLength(1);
    expect(events[0]?.payload.items).toMatchObject([
      { orderItemId: paid.order.items[0], endsOn: "2027-06-30", afterEnd: "always" },
      { orderItemId: paid.order.items[1], endsOn: "2027-06-30", afterEnd: "always" },
    ]);
  });
});

describe("money on an order", () => {
  let order: Order;
  beforeAll(async () => {
    order = await ledger.order([1000, 500]);
  });
  /** Takes a receipt of this amount for the order, and puts these amounts on its courses. */
  const put = (total: number, amounts: number[], then = async () => {}, finish = true) =>
    outcomeOf(
      ledger.operation(
        anik,
        [order.id],
        [],
        async () => {
          const receipt = await ledger.receive(total, { order_id: order.id });
          for (const [at, amount] of amounts.entries())
            await ledger.allocate(receipt, order.items[at], amount);
          await then();
        },
        { finish },
      ),
    );

  it("pays all of its courses or none", async () => {
    expect(await put(1000, [1000])).toBe("order_partly_paid");
  });
  it("is never more than the price", async () => {
    expect(await put(1500, [1001])).toBe("item_limit");
  });
  it("is never more than what came in", async () => {
    expect(await put(1400, [1000, 500])).toBe("receipt_limit");
  });

  it("cannot be written by code that forgets a step", async () => {
    const paid = [1000, 500];
    expect(await put(1500, paid, undefined, false)).toBe("order_status_stale");
    const withoutEvent = async () => {
      await ledger.rows("select commerce.derive_status($1)", [[order.id]]);
    };
    expect(await put(1500, paid, withoutEvent, false)).toBe("order_event_missing");
    const withoutLock = ledger.operation(anik, [], [], async () => {
      await ledger.allocate(await ledger.receive(1500), order.items[0], 1000);
    });
    expect(await outcomeOf(withoutLock)).toBe("order_not_locked");
    const status = ledger.operation(
      anik,
      [],
      [],
      () => ledger.rows("select commerce.derive_status($1)", [[order.id]]),
      { lock: false, finish: false },
    );
    expect(await outcomeOf(status)).toBe("order_not_locked");
  });

  it("is never taken by the buyer, also when the buyer is one of the staff", async () => {
    const mine = ledger.operation(student, [order.id], [], () =>
      ledger.receive(1500, { order_id: order.id }),
    );
    expect(await outcomeOf(mine)).toBe("own_order");
    const paid = await ledger.paid([5]);
    const touch = ledger.operation(student, [], [paid.receipt], async () => {});
    expect(await outcomeOf(touch)).toBe("own_order");
  });
});

describe("an operation", () => {
  it("locks once, and only what exists", async () => {
    const order = await ledger.order([5]);
    const twice = ledger.operation(anik, [order.id], [], (operation) =>
      ledger.rows("select commerce.lock_rows($1, $2, $3)", [operation, [order.id], []]),
    );
    expect(await outcomeOf(twice)).toBe("lock_once");
    const nothing = async () => {};
    const noOrder = ledger.operation(anik, [randomUUID()], [], nothing);
    expect(await outcomeOf(noOrder)).toBe("lock_unknown_row");
    const noReceipt = ledger.operation(anik, [], [randomUUID()], nothing);
    expect(await outcomeOf(noReceipt)).toBe("lock_unknown_row");
  });

  it("writes only in its own name, with the time of the database", async () => {
    const old = await ledger.operation(bina, [], [], async (operation) => operation);
    const asOther = ledger.operation(anik, [], [], () =>
      ledger.add("proposals", {
        action: "transfer.failed",
        target_id: randomUUID(),
        evidence_ref: "proof",
        operation_id: old,
      }),
    );
    expect(await outcomeOf(asOther)).toBe("operation_missing");
    const order = await ledger.order([5]);
    expect(await outcomeOf(ledger.claim(order, { at: "2020-01-01" }))).toBe("server_clock");
  });
});

describe("a proof", () => {
  it("is looked at one by one, and decided once", async () => {
    const order = await ledger.order([500]);
    const first = await ledger.claim(order);
    expect(await outcomeOf(ledger.claim(order))).toBe("one_awaiting");
    await ledger.reject(order, first);
    const second = await ledger.claim(order);
    expect(await outcomeOf(ledger.reject(order, first, "other"))).toBe("attempt_decisions_pkey");
    expect(await outcomeOf(confirm(order, second))).toBe("attempt_without_order");
    await ledger.settle(order, [500], { attempt: second });
    expect(await ledger.orderStatus(order)).toBe("settled");
  });

  it("in time keeps the order open, and a rejection gives three more days", async () => {
    const order = await ledger.order([500], { proof: "1 second" });
    const nothingSent = await ledger.order([500], { proof: "1 second" });
    const attempt = await ledger.claim(order);
    await sleep(1300);
    expect([await expired(order), await expired(nothingSent)]).toEqual([false, true]);
    await ledger.reject(order, attempt);
    expect(await expired(order)).toBe(false);
    await ledger.settle(order, [500], { attempt: await ledger.claim(order) });
    expect(await ledger.orderStatus(order)).toBe("settled");
  });

  it("that comes too late is paid through a new order, once", async () => {
    const old = await ledger.order([500], { proof: "0 seconds" });
    const attempt = await ledger.claim(old);
    expect(await expired(old)).toBe(true);
    expect(await outcomeOf(ledger.settle(old, [500]))).toBe("order_closed");
    const order = await ledger.operation(anik, [old.id], [], async () => {
      const order = await ledger.addOrder([500], { replaces: old });
      await ledger.add("attempt_decisions", { attempt_id: attempt, verdict: "confirmed" });
      const receipt = await ledger.receive(500, { order_id: old.id, attempt_id: attempt });
      await ledger.allocate(receipt, order.items[0], 500);
      return order;
    });
    expect(await ledger.orderStatus(order)).toBe("settled");
    expect(await outcomeOf(ledger.order([1], { replaces: old }))).toBe(
      "orders_replaces_order_id_key",
    );
    const open = await ledger.order([5]);
    expect(await outcomeOf(ledger.order([5], { replaces: open }))).toBe("order_not_replaceable");
  });
});

describe("a Transaction ID", () => {
  it("counts once, unless a second person agrees that there are two", async () => {
    const id = newId();
    await ledger.loose(100, { id });
    expect(await outcomeOf(ledger.loose(200, { id }))).toBe("incoming_id_once");
    const second = { id, distinct_no: 1 };
    expect(await outcomeOf(ledger.loose(200, second))).toBe("approval_missing");
    const proposal_id = await ledger.agreed("receipt.distinct", ledger.channel, 200, id);
    const another = ledger.loose(300, { ...second, proposal_id });
    expect(await outcomeOf(another)).toBe("approval_missing");
    expect(await outcomeOf(ledger.loose(200, { ...second, proposal_id }))).toBe("ok");
  });

  it("is written clean", async () => {
    expect(await outcomeOf(ledger.loose(1, { id: "ab c" }))).toBe("receipts_key_check");
  });
});

it("keeps totals that are the same when counted again", async () => {
  expect(await ledger.wrongTotals()).toEqual([]);
});
