import { outcomeOf } from "@academic-classes/testing";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { anik, bina, createLedgerDatabase, Ledger, newId, type Paid } from "./ledger.js";

// When the staff wrote something wrong. Nothing is changed or deleted: a new row says what is true.

let ledger: Ledger;
beforeAll(async () => {
  ledger = await Ledger.open((await createLedgerDatabase()).appUrl);
});
afterAll(() => ledger?.close());

const removals = (item: string | undefined) =>
  ledger.events("ItemAccessRevocationRequested", String(item));
const receiptRow = ({ receipt }: Paid) =>
  ledger.row("select * from commerce.receipts where id = $1", [receipt]);

describe("money on the wrong course", () => {
  it("is taken off that course only, and can go to another order", async () => {
    const paid = await ledger.paid([500, 500]);
    const [first, second] = paid.allocations;
    const refund = await ledger.refund(paid, [{ amount: 200, allocation: first }]);
    await ledger.correct(paid, "moved", [first!]);
    expect(await ledger.orderStatus(paid.order)).toBe("reversed");
    expect(await ledger.money(paid)).toBe("U300 F500 H200 R0 X0");
    expect(await removals(paid.order.items[0])).toBe(1);
    expect(await removals(paid.order.items[1])).toBe(0);

    await ledger.withdraw(paid, refund, 200);
    expect(await ledger.money(paid)).toBe("U500 F500 H0 R0 X0");
    const again = ledger.requestRefund(paid, [{ amount: 1, allocation: first }]);
    expect(await outcomeOf(again)).toBe("refund_source");
    expect(await outcomeOf(ledger.correct(paid, "moved", [first!]))).toBe("reversals_pkey");

    const right = await ledger.order([500]);
    await ledger.operation(bina, [right.id], [paid.receipt], () =>
      ledger.allocate(paid.receipt, right.items[0], 500),
    );
    expect(await ledger.orderStatus(right)).toBe("settled");
    const own = ledger.correct(paid, "moved", [second!], { by: anik });
    expect(await outcomeOf(own)).toBe("approval_missing");
  });

  it("explains a refund only with a reversal of the same receipt", async () => {
    const reversed = async () => {
      const paid = await ledger.paid([500]);
      await ledger.correct(paid, "moved", paid.allocations);
      return paid;
    };
    const [paid, other, normal] = [await reversed(), await reversed(), await ledger.paid([500])];
    const refund = ({ receipt, ...where }: Paid, line: object) =>
      outcomeOf(
        ledger.on({ receipt, ...where }, bina, async () => {
          const refund_id = await ledger.add("refunds", { receipt_id: receipt });
          await ledger.add("refund_lines", {
            refund_id,
            line_no: 1,
            receipt_id: receipt,
            amount_taka: 100,
            access_after: "keep",
            ...line,
          });
        }),
      );
    const [own] = paid.allocations;
    expect(await refund(paid, { reversal_id: other.allocations[0] })).toBe(
      "refund_lines_reversal_id_receipt_id_fkey",
    );
    expect(await refund(paid, { reversal_id: own })).toBe("ok");
    expect(await ledger.money(paid)).toBe("U400 F0 H100 R0 X0");
    expect(await refund(paid, {})).toBe("ok");
    expect(await refund(normal, { reversal_id: normal.allocations[0] })).not.toBe("ok");
    expect(await refund(paid, { allocation_id: own, reversal_id: own })).toBe(
      "refund_lines_source_check",
    );
  });

  it("can be taken off and given back in one operation", async () => {
    const paid = await ledger.paid([500]);
    await ledger.correct(paid, "moved", paid.allocations, {
      then: () => ledger.addRefund(paid.receipt, [{ amount: 500 }]),
    });
    expect(await ledger.money(paid)).toBe("U0 F0 H500 R0 X0");
  });
});

describe("a receipt that was written wrong", () => {
  it("is replaced in one operation, and the student notices nothing", async () => {
    const paid = await ledger.paid([700]);
    const id = String(await ledger.heldId(paid));
    await ledger.correct(paid, "miswritten", paid.allocations, {
      then: async (correction) => {
        await ledger.add("voids", { receipt_id: paid.receipt, correction_id: correction });
        const right = await ledger.receive(700, {
          id,
          order_id: paid.order.id,
          replaces_receipt_id: paid.receipt,
        });
        await ledger.allocate(right, paid.order.items[0], 700);
      },
    });
    expect(await ledger.orderStatus(paid.order)).toBe("settled");
    expect(await removals(paid.order.items[0])).toBe(0);
    expect(await ledger.events("PaymentConfirmed", paid.order.id)).toBe(1);
    const refund = ledger.operation(bina, [], [paid.receipt], () =>
      ledger.add("refunds", { receipt_id: paid.receipt }),
    );
    expect(await outcomeOf(refund)).toBe("receipt_blocked");
  });
});

describe("an investigation", () => {
  it("stops the money while it runs", async () => {
    const paid = await ledger.paid([500]);
    const open = await ledger.investigate(paid);
    const refund = ledger.requestRefund(paid, [{ amount: 1, allocation: paid.allocations[0] }]);
    expect(await outcomeOf(refund)).toBe("receipt_blocked");
    expect(await outcomeOf(ledger.investigate(paid))).toBe("investigation_open");
    const stillOnCourse = ledger.conclude(paid, open, "neverCame");
    expect(await outcomeOf(stillOnCourse)).toBe("receipt_never_came");
  });

  it("'never came' frees the Transaction ID for its real buyer", async () => {
    const paid = await ledger.paid([500]);
    const id = String(await ledger.heldId(paid));
    await ledger.neverCame(paid);
    expect(await outcomeOf(ledger.loose(500, { id }))).toBe("ok");
  });

  it("'another amount' sets the most that can still go back", async () => {
    const paid = await ledger.paid([500], { total: 1500 });
    await ledger.lookInto(paid, "amountWrong", { proven: 800 });
    const order = await ledger.order([500]);
    const newCourse = ledger.operation(bina, [order.id], [paid.receipt], () =>
      ledger.allocate(paid.receipt, order.items[0], 500),
    );
    expect(await outcomeOf(newCourse)).toBe("receipt_blocked");
    const refund = (amount: number) => outcomeOf(ledger.requestRefund(paid, [{ amount }]));
    expect(await refund(900)).toBe("proven_limit");
    expect(await refund(800)).toBe("ok");
  });

  it("'wrong ID' takes a new ID with the same amount", async () => {
    const paid = await ledger.paid([5]);
    await ledger.lookInto(paid, "idWrong");
    const id = newId();
    expect(await outcomeOf(ledger.correctId(paid, id, 6))).toBe("id_correction_amount");
    await ledger.correctId(paid, id, 5);
    expect(await ledger.heldId(paid)).toBe(id);
  });

  it("counts by its last result", async () => {
    const paid = await ledger.paid([5]);
    const proven = async () =>
      (
        await ledger.row("select proven_taka from commerce.receipt_state where receipt_id = $1", [
          paid.receipt,
        ])
      ).proven_taka;
    await ledger.lookInto(paid, "amountWrong", { proven: 3 });
    expect(await proven()).toBe(3);
    await ledger.lookInto(paid, "fine");
    expect(await proven()).toBeNull();
  });
});

describe("'never came', when it did come", () => {
  it("opens the same receipt again, with its ID and without what was given back", async () => {
    const paid = await ledger.paid([1500]);
    const refund = await ledger.refund(paid, [{ amount: 500, allocation: paid.allocations[0] }]);
    const transfer = await ledger.send(paid, refund, 500);
    await ledger.result(paid, transfer, "completed", { amount: 500 });
    const [id, before] = [String(await ledger.heldId(paid)), await receiptRow(paid)];

    await ledger.neverCame(paid);
    expect(await ledger.money(paid)).toBe("U1000 F0 H0 R500 X0");
    expect(await ledger.heldId(paid)).toBeUndefined();
    const ask = (amount: number) => outcomeOf(ledger.requestRefund(paid, [{ amount }]));
    expect(await ask(1)).toBe("receipt_blocked");

    await ledger.lookInto(paid, "fine");
    expect(await ledger.money(paid)).toBe("U1000 F0 H0 R500 X0");
    expect(await ledger.heldId(paid)).toBe(id);
    expect(await receiptRow(paid)).toEqual(before);
    const results = await ledger.rows(
      `select from commerce.investigation_results
       join commerce.investigations i on i.id = investigation_id where i.receipt_id = $1`,
      [paid.receipt],
    );
    expect(results).toHaveLength(2);
    expect(await outcomeOf(ledger.loose(1500, { id }))).toBe("incoming_id_once");
    expect(await ask(1001)).toBe("receipt_limit");
  });

  it("needs the right ID first when another receipt has this one by now", async () => {
    const paid = await ledger.paid([5]);
    const id = String(await ledger.heldId(paid));
    await ledger.neverCame(paid);
    await ledger.loose(5, { id });
    const investigation = await ledger.investigate(paid);
    const fine = () => outcomeOf(ledger.conclude(paid, investigation, "fine"));
    expect(await fine()).toBe("incoming_id_once");
    const right = newId();
    await ledger.correctId(paid, right, 5);
    expect(await ledger.heldId(paid)).toBeUndefined();
    expect(await fine()).toBe("ok");
    expect(await ledger.heldId(paid)).toBe(right);
  });
});

it("keeps totals that are the same when counted again", async () => {
  expect(await ledger.wrongTotals()).toEqual([]);
});
