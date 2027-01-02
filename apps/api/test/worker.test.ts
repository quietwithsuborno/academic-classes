import { type ChildProcess, execFile, spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { auditLog } from "@academic-classes/db";
import { eq } from "drizzle-orm";
import { afterEach, describe, expect, it, vi } from "vitest";
import { deliverDue, MOST_TRIES, type Outbox } from "../src/infrastructure/outbox.js";
import { outboxes } from "../src/worker/outboxes.js";
import { staff, waitForLock } from "./course-app.js";
import { chemistry, courseFor, openShop, orderOf, owner, pay, physics, workerComesBy } from "./shop.js";

// Runs the built Worker as its own process. "pnpm test" builds it first.
const built = (path: string) => fileURLToPath(new URL(`../dist/${path}.js`, import.meta.url));

openShop();

const running = new Set<ChildProcess>();
function startWorker(env = {}) {
  const child = spawn(process.execPath, [built("worker")], {
    env: { DATABASE_URL: staff.appUrl, ...env },
  });
  running.add(child);
  let output = "";
  child.stdout.on("data", (chunk) => (output += chunk));
  child.stderr.on("data", (chunk) => (output += chunk));
  return { child, output: () => output };
}
async function kill(child: ChildProcess) {
  running.delete(child);
  if (child.exitCode !== null || child.signalCode !== null) return;
  child.kill("SIGKILL");
  await once(child, "exit");
}
afterEach(() => Promise.all([...running].map(kill)));

const LONG = 60_000;
const soon = (check: () => Promise<void>) => vi.waitFor(check, { timeout: 40_000, interval: 200 });

const rows = async <T extends object>(query: string, ...values: unknown[]) =>
  (await owner.query<T>(query, values)).rows;
const grantsOf = async (student: string) =>
  (
    await rows<{ count: number }>(
      `select count(*)::int as count from enrollment.grants g
       join enrollment.enrollments e on e.id = g.enrollment_id where e.student_id = $1`,
      student,
    )
  )[0]?.count;
const newsOf = async (student: string) =>
  (await rows("select id from notification.notifications where user_id = $1", student)).length;
const eventOf = async (order: string) =>
  (
    await rows<{ id: string; status: string; tries: number; last_error: string | null }>(
      "select id, status, tries, last_error from commerce.outbox where subject_id = $1",
      order,
    )
  )[0];

describe("the Worker process", () => {
  it("opens every course of a paid order, and says so", async () => {
    const who = await staff.person();
    const order = await pay(who, [physics, 1500], [chemistry, 1200]);
    expect((await orderOf(who, order)).status).toBe("activating");
    startWorker();
    await soon(async () => {
      expect((await orderOf(who, order)).status).toBe("paid");
      expect(await newsOf(who.id)).toBe(2);
    });
    expect(await grantsOf(who.id)).toBe(2);
    await soon(async () => expect((await eventOf(order.id))?.status).toBe("delivered"));
  }, LONG);

  it("goes on after it was killed in the middle, and opens the course once", async () => {
    const who = await staff.person();
    const order = await pay(who, [physics, 1500], [chemistry, 1200]);
    // The second course has to wait, so the Worker dies with one of the two open.
    await owner.query("begin");
    try {
      await owner.query(
        "insert into enrollment.enrollments (student_id, course_id) values ($1, $2)",
        [who.id, order.items[1]?.courseId],
      );
      const first = startWorker();
      await waitForLock(40_000);
      await kill(first.child);
    } finally {
      await owner.query("rollback");
    }
    expect(await grantsOf(who.id)).toBe(1);
    expect(await eventOf(order.id)).toMatchObject({ status: "pending", tries: 1 });
    expect((await orderOf(who, order)).status).toBe("activating");

    // Half a minute later.
    await owner.query("update commerce.outbox set next_try_at = now() where subject_id = $1", [
      order.id,
    ]);
    startWorker();
    await soon(async () => {
      expect((await orderOf(who, order)).status).toBe("paid");
      expect(await newsOf(who.id)).toBe(2);
    });
    expect(await grantsOf(who.id)).toBe(2);
  }, LONG);

  it("does everything once when two of them run", async () => {
    const people = await Promise.all(Array.from({ length: 25 }, () => staff.person()));
    const orders = [];
    for (const who of people) orders.push(await pay(who, [physics, 1500]));
    startWorker();
    startWorker();
    await soon(async () => {
      const left = await rows("select 1 from commerce.outbox where status = 'pending'");
      const news = await rows("select 1 from enrollment.outbox where status = 'pending'");
      expect(left.length + news.length).toBe(0);
    });
    for (const { id } of people) {
      expect(await grantsOf(id)).toBe(1);
      expect(await newsOf(id)).toBe(1);
    }
    // Nobody took an event that the other one had.
    for (const { id } of orders) expect((await eventOf(id))?.tries).toBe(1);
  }, 90_000);

  it("does not start without a database address, and does not repeat a wrong one", async () => {
    const { child, output } = startWorker({ DATABASE_URL: "mysql://user:secret-pw@host/db" });
    const [code] = await once(child, "close");
    expect(code).toBe(1);
    expect(output()).toContain("DATABASE_URL");
    expect(output()).not.toContain("secret-pw");
  }, LONG);
});

describe("an event", () => {
  const commerce = outboxes[0] as Outbox;
  const quiet = { stuck: () => {}, retried: () => {} };
  const failing: Outbox = {
    ...commerce,
    consumers: {
      PaymentConfirmed: () => Promise.reject(new Error("the course is away")),
    },
  };
  const due = (id = "") =>
    owner.query("update commerce.outbox set next_try_at = now() where id = $1", [id]);

  it("is tried again later and later, and then waits for a person", async () => {
    const who = await staff.person();
    const { id: order } = await pay(who, [physics, 1500]);
    const pauses: number[] = [];
    let stuck = 0;
    for (let tries = 1; tries <= MOST_TRIES; tries++) {
      await deliverDue(staff.db, failing, { ...quiet, stuck: () => stuck++ });
      const [row] = await rows<{ id: string; pause: number }>(
        `select id, round(extract(epoch from next_try_at - now()))::int as pause
         from commerce.outbox where subject_id = $1`,
        order,
      );
      pauses.push(row?.pause ?? 0);
      if (tries < MOST_TRIES) await due(row?.id);
    }
    expect(pauses.slice(0, 10)).toEqual([5, 10, 20, 40, 80, 160, 320, 640, 900, 900]);
    expect(stuck).toBe(1);
    expect(await eventOf(order)).toMatchObject({
      status: "quarantined",
      tries: MOST_TRIES,
      last_error: "the course is away",
    });
    // The money is safe, and the student sees that the course is on its way.
    expect((await orderOf(who, { id: order })).status).toBe("activating");

    const run = (...args: string[]) =>
      promisify(execFile)(process.execPath, [built("cli/stuck-events"), ...args], {
        env: { DATABASE_URL: staff.appUrl },
      });
    const id = (await eventOf(order))?.id ?? "";
    expect((await run()).stdout).toContain(`${id}  commerce PaymentConfirmed of ${order}`);
    await expect(run(randomUUID())).rejects.toMatchObject({ code: 1 });
    await expect(run("nonsense")).rejects.toMatchObject({ code: 1 });
    expect((await run(id)).stdout).toContain("tried again");
    await expect(run(id)).rejects.toMatchObject({ code: 1 });
    await workerComesBy();
    expect((await orderOf(who, { id: order })).status).toBe("paid");
    expect((await run()).stdout).toContain("No event is stuck");
    const entries = await staff.db.select().from(auditLog).where(eq(auditLog.targetId, id));
    expect(entries).toMatchObject([{ actorId: null, action: "event.replayed" }]);
  }, LONG);

  it("opens the other courses of the order while one of them fails", async () => {
    const who = await staff.person();
    const biology = await courseFor(900);
    const { id: order } = await pay(who, [physics, 1500], [biology, 900], [chemistry, 1200]);
    const open = async () =>
      (
        await rows<{ id: string }>(
          `select e.course_id as id from enrollment.grants g
           join enrollment.enrollments e on e.id = g.enrollment_id
           where e.student_id = $1 and g.was_active`,
          who.id,
        )
      ).map(({ id }) => id);
    await owner.query(
      `alter table enrollment.enrollments add constraint no_biology
       check (course_id <> '${biology}') not valid`,
    );
    try {
      await deliverDue(staff.db, commerce, quiet);
    } finally {
      await owner.query("alter table enrollment.enrollments drop constraint no_biology");
    }
    expect((await open()).sort()).toEqual([physics, chemistry].sort());
    const event = await eventOf(order);
    expect(event).toMatchObject({ status: "pending", tries: 1 });
    expect(event?.last_error).toContain("no_biology");

    await due(event?.id);
    await workerComesBy();
    expect((await open()).sort()).toEqual([physics, biology, chemistry].sort());
    expect(await newsOf(who.id)).toBe(3);
    expect((await orderOf(who, { id: order })).status).toBe("paid");
  }, LONG);

  it("that kills the Worker each time is put aside", async () => {
    const { id: order } = await pay(await staff.person(), [physics, 1500]);
    await owner.query("update commerce.outbox set tries = $2 where subject_id = $1", [
      order,
      MOST_TRIES,
    ]);
    await deliverDue(staff.db, commerce, quiet);
    expect((await eventOf(order))?.status).toBe("quarantined");
  });

  it("that makes no sense is put aside at once, without repeating what is in it", async () => {
    const subject = randomUUID();
    await owner.query(
      `insert into commerce.outbox (type, subject_id, payload)
       values ('PaymentConfirmed', $1, '{"studentId": "secret-word"}')`,
      [subject],
    );
    await deliverDue(staff.db, commerce, quiet);
    const event = await eventOf(subject);
    expect(event).toMatchObject({ status: "quarantined", tries: 1 });
    expect(event?.last_error).toContain("studentId");
    expect(event?.last_error).not.toContain("secret-word");
  });

  it("of a newer version waits for a newer Worker", async () => {
    const subject = randomUUID();
    await owner.query(
      `insert into commerce.outbox (type, subject_id, payload)
       values ('RefundCompleted', $1, '{}')`,
      [subject],
    );
    await workerComesBy();
    expect(await eventOf(subject)).toMatchObject({ status: "pending", tries: 0 });
  });
});
