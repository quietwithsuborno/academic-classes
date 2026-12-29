import { outcomeOf } from "@academic-classes/testing";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createLedgerDatabase, Ledger } from "./ledger.js";

// What the running API may do with the tables of money, access and news. A new table or function
// changes these lists: look then whether the API really needs that right.

let ledger: Ledger;
beforeAll(async () => {
  ledger = await Ledger.open((await createLedgerDatabase()).appUrl);
});
afterAll(() => ledger?.close());

const SCHEMAS = "('commerce', 'enrollment', 'notification')";
const names = async (query: string) =>
  (await ledger.rows<{ name: string }>(query)).map(({ name }) => name).sort();
/** The tables of these schemas for which this is true. */
const tables = (condition: string) =>
  names(
    `select n.nspname || '.' || c.relname as name from pg_class c
     join pg_namespace n on n.oid = c.relnamespace
     where n.nspname in ${SCHEMAS} and c.relkind = 'r' and ${condition}`,
  );
const mayTable = (right: string) => `has_table_privilege('ac_app', c.oid, '${right}')`;

describe("the role of the API", () => {
  it("deletes only the cart and phone numbers", async () => {
    expect(await tables(mayTable("DELETE"))).toEqual([
      "commerce.attempt_contacts",
      "commerce.cart_items",
      "commerce.refund_contacts",
    ]);
  });

  it("changes whole rows only where there is no money", async () => {
    expect(await tables(mayTable("UPDATE"))).toEqual([
      "commerce.channel_status",
      "commerce.settings",
    ]);
  });

  it("changes only these columns elsewhere", async () => {
    const columns = await names(
      `select c.relname || '.' || a.attname as name from pg_class c
       join pg_namespace n on n.oid = c.relnamespace join pg_attribute a on a.attrelid = c.oid
       where n.nspname in ${SCHEMAS} and c.relkind = 'r' and a.attnum > 0 and not a.attisdropped
         and has_column_privilege('ac_app', c.oid, a.attnum, 'UPDATE') and not ${mayTable("UPDATE")}`,
    );
    const delivery = ["done_at", "last_error", "next_try_at", "status", "tries"];
    expect(columns).toEqual([
      "grants.revoke_reason",
      "grants.revoked_at",
      "notifications.read_at",
      ...delivery.flatMap((column) => [`outbox.${column}`, `outbox.${column}`]),
    ]);
  });

  it("never writes a total itself", async () => {
    const totals = "c.relname ~ '(_state|_ids|_locks)$|^approval_rules$'";
    expect(await tables(totals)).not.toEqual([]);
    expect(
      await tables(`${totals} and (has_any_column_privilege('ac_app', c.oid, 'INSERT')
        or has_any_column_privilege('ac_app', c.oid, 'UPDATE') or ${mayTable("DELETE")})`),
    ).toEqual([]);
  });

  it("adds rows without a guard only where no money is counted", async () => {
    const guarded = "exists (select from pg_trigger t where t.tgrelid = c.oid and not t.tgisinternal)";
    expect(
      await tables(`n.nspname = 'commerce' and ${mayTable("INSERT")} and not ${guarded}`),
    ).toEqual([
      "commerce.attempt_contacts",
      "commerce.cart_items",
      "commerce.channel_status",
      "commerce.operations",
      "commerce.order_instructions",
      "commerce.refund_contacts",
    ]);
  });

  it("runs only these functions, and makes nothing new", async () => {
    expect(
      await names(
        `select proname as name from pg_proc where pronamespace = 'commerce'::regnamespace
         and has_function_privilege('ac_app', oid, 'EXECUTE')`,
      ),
    ).toEqual(["derive_status", "lock_rows", "order_deadline", "order_expired"]);
    expect(
      await names(
        `select nspname as name from pg_namespace where nspname in ${SCHEMAS}
         and has_schema_privilege('ac_app', oid, 'CREATE')`,
      ),
    ).toEqual([]);
    for (const right of ["TRUNCATE", "REFERENCES", "TRIGGER", "MAINTAIN"])
      expect(await tables(mayTable(right))).toEqual([]);
  });

  it.each([
    "update commerce.receipts set amount_taka = 1",
    "delete from commerce.allocations",
    "update commerce.receipt_state set u = 9",
    "update commerce.order_state set lock_tx = null",
    "delete from commerce.outbox",
    "update commerce.outbox set payload = null",
    "insert into commerce.outbox (type, subject_id, payload, status) values ('PaymentConfirmed', uuidv7(), '{}', 'closed')",
    "delete from commerce.incoming_ids",
    "select commerce.recount(uuidv7())",
    "truncate commerce.receipts",
    "update commerce.approval_rules set second_person = false",
    "delete from enrollment.grants",
    "update enrollment.grants set ends_on = null",
    "update enrollment.outbox set payload = null",
    "update notification.notifications set data = '{}'",
    "delete from notification.notifications",
  ])("is refused: %s", async (statement) => {
    expect(await outcomeOf(ledger.rows(statement))).toBe("42501");
  });
});

describe("the guards", () => {
  it("are always on, also for a restore or a copy of the database", async () => {
    expect(
      await names(
        `select tgrelid::regclass || '.' || tgname as name from pg_trigger t
         join pg_class c on c.oid = t.tgrelid join pg_namespace n on n.oid = c.relnamespace
         where n.nspname in ${SCHEMAS} and not t.tgisinternal and t.tgenabled <> 'A'`,
      ),
    ).toEqual([]);
  });

  it("that run as the owner look up names in a fixed place", async () => {
    const owners = await ledger.rows(
      `select distinct pg_get_userbyid(proowner) as owner, proconfig is not null as fixed
       from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname in ${SCHEMAS} and p.prosecdef`,
    );
    expect(owners).toEqual([{ owner: "ac_owner", fixed: true }]);
  });
});
