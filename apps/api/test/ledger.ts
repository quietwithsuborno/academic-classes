import { randomUUID } from "node:crypto";
import { connectTo, createTestDatabase, type TestConnection } from "@academic-classes/testing";
import { baseMigrations, runMigrations } from "@academic-classes/db";
import { catalogMigrations } from "../src/modules/catalog/setup.js";
import { commerceMigrations } from "../src/modules/commerce/setup.js";
import { enrollmentMigrations } from "../src/modules/enrollment/setup.js";
import { identityMigrations } from "../src/modules/identity/setup.js";
import { notificationMigrations } from "../src/modules/notification/setup.js";

// Works with the money tables the way the API will: as its database role, one transaction for one
// operation, and the events written next to the rows. The database's own rules are what is tested.

type Row = Record<string, unknown>;
type Values = Record<string, unknown>;

/** Three people of the staff, and a student. */
export const anik = randomUUID();
export const bina = randomUUID();
export const chitra = randomUUID();
export const student = randomUUID();

export type Order = { id: string; items: string[] };
/** An order with the receipt that paid it. `allocations` has the same order as its items. */
export type Paid = { order: Order; receipt: string; allocations: string[] };
/** `allocation`: refund from that course. Empty: from money that is on no course. */
export type Line = { amount: number; allocation?: string; access?: "keep" | "remove" };

type OrderOptions = {
  by?: string;
  /** How long proof is taken, as an interval. */
  proof?: string;
  replaces?: Order;
};
type SettleOptions = { by?: string; total?: number; attempt?: string };
type Decision = { by?: string | null; verdict?: string; alone?: string | null };
/** With an amount the money did go, under this Transaction ID. */
type Result = { amount?: number | null; id?: string | null; proposal?: string | null };
type OutsideOptions = {
  refund?: string | null;
  /** When one of the staff sent it. */
  sender?: string | null;
  proof?: boolean;
  approved?: boolean;
};
type CorrectOptions = { by?: string; then?: (correction: string) => Promise<unknown> };
/** `first` is done in the same operation, before the result is written. */
type Conclusion = { proven?: number | null; first?: () => Promise<unknown> };

// The other tables say which operation wrote the row.
const withoutOperation = new Set(["channel_status", "order_items", "reversals", "voids"]);

let used = 0;
/** A Transaction ID nobody has used yet. */
export const newId = (start = "TX") => `${start}${++used}`;

/** An empty database with every table a payment needs. */
export async function createLedgerDatabase() {
  const urls = await createTestDatabase();
  await runMigrations(urls.ownerUrl, [
    baseMigrations,
    identityMigrations,
    catalogMigrations,
    commerceMigrations,
    enrollmentMigrations,
    notificationMigrations,
  ]);
  return urls;
}

export class Ledger {
  private operationId = "";
  private orders: string[] = [];
  private receipts: string[] = [];
  /** Runs once, just before the next commit: another connection can come in between. */
  pause: (() => Promise<void>) | undefined;

  private constructor(
    readonly connection: TestConnection,
    /** The number of ours that students pay to. */
    public channel: string,
  ) {}

  /** Without a channel it opens its own. */
  static async open(url: string, channel = "") {
    const ledger = new Ledger(await connectTo(url), channel);
    if (!channel)
      await ledger.operation(anik, [], [], async () => {
        const number = { provider: "bkash", number: "017", kind: "sendMoney" };
        ledger.channel = await ledger.add("channel_versions", number);
        const status = { channel_version_id: ledger.channel, status: "active" };
        await ledger.add("channel_status", status);
      });
    return ledger;
  }

  close = () => this.connection.end();

  async rows<T extends Row = Row>(statement: string, values: unknown[] = []): Promise<T[]> {
    return (await this.connection.query<T>(statement, values)).rows;
  }
  async row<T extends Row = Row>(statement: string, values: unknown[] = []): Promise<T> {
    const [row] = await this.rows<T>(statement, values);
    if (!row) throw new Error(`No row for: ${statement}`);
    return row;
  }

  /** Adds a row in the name of the running operation, and gives its id. */
  async add(table: string, values: Values): Promise<string> {
    const all: Values = withoutOperation.has(table)
      ? values
      : { operation_id: this.operationId, ...values };
    const names = Object.keys(all);
    const places = names.map((_, at) => `$${at + 1}`);
    const { id } = await this.row(
      `insert into commerce.${table} (${names.join()}) values (${places.join()}) returning *`,
      Object.values(all),
    );
    if (table === "orders") this.orders.push(String(id));
    if (table === "receipts") this.receipts.push(String(id));
    return String(id);
  }

  // ----- One operation -----

  /**
   * `actor` null is the Worker. With `lock: false` or `finish: false` the operation forgets that
   * step, as wrong code would.
   */
  async operation<T>(
    actor: string | null,
    orders: string[],
    receipts: string[],
    work: (operationId: string) => Promise<T>,
    options: { lock?: boolean; finish?: boolean; begin?: string } = {},
  ): Promise<T> {
    await this.begin(actor, orders, receipts, options);
    try {
      const result = await work(this.operationId);
      if (options.finish !== false) await this.finish();
      const { pause } = this;
      this.pause = undefined;
      await pause?.();
      await this.connection.query("commit");
      return result;
    } catch (error) {
      await this.connection.query("rollback");
      throw error;
    }
  }

  private async begin(
    actor: string | null,
    orders: string[],
    receipts: string[],
    { lock = true, begin = "begin" }: { lock?: boolean; begin?: string },
  ) {
    this.operationId = randomUUID();
    this.orders = [...orders];
    this.receipts = [...receipts];
    await this.connection.query(begin);
    try {
      await this.rows(
        `insert into commerce.operations (id, kind, actor_id, fingerprint)
         values ($1, 'test', $2, 'f')`,
        [this.operationId, actor],
      );
      const rows = [this.operationId, orders, receipts];
      if (lock) await this.rows("select commerce.lock_rows($1, $2, $3)", rows);
    } catch (error) {
      await this.connection.query("rollback");
      throw error;
    }
  }

  /** The new status of every order, and the events that go with the change. */
  private async finish() {
    const changes = await this.rows<{ changed_order: string; new_status: string }>(
      "select * from commerce.derive_status($1)",
      [this.orders],
    );
    for (const { changed_order: order, new_status: status } of changes) {
      const items = await this.rows<{ id: string; unpaid: boolean; terms: Values }>(
        `select i.id, s.allocated_taka < s.price_taka as unpaid,
           json_build_object('orderItemId', i.id, 'courseId', i.course_id,
             'endsOn', i.ends_on, 'afterEnd', i.after_end) as terms
         from commerce.order_items i join commerce.item_state s on s.order_item_id = i.id
         where i.order_id = $1 order by i.id`,
        [order],
      );
      if (status === "settled")
        await this.tell("PaymentConfirmed", order, { items: items.map(({ terms }) => terms) });
      else
        for (const { id, unpaid } of items)
          if (unpaid) await this.tellOnce("ItemAccessRevocationRequested", id);
    }
    const refunds = await this.rows<{ refund_id: string }>(
      `select refund_id from commerce.refund_state
       where receipt_id = any ($1) and status = 'completed'`,
      [this.receipts],
    );
    for (const { refund_id: refund } of refunds) {
      await this.tellOnce("RefundCompleted", refund);
      const removed = await this.rows<{ item: string }>(
        `select a.order_item_id as item from commerce.refund_lines l
         join commerce.allocations a on a.id = l.allocation_id
         where l.refund_id = $1 and l.access_after = 'remove'`,
        [refund],
      );
      for (const { item } of removed) await this.tellOnce("ItemAccessRevocationRequested", item);
    }
  }

  private tell(type: string, subject: string, payload: Values = {}) {
    return this.rows(
      "insert into commerce.outbox (type, subject_id, payload) values ($1, $2, $3)",
      [type, subject, payload],
    );
  }
  private async tellOnce(type: string, subject: string) {
    if ((await this.events(type, subject)) === 0) await this.tell(type, subject);
  }

  // ----- What is written now -----

  async events(type: string, subject: string): Promise<number> {
    const { count } = await this.row<{ count: number }>(
      "select count(*)::int as count from commerce.outbox where type = $1 and subject_id = $2",
      [type, subject],
    );
    return count;
  }

  async orderStatus(order: Order): Promise<unknown> {
    const state = "select status from commerce.order_state where order_id = $1";
    return (await this.row(state, [order.id])).status;
  }

  /**
   * Where the money of a receipt is: U on nothing, F on courses, H held for a refund, R given
   * back, X gone without a decision.
   */
  async money({ receipt }: Pick<Paid, "receipt">): Promise<string> {
    const state = "select * from commerce.receipt_state where receipt_id = $1";
    const { u, f, h, r, x } = await this.row(state, [receipt]);
    return `U${u} F${f} H${h} R${r} X${x}`;
  }

  /** Its status, what went out (O) and came back in (I), and H, R and X as above. */
  async refundState(refund: string): Promise<string> {
    const state = "select * from commerce.refund_state where refund_id = $1";
    const { status, o, i, h, r, x } = await this.row(state, [refund]);
    return `${status} O${o} I${i} H${h} R${r} X${x}`;
  }

  /** The Transaction ID this receipt holds, so no other receipt can have it. */
  async heldId({ receipt }: Pick<Paid, "receipt">): Promise<unknown> {
    const held = "select txn_key from commerce.incoming_ids where receipt_id = $1";
    const [row] = await this.rows(held, [receipt]);
    return row?.txn_key;
  }

  // ----- Buying -----

  order(prices: number[], options: OrderOptions = {}): Promise<Order> {
    const { by = student, replaces } = options;
    const locked = replaces ? [replaces.id] : [];
    return this.operation(by, locked, [], () => this.addOrder(prices, options));
  }

  /** Inside a running operation. */
  async addOrder(
    prices: number[],
    { by = student, proof = "7 days", replaces }: OrderOptions = {},
  ): Promise<Order> {
    const ends = await this.row(
      `select now() + $1::interval - interval '1 day' as price, now() + $1::interval as proof,
         now() + interval '90 days' as late`,
      [proof],
    );
    const id = await this.add("orders", {
      student_id: by,
      price_ends_at: ends.price,
      proof_ends_at: ends.proof,
      late_claim_ends_at: ends.late,
      resubmit_days: 3,
      replaces_order_id: replaces?.id ?? null,
    });
    const items: string[] = [];
    for (const price_taka of prices)
      items.push(
        await this.add("order_items", {
          order_id: id,
          course_id: randomUUID(),
          price_taka,
          ends_on: "2027-06-30",
          after_end: "always",
        }),
      );
    return { id, items };
  }

  /** The student says the money was sent. */
  claim(order: Order, more: Values = {}): Promise<string> {
    return this.operation(student, [order.id], [], () =>
      this.add("payment_attempts", { order_id: order.id, claimed_txn: "x", ...more }),
    );
  }
  reject(order: Order, attempt: string, code = "notFound") {
    return this.operation(anik, [order.id], [], () =>
      this.add("attempt_decisions", {
        attempt_id: attempt,
        verdict: "rejected",
        reject_code: code,
      }),
    );
  }

  /** Inside a running operation. */
  receive(
    amount: number,
    { id = newId(), ...more }: Values & { id?: string } = {},
  ): Promise<string> {
    return this.add("receipts", {
      provider: "bkash",
      channel_version_id: this.channel,
      amount_taka: amount,
      txn_raw: id,
      txn_key: id,
      key_version: 1,
      provider_time: new Date(),
      seen_in: "providerApp",
      ...more,
    });
  }
  /** Money that belongs to no order yet. */
  loose(amount: number, more: Values & { id?: string } = {}): Promise<string> {
    return this.operation(anik, [], [], () => this.receive(amount, more));
  }

  /** Puts money of a receipt on a course. Inside a running operation. */
  allocate(receipt: string, item: string | undefined, amount: number) {
    return this.add("allocations", {
      receipt_id: receipt,
      order_item_id: item,
      amount_taka: amount,
    });
  }

  /** Someone of the staff finds the money of this order, and takes it. */
  settle(
    order: Order,
    prices: number[],
    { by = anik, total = sum(prices), attempt }: SettleOptions = {},
  ): Promise<Paid> {
    return this.operation(by, [order.id], [], async () => {
      const attempt_id = attempt ?? null;
      if (attempt) await this.add("attempt_decisions", { attempt_id, verdict: "confirmed" });
      const receipt = await this.receive(total, { order_id: order.id, attempt_id });
      const allocations: string[] = [];
      for (const [at, price] of prices.entries())
        allocations.push(await this.allocate(receipt, order.items[at], price));
      return { order, receipt, allocations };
    });
  }
  /** An order that is paid. */
  async paid(prices: number[], options: { total?: number; by?: string } = {}): Promise<Paid> {
    return this.settle(await this.order(prices), prices, options);
  }

  // ----- A second person -----

  /** One person asks, and another agrees. `by` the same person: alone, with a reason. */
  async agreed(
    action: string,
    target: string,
    amount: number | null,
    id: string | null = null,
    { by = chitra, alone = false } = {},
  ): Promise<string> {
    const proposal = await this.operation(anik, [], [], () =>
      this.add("proposals", {
        action,
        target_id: target,
        amount_taka: amount,
        txn_key: id,
        evidence_ref: "proof",
      }),
    );
    await this.operation(alone ? anik : by, [], [], () =>
      this.add("proposal_decisions", {
        proposal_id: proposal,
        verdict: "approved",
        alone_reason: alone ? "nobody else here" : null,
      }),
    );
    return proposal;
  }

  // ----- Money back -----

  /** Everything below works on one payment: it locks the order and the receipt. */
  on<T>(paid: Paid, by: string | null, work: (operationId: string) => Promise<T>): Promise<T> {
    return this.operation(by, [paid.order.id], [paid.receipt], work);
  }

  /** Inside a running operation. */
  async addRefund(receipt: string, lines: Line[], more: Values = {}): Promise<string> {
    const refund = await this.add("refunds", { receipt_id: receipt, ...more });
    for (const [at, { amount, allocation = null, access = "keep" }] of lines.entries())
      await this.add("refund_lines", {
        refund_id: refund,
        line_no: at + 1,
        receipt_id: receipt,
        allocation_id: allocation,
        amount_taka: amount,
        access_after: access,
      });
    return refund;
  }
  requestRefund(
    paid: Paid,
    lines: Line[],
    { by = bina, ...more }: Values & { by?: string } = {},
  ): Promise<string> {
    return this.on(paid, by, () => this.addRefund(paid.receipt, lines, more));
  }
  decide(
    paid: Paid,
    refund: string,
    { by = bina, verdict = "approved", alone = null }: Decision = {},
  ) {
    return this.on(paid, by, () =>
      this.add("refund_decisions", { refund_id: refund, verdict, alone_reason: alone }),
    );
  }
  /** Asked and agreed. */
  async refund(
    paid: Paid,
    lines: Line[],
    { by = bina, decidedBy = bina, alone }: Decision & { by?: string; decidedBy?: string } = {},
  ): Promise<string> {
    const refund = await this.requestRefund(paid, lines, { by });
    await this.decide(paid, refund, { by: decidedBy, alone });
    return refund;
  }
  withdraw(paid: Paid, refund: string, amount: number, by = bina) {
    return this.on(paid, by, () =>
      this.add("refund_withdrawals", { refund_id: refund, amount_taka: amount }),
    );
  }

  send(
    paid: Paid,
    refund: string | null,
    amount: number,
    by: string | null = bina,
  ): Promise<string> {
    return this.on(paid, by, () =>
      this.add("transfers", {
        receipt_id: paid.receipt,
        refund_id: refund,
        origin: "app",
        provider: "bkash",
        channel_version_id: this.channel,
        amount_taka: amount,
      }),
    );
  }
  /** Inside a running operation. */
  addResult(transfer: string, kind: string, { amount = null, proposal = null, ...rest }: Result) {
    const { id = amount === null ? null : newId("OUT") } = rest;
    const seen = kind === "unknown" ? null : "proof";
    return this.add("transfer_results", {
      transfer_id: transfer,
      kind,
      amount_taka: amount,
      txn_raw: id,
      txn_key: id,
      key_version: id && 1,
      provider_time: id && new Date(),
      evidence_kind: seen && "fullStatement",
      evidence_ref: seen,
      proposal_id: proposal,
    });
  }
  result(
    paid: Paid,
    transfer: string,
    kind: string,
    { by = bina, ...result }: Result & { by?: string | null } = {},
  ) {
    return this.on(paid, by, () => this.addResult(transfer, kind, result));
  }
  /** "It never went", with the second person that takes. */
  async failed(paid: Paid, transfer: string, amount: number) {
    const proposal = await this.agreed("transfer.failed", transfer, amount);
    await this.result(paid, transfer, "failed", { proposal });
  }
  /** "It went after all", after it was written as failed. */
  async foundSent(paid: Paid, transfer: string, amount: number, id = newId("LATE")) {
    const proposal = await this.agreed("transfer.foundSent", transfer, amount, id);
    await this.result(paid, transfer, "foundSent", { amount, id, proposal });
  }
  async disproved(paid: Paid, transfer: string, amount: number) {
    const proposal = await this.agreed("transfer.disproved", transfer, amount);
    await this.result(paid, transfer, "disproved", { proposal });
  }
  /** Money we sent has come back to us. */
  async cameBack(
    paid: Paid,
    transfer: string,
    amount: number,
    id = newId("BACK"),
  ): Promise<string> {
    const proposal = await this.agreed("return.record", transfer, amount, id);
    return this.on(paid, bina, () => this.addReturn(transfer, amount, id, proposal));
  }
  /** Inside a running operation. */
  addReturn(transfer: string, amount: number, id: string, proposal: string) {
    return this.add("transfer_returns", {
      transfer_id: transfer,
      provider: "bkash",
      channel_version_id: this.channel,
      amount_taka: amount,
      txn_raw: id,
      txn_key: id,
      key_version: 1,
      provider_time: new Date(),
      evidence_ref: "proof",
      proposal_id: proposal,
    });
  }

  /** Money that someone sent outside the app. */
  async sentOutside(
    paid: Paid,
    amount: number,
    { refund = null, sender = null, proof = true, approved = true }: OutsideOptions = {},
  ): Promise<string> {
    const id = newId("EX");
    const proposal = await this.agreed("transfer.external", paid.receipt, amount, id, { by: bina });
    return this.on(paid, bina, async () => {
      const transfer = await this.add("transfers", {
        receipt_id: paid.receipt,
        refund_id: refund,
        origin: "external",
        provider: "bkash",
        channel_version_id: this.channel,
        amount_taka: amount,
        sent_by: "Rahim",
        sent_by_user_id: sender,
      });
      const result = { amount, id, proposal: approved ? proposal : null };
      if (proof) await this.addResult(transfer, "completed", result);
      return transfer;
    });
  }

  // ----- When we were wrong -----

  /** Inside a running operation: takes these allocations off their courses. */
  async addCorrection(receipt: string, kind: string, allocations: string[]): Promise<string> {
    const wrong = { receipt_id: receipt, kind, evidence_ref: "proof" };
    const correction = await this.add("corrections", wrong);
    for (const allocation of allocations)
      await this.add("reversals", {
        allocation_id: allocation,
        receipt_id: receipt,
        correction_id: correction,
      });
    return correction;
  }
  correct(
    paid: Paid,
    kind: string,
    allocations: string[],
    { by = bina, then = async () => {} }: CorrectOptions = {},
  ) {
    return this.on(paid, by, async () =>
      then(await this.addCorrection(paid.receipt, kind, allocations)),
    );
  }

  investigate(paid: Paid): Promise<string> {
    return this.on(paid, bina, () => this.add("investigations", { receipt_id: paid.receipt }));
  }
  conclude(
    paid: Paid,
    investigation: string,
    verdict: string,
    { proven = null, first = async () => {} }: Conclusion = {},
  ) {
    return this.on(paid, bina, async () => {
      await first();
      await this.add("investigation_results", {
        investigation_id: investigation,
        verdict,
        proven_amount_taka: proven,
        evidence_ref: "proof",
      });
    });
  }
  /** An investigation from start to end. */
  async lookInto(paid: Paid, verdict: string, options: Conclusion = {}) {
    await this.conclude(paid, await this.investigate(paid), verdict, options);
  }
  /** Found out that the money of this receipt was never there. */
  async neverCame(paid: Paid) {
    await this.lookInto(paid, "neverCame", {
      first: () => this.addCorrection(paid.receipt, "neverCame", paid.allocations),
    });
  }
  correctId(paid: Paid, id: string, statementAmount: number) {
    return this.operation(bina, [], [paid.receipt], () =>
      this.add("receipt_id_corrections", {
        receipt_id: paid.receipt,
        txn_raw: id,
        txn_key: id,
        key_version: 1,
        statement_amount_taka: statementAmount,
        evidence_ref: "proof",
      }),
    );
  }

  /**
   * Counts everything again from the rows that never change, without the functions that keep the
   * totals. Gives the names of the totals that are not the same.
   */
  async wrongTotals(): Promise<string[]> {
    const checks = {
      "money on nothing": `
        select from commerce.receipt_state s join commerce.receipts p on p.id = s.receipt_id
        where s.u <> p.amount_taka
          - (select coalesce(sum(a.amount_taka), 0) from commerce.allocations a where a.receipt_id = p.id
              and not exists (select from commerce.reversals v where v.allocation_id = a.id))
          - (select coalesce(sum(z.h + z.r), 0) from commerce.refund_lines l
              join commerce.refund_line_state z using (refund_id, line_no)
              where l.receipt_id = p.id and (l.allocation_id is null
                or exists (select from commerce.reversals v where v.allocation_id = l.allocation_id)))`,
      "a receipt is all of its money": `
        select from commerce.receipt_state s join commerce.receipts p on p.id = s.receipt_id
        where s.u + s.f + s.h + s.r <> p.amount_taka or least(s.u, s.f, s.h, s.r, s.x) < 0`,
      "money gone without a decision": `
        select from commerce.receipt_state s where s.x + s.r <>
          (select coalesce(sum(t.sent_taka), 0) from commerce.transfer_state t where t.receipt_id = s.receipt_id)
          - (select coalesce(sum(b.amount_taka), 0) from commerce.transfer_returns b
              join commerce.transfers t on t.id = b.transfer_id where t.receipt_id = s.receipt_id
              and not exists (select from commerce.return_cancels c where c.return_id = b.id))`,
      "money of a refund": "select from commerce.refund_state where o - i <> r + x",
      "status of a transfer": `
        select from commerce.transfer_state s left join lateral (
          select kind from commerce.transfer_results r where r.transfer_id = s.transfer_id order by seq desc limit 1
        ) last on true
        where s.status <> case coalesce(last.kind, 'sending')
          when 'foundSent' then 'completed' else coalesce(last.kind, 'sending') end`,
      "status of an attempt": `
        select from commerce.attempt_state s left join commerce.attempt_decisions d using (attempt_id)
        where s.status <> coalesce(d.verdict, 'awaiting')`,
      "money on a course": `
        select from commerce.item_state s where s.allocated_taka <>
          (select coalesce(sum(a.amount_taka), 0) from commerce.allocations a where a.order_item_id = s.order_item_id
            and not exists (select from commerce.reversals v where v.allocation_id = a.id))`,
    };
    const wrong: string[] = [];
    for (const [name, query] of Object.entries(checks))
      if ((await this.rows(query)).length > 0) wrong.push(name);
    return wrong;
  }
}

const sum = (numbers: number[]) => numbers.reduce((total, one) => total + one, 0);
