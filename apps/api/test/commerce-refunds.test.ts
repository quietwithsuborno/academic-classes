import { randomUUID } from "node:crypto";
import { outcomeOf } from "@academic-classes/testing";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { anik, bina, chitra, createLedgerDatabase, Ledger, newId, type Paid } from "./ledger.js";

// Money that goes back to a student. H is held for it, R is given back, X is gone without a
// decision; see `Ledger.money`.

let ledger: Ledger;
beforeAll(async () => {
  ledger = await Ledger.open((await createLedgerDatabase()).appUrl);
});
afterAll(() => ledger?.close());

/** A refund from the first course. */
const from = (paid: Paid, amount: number, access: "keep" | "remove" = "keep") => [
  { amount, access, allocation: paid.allocations[0] },
];
/** A refund that was sent once, and did not go. */
async function failedRefund(price = 1500, amount = 500) {
  const paid = await ledger.paid([price]);
  const refund = await ledger.refund(paid, from(paid, amount));
  const transfer = await ledger.send(paid, refund, amount);
  await ledger.failed(paid, transfer, amount);
  return { paid, refund, transfer };
}
/** The same person asks for a refund and agrees to it. */
const alone = (paid: Paid, amount: number, reason: string | null = null) =>
  outcomeOf(ledger.refund(paid, from(paid, amount), { by: chitra, decidedBy: chitra, alone: reason }));

describe("a refund", () => {
  it("is never more than what is there", async () => {
    const paid = await ledger.paid([1000]);
    const request = (lines: Parameters<Ledger["requestRefund"]>[1]) =>
      outcomeOf(ledger.requestRefund(paid, lines));
    expect(await request(from(paid, 1001))).toBe("allocation_limit");
    expect(await request([{ amount: 1 }])).toBe("receipt_limit");
    expect(await request([])).toBe("refund_empty");
  });

  it("holds the money, sends all of it, one sending at a time", async () => {
    const paid = await ledger.paid([1000]);
    const refund = await ledger.refund(paid, from(paid, 300, "remove"));
    expect(await ledger.money(paid)).toBe("U0 F700 H300 R0 X0");
    expect(await outcomeOf(ledger.send(paid, refund, 200))).toBe("refund_step");
    const transfer = await ledger.send(paid, refund, 300);
    expect(await outcomeOf(ledger.send(paid, refund, 300))).toBe("one_running");
    await ledger.result(paid, transfer, "unknown", { by: null });
    expect(await outcomeOf(ledger.send(paid, refund, 300))).toBe("one_running");
    expect(await ledger.refundState(refund)).toBe("inTransfer O0 I0 H300 R0 X0");
    await ledger.result(paid, transfer, "completed", { amount: 300 });
    expect(await ledger.refundState(refund)).toBe("completed O300 I0 H0 R300 X0");
    expect(await ledger.events("RefundCompleted", refund)).toBe(1);
    expect(await ledger.events("ItemAccessRevocationRequested", paid.order.items[0]!)).toBe(1);
    expect(await ledger.orderStatus(paid.order)).toBe("settled");
  });

  it("that is declined leaves the money where it was", async () => {
    const paid = await ledger.paid([100]);
    const refund = await ledger.requestRefund(paid, from(paid, 100));
    await ledger.decide(paid, refund, { by: anik, verdict: "declined" });
    expect(await ledger.refundState(refund)).toBe("declined O0 I0 H0 R0 X0");
    expect(await ledger.money(paid)).toBe("U0 F100 H0 R0 X0");
  });

  it("of two courses, sent short, fills the first line first", async () => {
    const paid = await ledger.paid([600, 400]);
    const [first, second] = paid.allocations;
    const refund = await ledger.refund(paid, [
      { amount: 300, allocation: first },
      { amount: 200, allocation: second },
    ]);
    const transfer = await ledger.send(paid, refund, 500);
    await ledger.result(paid, transfer, "completed", { amount: 350 });
    expect(await ledger.refundState(refund)).toBe("approved O350 I0 H150 R350 X0");
    const lines = await ledger.rows(
      "select h, r from commerce.refund_line_state where refund_id = $1 order by line_no",
      [refund],
    );
    expect(lines).toEqual([
      { h: 0, r: 300 },
      { h: 150, r: 50 },
    ]);
    await ledger.withdraw(paid, refund, 150);
    expect(await ledger.refundState(refund)).toBe("completed O350 I0 H0 R350 X0");
    expect(await ledger.money(paid)).toBe("U0 F650 H0 R350 X0");
    await ledger.disproved(paid, transfer, 350);
    expect(await ledger.refundState(refund)).toBe("approved O0 I0 H350 R0 X0");
  });
});

describe("a sending that failed", () => {
  it("is written down only when a second person agrees", async () => {
    const paid = await ledger.paid([1000]);
    const refund = await ledger.refund(paid, from(paid, 300));
    const transfer = await ledger.send(paid, refund, 300);
    expect(await outcomeOf(ledger.result(paid, transfer, "failed"))).toBe("approval_missing");
    const bySender = await ledger.agreed("transfer.failed", transfer, 300, null, { by: bina });
    const result = ledger.result(paid, transfer, "failed", { proposal: bySender });
    expect(await outcomeOf(result)).toBe("approval_missing");
    await ledger.failed(paid, transfer, 300);
    expect(await ledger.refundState(refund)).toBe("approved O0 I0 H300 R0 X0");
  });

  it("and went after all, while the next one runs, is money sent twice", async () => {
    const paid = await ledger.paid([1000]);
    const refund = await ledger.refund(paid, from(paid, 300, "remove"));
    const first = await ledger.send(paid, refund, 300);
    await ledger.failed(paid, first, 300);
    const second = await ledger.send(paid, refund, 300);
    const lateId = newId("LATE");
    await ledger.foundSent(paid, first, 300, lateId);
    expect(await ledger.refundState(refund)).toBe("inTransfer O300 I0 H0 R300 X0");
    await ledger.result(paid, second, "completed", { amount: 300 });
    expect(await ledger.refundState(refund)).toBe("completed O600 I0 H0 R300 X300");

    // What comes back is first the money that should not have gone.
    const usedId = newId();
    await ledger.loose(5, { id: usedId });
    const backId = newId("BACK");
    await ledger.cameBack(paid, second, 300, backId);
    expect(await ledger.refundState(refund)).toBe("completed O600 I300 H0 R300 X0");
    expect(await outcomeOf(ledger.loose(300, { id: backId }))).toBe("incoming_id_once");
    expect(await outcomeOf(ledger.loose(300, { id: lateId }))).toBe("own_transfer_id");
    expect(await outcomeOf(ledger.cameBack(paid, first, 300, usedId))).toBe("incoming_id_once");

    const returnId = newId("BACK");
    const wrong = await ledger.cameBack(paid, first, 300, returnId);
    expect(await ledger.refundState(refund)).toBe("approved O600 I600 H300 R0 X0");
    expect(await outcomeOf(ledger.cameBack(paid, first, 1))).toBe("return_limit");
    expect(await outcomeOf(ledger.disproved(paid, first, 300))).toBe("transfer_step");

    // That last one had not come back.
    const proposal = await ledger.agreed("return.cancel", wrong, 300, returnId);
    await ledger.on(paid, bina, () =>
      ledger.add("return_cancels", { return_id: wrong, evidence_ref: "proof", proposal_id: proposal }),
    );
    expect(await ledger.refundState(refund)).toBe("completed O600 I300 H0 R300 X0");
    expect(await ledger.events("ItemAccessRevocationRequested", paid.order.items[0]!)).toBe(1);
    expect(await outcomeOf(voided(paid))).toBe("receipt_void");
  });

  it("is withdrawn whole, and a late success is then extra", async () => {
    const { paid, refund, transfer } = await failedRefund(1000, 400);
    expect(await outcomeOf(ledger.withdraw(paid, refund, 100))).toBe("refund_step");
    await ledger.withdraw(paid, refund, 400);
    expect(await ledger.refundState(refund)).toBe("cancelled O0 I0 H0 R0 X0");
    expect(await ledger.money(paid)).toBe("U0 F1000 H0 R0 X0");
    expect(await outcomeOf(voided(paid))).toBe("receipt_void");
    await ledger.foundSent(paid, transfer, 400);
    expect(await ledger.refundState(refund)).toBe("cancelled O400 I0 H0 R0 X400");
    expect(await ledger.money(paid)).toBe("U0 F1000 H0 R0 X400");
  });

  const voided = (paid: Paid) =>
    ledger.correct(paid, "neverCame", paid.allocations, {
      then: (correction) =>
        ledger.add("voids", { receipt_id: paid.receipt, correction_id: correction }),
    });
});

describe("one person alone", () => {
  it("may not refund a receipt that person took", async () => {
    const paid = await ledger.paid([100]);
    const own = ledger.refund(paid, from(paid, 100), { by: anik, decidedBy: anik });
    expect(await outcomeOf(own)).toBe("second_person");
  });

  it("may not refund again after a failed sending was withdrawn", async () => {
    const { paid, refund } = await failedRefund();
    await ledger.withdraw(paid, refund, 500);
    expect(await alone(paid, 500)).toBe("second_person");
  });

  it("may not either when that sending went after all", async () => {
    const { paid, refund, transfer } = await failedRefund();
    await ledger.withdraw(paid, refund, 500);
    await ledger.foundSent(paid, transfer, 500);
    expect(await alone(paid, 500)).toBe("second_person");
    const together = ledger.refund(paid, from(paid, 500), { by: chitra, decidedBy: bina });
    expect(await outcomeOf(together)).toBe("ok");
    // The request nobody agreed to still holds its 500.
    expect(await ledger.money(paid)).toBe("U0 F500 H1000 R0 X500");
  });

  it("may with a written reason", async () => {
    const { paid, refund, transfer } = await failedRefund();
    await ledger.withdraw(paid, refund, 500);
    await ledger.foundSent(paid, transfer, 500);
    expect(await alone(paid, 500, "nobody else here")).toBe("ok");
  });

  it("may not when it was found, and then disproved", async () => {
    const { paid, refund, transfer } = await failedRefund();
    await ledger.withdraw(paid, refund, 500);
    await ledger.foundSent(paid, transfer, 500);
    await ledger.disproved(paid, transfer, 500);
    expect(await alone(paid, 500)).toBe("second_person");
  });

  it("may not when the second sending was short, and the rest withdrawn", async () => {
    const { paid, refund } = await failedRefund();
    const again = await ledger.send(paid, refund, 500);
    await ledger.result(paid, again, "completed", { amount: 300 });
    await ledger.withdraw(paid, refund, 200);
    expect(await alone(paid, 500)).toBe("second_person");
  });

  it("may while nothing was withdrawn after the failed sending", async () => {
    expect(await alone((await failedRefund()).paid, 100)).toBe("ok");

    const paid = await ledger.paid([1500]);
    const refund = await ledger.refund(paid, from(paid, 500));
    const transfer = await ledger.send(paid, refund, 500);
    await ledger.result(paid, transfer, "completed", { amount: 300 });
    await ledger.withdraw(paid, refund, 200);
    await ledger.cameBack(paid, transfer, 300);
    await ledger.failed(paid, await ledger.send(paid, refund, 300), 300);
    expect(await alone(paid, 500)).toBe("ok");
    await ledger.withdraw(paid, refund, 300);
    expect(await alone(paid, 500)).toBe("second_person");
  });

  it("may when no sending of this receipt ever failed", async () => {
    const paid = await ledger.paid([1500]);
    const refund = await ledger.refund(paid, from(paid, 500));
    const transfer = await ledger.send(paid, refund, 500);
    await ledger.result(paid, transfer, "completed", { amount: 500 });
    await ledger.disproved(paid, transfer, 500);
    await ledger.withdraw(paid, refund, 500);
    expect(await alone(paid, 500)).toBe("ok");

    const unsent = await ledger.paid([1500]);
    await ledger.withdraw(unsent, await ledger.refund(unsent, from(unsent, 500)), 500);
    expect(await alone(unsent, 500)).toBe("ok");
  });

  it("cannot be the second person for an own request, but for a written reason", async () => {
    const agree = (options: object) =>
      outcomeOf(ledger.agreed("transfer.failed", randomUUID(), 1, null, options));
    expect(await agree({ by: anik })).toBe("second_person");
    expect(await agree({ alone: true })).toBe("ok");
  });
});

describe("money that someone sent outside the app", () => {
  /** A refund that is decided for a sending that has already gone. */
  const settle = async (paid: Paid, transfer: string, amount: number, verdict = "approved") => {
    const refund = await ledger.requestRefund(paid, from(paid, amount), {
      settles_transfer_id: transfer,
    });
    const asked = await ledger.money(paid);
    await ledger.decide(paid, refund, { by: chitra, verdict });
    return { refund, asked };
  };

  it("is written with its proof, and agreed by someone who did not send it", async () => {
    const paid = await ledger.paid([1500]);
    const send = (options: object) => outcomeOf(ledger.sentOutside(paid, 500, options));
    expect(await send({ proof: false })).toBe("external_without_result");
    expect(await send({ approved: false })).toBe("approval_missing");
    expect(await send({ sender: bina })).toBe("approval_missing");
  });

  it("is only gone until a refund is decided for it", async () => {
    const paid = await ledger.paid([1500]);
    const transfer = await ledger.sentOutside(paid, 500);
    expect(await ledger.money(paid)).toBe("U0 F1500 H0 R0 X500");
    const refunds = "select id from commerce.refunds where receipt_id = $1";
    expect(await ledger.rows(refunds, [paid.receipt])).toEqual([]);
    const { asked } = await settle(paid, transfer, 500, "declined");
    expect(asked).toBe("U0 F1000 H500 R0 X500");
    expect(await ledger.money(paid)).toBe("U0 F1500 H0 R0 X500");
    const { refund } = await settle(paid, transfer, 500);
    expect(await ledger.money(paid)).toBe("U0 F1000 H0 R500 X0");
    expect(await ledger.refundState(refund)).toBe("completed O500 I0 H0 R500 X0");
    expect(await outcomeOf(ledger.send(paid, refund, 500))).toBe("refund_step");
    expect(await outcomeOf(settle(paid, transfer, 1))).toBe("refund_settles");
  });

  it("may be more or less than what is decided", async () => {
    const more = await ledger.paid([1500]);
    const { refund } = await settle(more, await ledger.sentOutside(more, 500), 300);
    expect(await ledger.refundState(refund)).toBe("completed O500 I0 H0 R300 X200");

    const less = await ledger.paid([1500]);
    const { refund: rest } = await settle(less, await ledger.sentOutside(less, 200), 300);
    expect(await ledger.refundState(rest)).toBe("approved O200 I0 H100 R200 X0");
    expect(await outcomeOf(ledger.send(less, rest, 300))).toBe("refund_step");
    const byApp = await ledger.send(less, rest, 100);
    expect(await outcomeOf(settle(less, byApp, 1))).toBe("refund_settles");
  });

  it("can be for a refund that was already approved", async () => {
    const paid = await ledger.paid([1500]);
    const refund = await ledger.refund(paid, from(paid, 300));
    await ledger.sentOutside(paid, 120, { refund });
    expect(await ledger.refundState(refund)).toBe("approved O120 I0 H180 R120 X0");
  });

  it("belongs to one receipt", async () => {
    const [paid, other] = [await ledger.paid([1500]), await ledger.paid([1500])];
    const transfer = await ledger.sentOutside(other, 100);
    expect(await outcomeOf(settle(paid, transfer, 1))).toMatch(/fk/);
    const refund = await ledger.refund(other, from(other, 50));
    expect(await outcomeOf(ledger.sentOutside(paid, 50, { refund }))).toMatch(/fk/);
  });

  it("can come back in part, and is then not disproved alone", async () => {
    const paid = await ledger.paid([1500]);
    const transfer = await ledger.sentOutside(paid, 100);
    await ledger.cameBack(paid, transfer, 40);
    expect(await ledger.money(paid)).toBe("U0 F1500 H0 R0 X60");
    expect(await outcomeOf(ledger.result(paid, transfer, "disproved"))).toMatch(
      /^(approval_missing|transfer_step)$/,
    );
  });

  it("is never what the app does: it sends only for a refund", async () => {
    const paid = await ledger.paid([1500]);
    expect(await outcomeOf(ledger.send(paid, null, 5))).toBe("transfers_refund_check");
  });
});

describe("the Worker", () => {
  it("decides nothing about a refund, and sends no money", async () => {
    const paid = await ledger.paid([900]);
    const refund = await ledger.requestRefund(paid, from(paid, 500));
    const decide = (verdict: string) => outcomeOf(ledger.decide(paid, refund, { by: null, verdict }));
    expect(await decide("approved")).toBe("person_needed");
    expect(await decide("declined")).toBe("person_needed");
    await ledger.decide(paid, refund, { by: chitra });
    expect(await outcomeOf(ledger.send(paid, refund, 500, null))).toBe("person_needed");
    const outside = ledger.on(paid, null, () =>
      ledger.add("transfers", {
        receipt_id: paid.receipt,
        origin: "external",
        provider: "bkash",
        channel_version_id: ledger.channel,
        amount_taka: 100,
        sent_by: "Rahim",
      }),
    );
    expect(await outcomeOf(outside)).toBe("person_needed");
  });

  it("can only say that it does not know how a sending ended", async () => {
    const paid = await ledger.paid([900]);
    const refund = await ledger.refund(paid, from(paid, 500));
    const transfer = await ledger.send(paid, refund, 500);
    const write = (kind: string, more = {}) =>
      outcomeOf(ledger.result(paid, transfer, kind, { by: null, ...more }));
    const proposal = await ledger.agreed("transfer.failed", transfer, 500);
    expect(await write("failed", { proposal })).toBe("person_needed");
    expect(await write("unknown")).toBe("ok");
    expect(await write("unknown")).toBe("transfer_step");
    expect(await write("completed", { amount: 500 })).toBe("person_needed");
    expect(await outcomeOf(ledger.send(paid, refund, 500, null))).not.toBe("ok");
    await ledger.result(paid, transfer, "completed", { amount: 500 });
    expect(await write("unknown")).toBe("transfer_step");
    expect(await ledger.money(paid)).toBe("U0 F400 H0 R500 X0");
  });

  it("may write a receipt, for the bKash API of later; a person may write 'unknown'", async () => {
    const receive = ledger.operation(null, [], [], () => ledger.receive(100));
    expect(await outcomeOf(receive)).toBe("ok");
    const paid = await ledger.paid([900]);
    const transfer = await ledger.send(paid, await ledger.refund(paid, from(paid, 100)), 100);
    expect(await outcomeOf(ledger.result(paid, transfer, "unknown"))).toBe("ok");
  });
});

describe("one of the staff who bought a course", () => {
  it("cannot work on the own order, also not through its receipt", async () => {
    const order = await ledger.order([500], { by: bina });
    const paid = await ledger.settle(order, [500], { total: 700 });
    const refund = (by: string) => outcomeOf(ledger.requestRefund(paid, [{ amount: 100 }], { by }));
    expect(await refund(bina)).toBe("own_order");
    expect(await refund(chitra)).toBe("ok");

    const unplaced = await ledger.order([500], { by: bina });
    const receipt = await ledger.operation(anik, [unplaced.id], [], () =>
      ledger.receive(500, { order_id: unplaced.id }),
    );
    const touch = ledger.operation(bina, [], [receipt], async () => {});
    expect(await outcomeOf(touch)).toBe("own_order");
  });

  it("cannot be the second person for the own refund", async () => {
    const paid = await ledger.settle(await ledger.order([500], { by: bina }), [500]);
    const refund = await ledger.refund(paid, from(paid, 500), { by: chitra, decidedBy: anik });
    const transfer = await ledger.send(paid, refund, 500, chitra);
    const proposal = await ledger.agreed("transfer.failed", transfer, 500, null, { by: bina });
    const failed = ledger.result(paid, transfer, "failed", { by: anik, proposal });
    expect(await outcomeOf(failed)).toBe("own_order");
    expect(await outcomeOf(ledger.send(paid, refund, 500, chitra))).toBe("one_running");
  });
});

it("keeps totals that are the same when counted again", async () => {
  expect(await ledger.wrongTotals()).toEqual([]);
});
