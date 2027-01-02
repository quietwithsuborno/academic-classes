import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { beforeEach, describe, expect, it } from "vitest";
import { staff } from "./course-app.js";
import { openShop, orderOf, owner, pay, physics, workerComesBy } from "./shop.js";

// Whether someone is told when a paid course does not open. No Worker runs here by itself, so to
// the API it looks as if it has stopped.

openShop();

const OK = { status: 200, body: { status: "ok" } };
const STUCK = { status: 503, body: { status: "unavailable" } };
const health = async (check: string) => {
  const answer = await fetch(`${staff.url}/health/${check}`);
  return { status: answer.status, body: (await answer.json()) as unknown };
};
const minutesPass = (subject: string, minutes: number) =>
  owner.query(
    "update commerce.outbox set created_at = created_at - make_interval(mins => $2) where subject_id = $1",
    [subject, minutes],
  );
/** What the command shows. "pnpm test" builds it first. */
const stuckEvents = async (...args: string[]) =>
  (
    await promisify(execFile)(
      process.execPath,
      [fileURLToPath(new URL("../dist/cli/stuck-events.js", import.meta.url)), ...args],
      { env: { DATABASE_URL: staff.appUrl } },
    )
  ).stdout;
const eventOf = async (subject: string) =>
  (
    await owner.query<{ id: string }>("select id from commerce.outbox where subject_id = $1", [
      subject,
    ])
  ).rows[0]?.id ?? "";

describe("the check of the work after a payment", () => {
  beforeEach(async () => {
    expect(await health("work")).toEqual(OK);
  });

  it("fails when an event has waited for more than five minutes, until the Worker is back", async () => {
    const who = await staff.person();
    const order = await pay(who, [physics, 1500]);
    await minutesPass(order.id, 4);
    expect(await health("work")).toEqual(OK);
    await minutesPass(order.id, 2);
    expect(await health("work")).toEqual(STUCK);
    // The API itself is fine, so the host must not take it out of service.
    expect((await health("ready")).status).toBe(200);
    expect(await stuckEvents()).toContain(`${await eventOf(order.id)}  commerce PaymentConfirmed`);

    await workerComesBy();
    expect(await health("work")).toEqual(OK);
    expect((await orderOf(who, order)).status).toBe("paid");
    expect(await stuckEvents()).toContain("No event is stuck");
  });

  it("fails at once when an event was put aside, until it is tried again", async () => {
    const order = await pay(await staff.person(), [physics, 1500]);
    await owner.query("update commerce.outbox set status = 'quarantined' where subject_id = $1", [
      order.id,
    ]);
    expect(await health("work")).toEqual(STUCK);
    expect((await health("ready")).status).toBe(200);

    await stuckEvents(await eventOf(order.id));
    await workerComesBy();
    expect(await health("work")).toEqual(OK);
  });

  it("looks at the events of every module", async () => {
    const order = await pay(await staff.person(), [physics, 1500]);
    await workerComesBy();
    const set = (change: string) =>
      owner.query(
        `update enrollment.outbox set ${change}
         where payload->>'studentId' = (select student_id::text from commerce.orders where id = $1)`,
        [order.id],
      );
    await set("status = 'quarantined', done_at = null");
    expect(await health("work")).toEqual(STUCK);
    await set("status = 'delivered', done_at = now()");
  });

  it("fails for an event that no Worker knows, which is in the list too", async () => {
    const subject = randomUUID();
    await owner.query(
      "insert into commerce.outbox (type, subject_id, payload) values ('RefundCompleted', $1, '{}')",
      [subject],
    );
    await workerComesBy();
    await minutesPass(subject, 6);
    expect(await health("work")).toEqual(STUCK);
    expect(await stuckEvents()).toContain(`commerce RefundCompleted of ${subject}`);

    // A newer Worker came by.
    await owner.query(
      "update commerce.outbox set status = 'delivered', done_at = now() where subject_id = $1",
      [subject],
    );
    expect(await health("work")).toEqual(OK);
  });
});
