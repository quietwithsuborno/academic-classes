import { outcomeOf } from "@academic-classes/testing";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { anik, bina, chitra, createLedgerDatabase, Ledger, newId, type Paid } from "./ledger.js";

// Two people press at the same moment. The second always has to wait for the first, and then sees
// what the first one did.

let url: string;
/** `desk` prepares and looks. `one` and `two` work at the same time. */
let desk: Ledger;
let one: Ledger;
let two: Ledger;
beforeAll(async () => {
  url = (await createLedgerDatabase()).appUrl;
  desk = await Ledger.open(url);
  [one, two] = [await Ledger.open(url, desk.channel), await Ledger.open(url, desk.channel)];
});
afterAll(() => Promise.all([desk, one, two].map((ledger) => ledger?.close())));

type Work = (ledger: Ledger) => Promise<unknown>;

/** `first` has done its work but not committed yet when `second` begins. */
async function race(first: Work, second: Work) {
  const { pid } = await two.row("select pg_backend_pid() as pid");
  const ready = Promise.withResolvers<void>();
  const release = Promise.withResolvers<void>();
  one.pause = () => {
    ready.resolve();
    return release.promise;
  };
  const firstOutcome = outcomeOf(first(one));
  await Promise.race([ready.promise, firstOutcome]);

  let done = false;
  const secondOutcome = outcomeOf(second(two)).finally(() => (done = true));
  let waited = false;
  while (!done && !waited) {
    const { waits } = await desk.row(
      "select wait_event_type = 'Lock' as waits from pg_stat_activity where pid = $1",
      [pid],
    );
    waited = waits === true;
  }
  release.resolve();
  const outcomes = { first: await firstOutcome, second: await secondOutcome, waited };
  one.pause = undefined;
  return outcomes;
}
/** The first one is done; the second waited and was refused by this rule. */
const refusedBy = (rule: string) => ({ first: "ok", second: rule, waited: true });
const bothDone = { first: "ok", second: "ok", waited: true };

const from = (paid: Paid, amount: number) => [{ amount, allocation: paid.allocations[0] }];
async function sent(amount: number) {
  const paid = await desk.paid([amount]);
  const refund = await desk.refund(paid, from(paid, amount));
  return { paid, refund, transfer: await desk.send(paid, refund, amount) };
}
async function gone(amount: number) {
  const all = await sent(amount);
  await desk.result(all.paid, all.transfer, "completed", { amount });
  return all;
}

describe("at the same moment", () => {
  it("two orders cannot use the same money", async () => {
    const receipt = await desk.loose(1500);
    const [a, b] = [await desk.order([1000]), await desk.order([1000])];
    const put = (order: typeof a, by: string) => (ledger: Ledger) =>
      ledger.operation(by, [order.id], [receipt], () =>
        ledger.allocate(receipt, order.items[0], 1000),
      );
    expect(await race(put(a, anik), put(b, bina))).toEqual(refusedBy("receipt_limit"));
    expect(await desk.money({ receipt })).toBe("U500 F1000 H0 R0 X0");
    expect([await desk.orderStatus(a), await desk.orderStatus(b)]).toEqual(["settled", "open"]);
  });

  it("one course cannot be paid twice", async () => {
    const order = await desk.order([1000]);
    const receipts = [await desk.loose(1000), await desk.loose(1000)];
    const put = (receipt: string, by: string) => (ledger: Ledger) =>
      ledger.operation(by, [order.id], [receipt], () =>
        ledger.allocate(receipt, order.items[0], 1000),
      );
    expect(await race(put(receipts[0]!, anik), put(receipts[1]!, bina))).toEqual(
      refusedBy("item_limit"),
    );
    expect(await desk.money({ receipt: receipts[1]! })).toBe("U1000 F0 H0 R0 X0");
  });

  it("two approvals of one order leave one receipt and one event", async () => {
    const order = await desk.order([1000]);
    const settle = (by: string) => (ledger: Ledger) => ledger.settle(order, [1000], { by });
    expect(await race(settle(anik), settle(bina))).toEqual(refusedBy("item_limit"));
    const receipts = "select id from commerce.receipts where order_id = $1";
    expect(await desk.rows(receipts, [order.id])).toHaveLength(1);
    expect(await desk.events("PaymentConfirmed", order.id)).toBe(1);
  });

  it("one Transaction ID is taken once", async () => {
    const id = newId();
    const take = (ledger: Ledger) => ledger.loose(500, { id });
    expect(await race(take, take)).toEqual(refusedBy("incoming_id_once"));
  });

  it("a refund is decided once", async () => {
    const paid = await desk.paid([1000]);
    const refund = await desk.requestRefund(paid, from(paid, 600));
    const decide = (by: string) => (ledger: Ledger) => ledger.decide(paid, refund, { by });
    expect(await race(decide(anik), decide(chitra))).toEqual(refusedBy("refund_decisions_pkey"));
  });

  it("two refunds cannot take the same money", async () => {
    const paid = await desk.paid([1000]);
    const ask = (by: string) => (ledger: Ledger) => ledger.requestRefund(paid, from(paid, 600), { by });
    expect(await race(ask(anik), ask(chitra))).toEqual(refusedBy("allocation_limit"));
    expect(await desk.money(paid)).toBe("U0 F400 H600 R0 X0");
  });

  it("a refund is sent once, and so is a receipt with two refunds", async () => {
    const paid = await desk.paid([1500]);
    const refunds = [
      await desk.refund(paid, from(paid, 500)),
      await desk.refund(paid, from(paid, 300)),
    ];
    const send = (at: 0 | 1, by: string) => (ledger: Ledger) =>
      ledger.send(paid, refunds[at]!, at ? 300 : 500, by);
    expect(await race(send(0, anik), send(1, bina))).toEqual(refusedBy("one_running"));

    const single = await desk.paid([1500]);
    const refund = await desk.refund(single, from(single, 500));
    const same = (by: string) => (ledger: Ledger) => ledger.send(single, refund, 500, by);
    expect(await race(same(anik), same(bina))).toEqual(refusedBy("one_running"));
  });

  it("an ID is either money that came or money we sent", async () => {
    for (const order of ["received first", "sent first"]) {
      const { paid, transfer } = await sent(500);
      const id = newId();
      const receive: Work = (ledger) => ledger.loose(500, { id });
      const complete: Work = (ledger) =>
        ledger.result(paid, transfer, "completed", { amount: 500, id });
      const outcomes =
        order === "sent first" ? await race(complete, receive) : await race(receive, complete);
      expect(outcomes).toEqual(refusedBy("own_transfer_id"));
    }
  });

  it("no more comes back than was sent", async () => {
    const { paid, transfer } = await gone(500);
    const comeBack = async () => {
      const id = newId("BACK");
      const proposal = await desk.agreed("return.record", transfer, 300, id);
      return (ledger: Ledger) =>
        ledger.on(paid, bina, () => ledger.addReturn(transfer, 300, id, proposal));
    };
    expect(await race(await comeBack(), await comeBack())).toEqual(refusedBy("return_limit"));
    expect(await desk.money(paid)).toBe("U0 F0 H300 R200 X0");
  });

  it("money is taken off a course before a refund of it, or after", async () => {
    const refundOf = (paid: Paid): Work => (ledger) => ledger.requestRefund(paid, from(paid, 500));
    const takeOff = (paid: Paid): Work => (ledger) =>
      ledger.correct(paid, "moved", paid.allocations, { by: chitra });
    const a = await desk.paid([1500]);
    expect(await race(takeOff(a), refundOf(a))).toEqual(refusedBy("refund_source"));
    expect(await desk.money(a)).toBe("U1500 F0 H0 R0 X0");
    const b = await desk.paid([1500]);
    expect(await race(refundOf(b), takeOff(b))).toEqual(bothDone);
    expect(await desk.money(b)).toBe("U1000 F0 H500 R0 X0");
  });
});

it("eight people at random never lock each other out or break a total", async () => {
  const people = await Promise.all(
    Array.from({ length: 8 }, () => Ledger.open(url, desk.channel)),
  );
  try {
    const orders = await inOrder([1, 2, 3, 4, 5, 6], () => desk.order([300, 200]));
    const receipts = await inOrder([1, 2, 3, 4, 5], () => desk.loose(900));
    const any = <T>(list: T[]): T => list[Math.floor(Math.random() * list.length)]!;
    const outcomes = await Promise.all(
      people.map(async (person) => {
        const seen: string[] = [];
        for (let turn = 0; turn < 40; turn++) {
          const [order, other] = [any(orders), any(orders)];
          const [receipt, second] = [any(receipts), any(receipts)];
          const by = any([anik, bina, chitra]);
          // Both orders and both receipts are locked, in any order.
          const both: [string[], string[]] = [
            [...new Set([order.id, other.id])],
            [...new Set([receipt, second])],
          ];
          const work = any<() => Promise<unknown>>([
            () =>
              person.operation(by, ...both, async () => {
                await person.allocate(receipt, order.items[0], 300);
                await person.allocate(second, order.items[1], 200);
              }),
            () => person.operation(by, ...both, () => person.addRefund(receipt, [{ amount: 100 }])),
            () =>
              person.operation(by, ...both, async () => {
                const placed = await person.rows<{ id: string }>(
                  `select a.id from commerce.allocations a where a.receipt_id = $1
                     and not exists (select from commerce.reversals v where v.allocation_id = a.id)`,
                  [receipt],
                );
                await person.addCorrection(receipt, "moved", placed.map(({ id }) => id));
              }),
          ]);
          seen.push(await outcomeOf(work()));
        }
        return seen;
      }),
    );
    const all = outcomes.flat();
    expect(all).toContain("ok");
    // A code without a name is the database itself giving up, for example 40P01, a deadlock.
    expect(all.filter((outcome) => /^[0-9A-Z]{5}$/.test(outcome))).toEqual([]);
  } finally {
    await Promise.all(people.map((person) => person.close()));
  }
});

async function inOrder<T, R>(list: T[], work: (one: T) => Promise<R>): Promise<R[]> {
  const results: R[] = [];
  for (const one of list) results.push(await work(one));
  return results;
}

it("keeps totals that are the same when counted again", async () => {
  expect(await desk.wrongTotals()).toEqual([]);
});
