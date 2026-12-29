import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { errorResponseSchema } from "@academic-classes/contracts/errors";
import {
  auditLogSchema,
  invitationListSchema,
  userDetailsSchema,
  userListSchema,
} from "@academic-classes/contracts/staff";
import { auditLog, baseMigrations, createDatabase, runMigrations } from "@academic-classes/db";
import { createTestDatabase, testValkeyUrl } from "@academic-classes/testing";
import { fakeClient, type FakeGoogle, startFakeGoogle } from "@academic-classes/testing/fake-google";
import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { z } from "zod";
import { accountKey } from "../src/modules/identity/accounts.js";
import { IdentityCache } from "../src/modules/identity/identity-cache.js";
import { identityMigrations, inviteSuperAdmin } from "../src/modules/identity/setup.js";
import {
  devices,
  staffInvitations,
  userIdentities,
  userPermissions,
  users,
} from "../src/modules/identity/schema.js";
import { startApp, WEB_ORIGIN } from "./start-app.js";
import { TestBrowser } from "./test-browser.js";

let google: FakeGoogle;
let connection: ReturnType<typeof createDatabase>;
let db: (typeof connection)["db"];
let appUrl: string;
let running: Awaited<ReturnType<typeof startApp>>;

beforeAll(async () => {
  google = await startFakeGoogle();
  const urls = await createTestDatabase();
  appUrl = urls.appUrl;
  await runMigrations(urls.ownerUrl, [baseMigrations, identityMigrations]);
  connection = createDatabase({ url: appUrl, onIdleError: () => {} });
  db = connection.db;
  running = await startApp({
    DATABASE_URL: appUrl,
    VALKEY_URL: testValkeyUrl(),
    GOOGLE_ISSUER: google.issuer,
    GOOGLE_CLIENT_ID: fakeClient.id,
    GOOGLE_CLIENT_SECRET: fakeClient.secret,
    LOGIN_RATE_LIMIT_PER_MINUTE: "10000",
  });
});
afterAll(async () => {
  await running?.app.close();
  await connection?.close();
  await google?.close();
});

// Each test has its own Super Admins, so "the last one" means what the test says.
beforeEach(() => db.update(users).set({ staffRole: null }).where(eq(users.staffRole, "superAdmin")));

let people = 0;
type Role = (typeof users.$inferSelect)["staffRole"];

/** Someone who is logged in, with this role. */
async function person(role: Role = null) {
  const sub = `person${++people}`;
  const browser = new TestBrowser(running.url, google);
  expect(await browser.login(sub)).toBe("ok");
  const id = await idOf(sub);
  if (role) {
    await db.update(users).set({ staffRole: role }).where(eq(users.id, id));
    await running.app.get(IdentityCache).forget(accountKey(id));
  }
  return { sub, id, email: `${sub}@gmail.com`, browser };
}

async function idOf(sub: string) {
  const [row] = await db.select().from(userIdentities).where(eq(userIdentities.subject, sub));
  return row?.userId ?? "";
}
async function userRow(id: string) {
  const [row] = await db.select().from(users).where(eq(users.id, id));
  if (!row) throw new Error("Expected a user");
  return row;
}
const lastAudit = async (targetId: string) => {
  const [row] = await db
    .select()
    .from(auditLog)
    .where(eq(auditLog.targetId, targetId))
    .orderBy(desc(auditLog.id))
    .limit(1);
  return row;
};

/** Returns "done", or the code of the error. */
async function send(browser: TestBrowser, method: string, path: string, body: object = {}) {
  const response = await browser.fetch(path, {
    method,
    headers: { origin: WEB_ORIGIN, "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  if (response.status === 204) return "done";
  return errorResponseSchema.parse(await response.json()).error.code;
}
async function read<T extends z.ZodType>(browser: TestBrowser, path: string, schema: T) {
  const response = await browser.fetch(path);
  expect(response.status).toBe(200);
  return schema.parse(await response.json()) as z.infer<T>;
}
const setRole = (by: { browser: TestBrowser }, id: string, role: Role) =>
  send(by.browser, "PUT", `/users/${id}/staff-role`, { role });
const suspend = (by: { browser: TestBrowser }, id: string) =>
  send(by.browser, "POST", `/users/${id}/suspend`, { reason: "Shared the account" });
const invite = (by: { browser: TestBrowser }, email: string, role: Role = "editor") =>
  send(by.browser, "POST", "/staff-invitations", { email, role });

const nobody = "00000000-0000-7000-8000-000000000000";

describe("an invitation", () => {
  it("gives the role at the first login, once", async () => {
    const boss = await person("superAdmin");
    expect(await invite(boss, "  New.Editor@Gmail.com ")).toBe("done");
    expect(await invite(boss, "new.editor@gmail.com")).toBe("INVITATION_EXISTS");

    const browser = new TestBrowser(running.url, google);
    const login = await browser.approve({ sub: "invited", email: "New.Editor@gmail.com" });
    expect(await browser.finish(login)).toBe("ok");
    expect((await browser.session()).user?.staff?.role).toBe("editor");
    const id = await idOf("invited");
    expect(await lastAudit(id)).toMatchObject({
      action: "staff.invitationAccepted",
      actorId: id,
      details: { email: "new.editor@gmail.com", from: null, to: "editor" },
    });

    // Another Google account with the same address later gets nothing.
    const second = new TestBrowser(running.url, google);
    await second.finish(await second.approve({ sub: "copy", email: "new.editor@gmail.com" }));
    expect((await second.session()).user?.staff).toBeNull();
  });

  it("counts only for addresses Google itself vouches for", async () => {
    const boss = await person("superAdmin");
    const cases = [
      { sub: "outlook", email: "a@outlook.com", claims: {}, role: undefined },
      { sub: "lookalike", email: "a@notgmail.com", claims: {}, role: undefined },
      { sub: "unverified", email: "b@gmail.com", claims: { email_verified: false }, role: undefined },
      { sub: "workspace", email: "c@school.edu", claims: { hd: "school.edu" }, role: "editor" },
    ];
    for (const { sub, email, claims, role } of cases) {
      expect(await invite(boss, email)).toBe("done");
      const browser = new TestBrowser(running.url, google);
      const login = await browser.approve({ sub, email });
      google.forge = { claims };
      expect(await browser.finish(login)).toBe("ok");
      expect((await browser.session()).user?.staff?.role, sub).toBe(role);
    }
  });

  it("can be cancelled, and runs out", async () => {
    const boss = await person("superAdmin");
    await invite(boss, "cancelled@gmail.com");
    await invite(boss, "late@gmail.com");
    await db
      .update(staffInvitations)
      .set({ expiresAt: sql`now() - interval '1 second'` })
      .where(eq(staffInvitations.email, "late@gmail.com"));

    const { invitations } = await read(boss.browser, "/staff-invitations", invitationListSchema);
    const byEmail = (email: string) => invitations.find((item) => item.email === email);
    expect(byEmail("late@gmail.com")?.expired).toBe(true);
    const cancelled = byEmail("cancelled@gmail.com");
    expect(cancelled?.expired).toBe(false);
    const path = `/staff-invitations/${cancelled?.id}/cancel`;
    expect(await send(boss.browser, "POST", path)).toBe("done");
    expect(await send(boss.browser, "POST", path)).toBe("NOT_FOUND");

    for (const name of ["cancelled", "late"]) {
      const browser = new TestBrowser(running.url, google);
      await browser.login(name);
      expect((await browser.session()).user?.staff, name).toBeNull();
    }
    // An expired one does not stand in the way of a new one.
    expect(await invite(boss, "late@gmail.com")).toBe("done");
  });

  it("never changes the role of someone who is staff already", async () => {
    const boss = await person("superAdmin");
    const teacher = await person("teacher");
    await invite(boss, teacher.email, "superAdmin");
    await teacher.browser.login(teacher.sub);
    expect((await userRow(teacher.id)).staffRole).toBe("teacher");

    // And it does not wait for the day the person leaves.
    expect(await setRole(boss, teacher.id, null)).toBe("done");
    await teacher.browser.login(teacher.sub);
    expect((await userRow(teacher.id)).staffRole).toBeNull();
  });

  it("ends together with the Super Admin who sent it", async () => {
    const [boss, leaving] = [await person("superAdmin"), await person("superAdmin")];
    await invite(leaving, "backdoor@gmail.com", "superAdmin");
    expect(await setRole(boss, leaving.id, null)).toBe("done");
    const browser = new TestBrowser(running.url, google);
    await browser.login("backdoor");
    expect((await browser.session()).user?.staff).toBeNull();
  });
});

describe("a staff role", () => {
  it("works from the next login, and is written down", async () => {
    const [boss, other] = [await person("superAdmin"), await person()];
    expect(await setRole(boss, other.id, "subAdmin")).toBe("done");
    expect(await other.browser.session()).toEqual({ user: null, endReason: "roleChanged" });
    await other.browser.login(other.sub);
    expect((await other.browser.session()).user?.staff).toEqual({
      role: "subAdmin",
      permissions: [],
    });
    expect(await lastAudit(other.id)).toMatchObject({
      action: "user.roleChanged",
      actorId: boss.id,
      details: { from: null, to: "subAdmin" },
    });
  });

  it("leaves no permission and no extra device behind", async () => {
    const [boss, editor] = [await person("superAdmin"), await person("editor")];
    await db
      .insert(userPermissions)
      .values({ userId: editor.id, permission: "qb.approve", allowed: true });
    const browsers = [1, 2, 3].map(() => new TestBrowser(running.url, google));
    for (const browser of browsers) expect(await browser.login(editor.sub)).toBe("ok");

    expect(await setRole(boss, editor.id, null)).toBe("done");
    expect(await db.$count(userPermissions, eq(userPermissions.userId, editor.id))).toBe(0);
    const left = and(eq(devices.userId, editor.id), isNull(devices.removedAt));
    expect(await db.$count(devices, left)).toBe(2);
    // The two used last stay.
    expect(await browsers[2]?.login(editor.sub)).toBe("ok");
    expect(await browsers[1]?.login(editor.sub)).toBe("ok");
    expect(await browsers[0]?.login(editor.sub)).toBe("device-limit");
    expect((await userRow(editor.id)).deviceChangesUsed).toBe(0);
  });

  it("can only be given by a Super Admin", async () => {
    const [subAdmin, other] = [await person("subAdmin"), await person()];
    await db
      .insert(userPermissions)
      .values({ userId: subAdmin.id, permission: "identity.manageUsers", allowed: true });
    await running.app.get(IdentityCache).forget(accountKey(subAdmin.id));
    expect(await setRole(subAdmin, other.id, "editor")).toBe("FORBIDDEN");
    expect(await setRole(subAdmin, subAdmin.id, "superAdmin")).toBe("FORBIDDEN");
    expect(await invite(subAdmin, "friend@gmail.com")).toBe("FORBIDDEN");
    expect((await subAdmin.browser.fetch("/audit-log")).status).toBe(403);
  });
});

describe("the last Super Admin", () => {
  it("cannot leave or be suspended", async () => {
    const boss = await person("superAdmin");
    expect(await setRole(boss, boss.id, null)).toBe("LAST_SUPER_ADMIN");
    expect(await suspend(boss, boss.id)).toBe("LAST_SUPER_ADMIN");
    const second = await person("superAdmin");
    expect(await setRole(boss, boss.id, "teacher")).toBe("done");
    expect(await setRole(second, second.id, null)).toBe("LAST_SUPER_ADMIN");
  });

  it.each(["role", "suspend"])("stays when two remove each other at once: %s", async (how) => {
    for (let round = 0; round < 5; round++) {
      const [one, two] = [await person("superAdmin"), await person("superAdmin")];
      const remove = (by: typeof one, id: string) =>
        how === "role" ? setRole(by, id, null) : suspend(by, id);
      const results = await Promise.all([remove(one, two.id), remove(two, one.id)]);
      expect(results.filter((result) => result === "done")).toHaveLength(1);
      expect(
        await db.$count(users, and(eq(users.staffRole, "superAdmin"), eq(users.status, "active"))),
      ).toBe(1);
      await db.update(users).set({ staffRole: null }).where(eq(users.staffRole, "superAdmin"));
    }
  });

  it("is not trusted from the cache", async () => {
    const [boss, other] = [await person("superAdmin"), await person()];
    await boss.browser.session();
    // Removed, but the cache does not know: as if Valkey had failed at that moment.
    await db.update(users).set({ staffRole: null }).where(eq(users.id, boss.id));
    expect(await setRole(boss, other.id, "superAdmin")).toBe("FORBIDDEN");
    expect(await suspend(boss, other.id)).toBe("FORBIDDEN");
  });
});

describe("a permission", () => {
  const permit = (by: { browser: TestBrowser }, id: string, name: string, setting: string) =>
    send(by.browser, "PUT", `/users/${id}/permissions/${name}`, { setting });

  it("works on the next request, both ways", async () => {
    const [boss, sub] = [await person("superAdmin"), await person("subAdmin")];
    const look = async () => (await sub.browser.fetch("/users?search=person")).status;
    expect(await look()).toBe(403);
    expect(await permit(boss, sub.id, "identity.manageUsers", "on")).toBe("done");
    expect(await look()).toBe(200);
    expect(await permit(boss, sub.id, "identity.manageUsers", "off")).toBe("done");
    expect(await look()).toBe(403);
    expect(await lastAudit(sub.id)).toMatchObject({
      action: "user.permissionChanged",
      details: { permission: "identity.manageUsers", from: true, to: false },
    });
  });

  it("keeps only what differs from the role", async () => {
    const [boss, editor] = [await person("superAdmin"), await person("editor")];
    const kept = () => db.$count(userPermissions, eq(userPermissions.userId, editor.id));
    const shown = async () => {
      const { permissions } = await read(boss.browser, `/users/${editor.id}`, userDetailsSchema);
      return permissions.find(({ name }) => name === "qb.reports");
    };
    await permit(boss, editor.id, "qb.reports", "on");
    expect(await kept()).toBe(0);
    await permit(boss, editor.id, "qb.reports", "off");
    expect(await shown()).toEqual({ name: "qb.reports", setting: "off", allowed: false });
    await permit(boss, editor.id, "qb.reports", "default");
    expect(await shown()).toEqual({ name: "qb.reports", setting: "default", allowed: true });
    expect(await kept()).toBe(0);
  });

  it("is refused for unknown names and for people it means nothing to", async () => {
    const [boss, student] = [await person("superAdmin"), await person()];
    expect(await permit(boss, student.id, "qb.approve", "on")).toBe("VALIDATION");
    expect(await permit(boss, boss.id, "qb.approve", "off")).toBe("VALIDATION");
    expect(await permit(boss, student.id, "qb.everything", "on")).toBe("VALIDATION");
    expect(await permit(boss, nobody, "qb.approve", "on")).toBe("NOT_FOUND");
  });

  it("to work with money goes to a Sub Admin only, and starts switched off", async () => {
    const boss = await person("superAdmin");
    const money = "commerce.verifyPayments";
    const shown = async (id: string) => {
      const { permissions } = await read(boss.browser, `/users/${id}`, userDetailsSchema);
      return permissions.find(({ name }) => name === money);
    };
    const sub = await person("subAdmin");
    expect(await shown(sub.id)).toEqual({ name: money, setting: "default", allowed: false });
    expect(await permit(boss, sub.id, money, "on")).toBe("done");
    expect(await shown(sub.id)).toEqual({ name: money, setting: "on", allowed: true });
    for (const role of ["teacher", "editor"] as const) {
      const { id } = await person(role);
      expect(await permit(boss, id, money, "on")).toBe("VALIDATION");
      expect(await shown(id)).toBeUndefined();
    }
  });
});

describe("a suspension", () => {
  async function manager() {
    const sub = await person("subAdmin");
    await db
      .insert(userPermissions)
      .values({ userId: sub.id, permission: "identity.manageUsers", allowed: true });
    await running.app.get(IdentityCache).forget(accountKey(sub.id));
    return sub;
  }

  it("ends every login at once and can be taken back", async () => {
    const [sub, student] = [await manager(), await person()];
    await student.browser.session();
    expect(await suspend(sub, student.id)).toBe("done");
    expect(await student.browser.session()).toEqual({ user: null, endReason: "suspended" });
    expect(await student.browser.login(student.sub)).toBe("suspended");
    expect(await lastAudit(student.id)).toMatchObject({
      action: "user.suspended",
      actorId: sub.id,
      reason: "Shared the account",
      details: { from: "active", to: "suspended" },
    });

    const path = `/users/${student.id}/unsuspend`;
    expect(await send(sub.browser, "POST", path, { reason: "Talked on the phone" })).toBe("done");
    // The old login does not come back by itself.
    expect((await student.browser.session()).user).toBeNull();
    expect(await student.browser.login(student.sub)).toBe("ok");
  });

  it("needs a reason, and a Super Admin when it is about staff", async () => {
    const [sub, student, teacher] = [await manager(), await person(), await person("teacher")];
    const path = `/users/${student.id}/suspend`;
    expect(await send(sub.browser, "POST", path, { reason: "   " })).toBe("VALIDATION");
    expect(await suspend(sub, teacher.id)).toBe("FORBIDDEN");
    expect((await teacher.browser.session()).user).not.toBeNull();
    expect(await suspend(await person("superAdmin"), teacher.id)).toBe("done");
    expect(await suspend(sub, nobody)).toBe("NOT_FOUND");
  });
});

describe("looking up users", () => {
  it("finds them by a part of the name or address", async () => {
    const boss = await person("superAdmin");
    const browser = new TestBrowser(running.url, google);
    const login = await browser.approve({ sub: "r", email: "rahim_1@gmail.com", name: "রহিম উদ্দিন" });
    await browser.finish(login);
    // The letter "য়" as one character here, and as two in the search.
    const other = new TestBrowser(running.url, google);
    await other.finish(
      await other.approve({ sub: "s", email: "saima@gmail.com", name: "সা\u09dfমা" }),
    );
    const find = async (search: string) => {
      const path = `/users?search=${encodeURIComponent(search)}`;
      return (await read(boss.browser, path, userListSchema)).users.map(({ name }) => name);
    };
    expect(await find("রহিম")).toEqual(["রহিম উদ্দিন"]);
    expect(await find("সা\u09af\u09bcমা")).toHaveLength(1);
    expect(await find("RAHIM_")).toEqual(["রহিম উদ্দিন"]);
    // Not a wildcard.
    expect(await find("ra%im")).toEqual([]);
    expect((await boss.browser.fetch("/users?search=a")).status).toBe(400);
    expect((await boss.browser.fetch("/users")).status).toBe(400);
    expect((await boss.browser.fetch("/users?search=ab%00")).status).toBe(400);
  });

  it("lists the people with one role", async () => {
    const [boss, teacher] = [await person("superAdmin"), await person("teacher")];
    await person("editor");
    const find = async (query: string) =>
      (await read(boss.browser, `/users?${query}`, userListSchema)).users;
    const teachers = await find("role=teacher");
    expect(teachers.map(({ id }) => id)).toContain(teacher.id);
    expect(new Set(teachers.map(({ staffRole }) => staffRole))).toEqual(new Set(["teacher"]));
    const email = encodeURIComponent(teacher.email);
    expect((await find(`role=teacher&search=${email}`)).map(({ id }) => id)).toEqual([teacher.id]);
    expect(await find(`role=editor&search=${email}`)).toEqual([]);
    expect((await boss.browser.fetch("/users?role=student")).status).toBe(400);
  });

  it("shows devices, logins and extra device changes", async () => {
    const [boss, student] = [await person("superAdmin"), await person()];
    await student.browser.logout();
    const path = `/users/${student.id}/device-changes`;
    expect(await send(boss.browser, "POST", path, { count: 2, reason: "Lost the phone" })).toBe("done");
    expect(await read(boss.browser, `/users/${student.id}`, userDetailsSchema)).toMatchObject({
      email: student.email,
      status: "active",
      staffRole: null,
      permissions: [],
      devices: [{ os: "Android", browser: "Chrome" }],
      changes: { limit: 4, left: 4 },
      logins: [{ os: "Android", endReason: "logout" }],
    });
    expect((await boss.browser.fetch(`/users/${nobody}`)).status).toBe(404);
  });

  it("shows the audit log, newest first and page by page", async () => {
    const [boss, student] = [await person("superAdmin"), await person()];
    for (let count = 0; count < 51; count++) {
      await db.insert(auditLog).values({
        action: "test",
        targetType: "user",
        targetId: student.id,
        details: { count },
      });
    }
    await suspend(boss, student.id);
    const path = `/audit-log?userId=${student.id}`;
    const first = await read(boss.browser, path, auditLogSchema);
    expect(first.entries).toHaveLength(50);
    expect(first.more).toBe(true);
    expect(first.entries[0]).toMatchObject({
      action: "user.suspended",
      actor: { id: boss.id, name: boss.sub },
    });
    expect(first.entries[1]).toMatchObject({ actor: null, details: { count: 50 } });
    const next = `${path}&before=${first.entries.at(-1)?.id}`;
    const second = await read(boss.browser, next, auditLogSchema);
    expect(second.entries.map(({ details }) => details)).toEqual([{ count: 1 }, { count: 0 }]);
    expect(second.more).toBe(false);
  });
});

describe("the command on the server", () => {
  const command = fileURLToPath(new URL("../dist/cli/invite-super-admin.js", import.meta.url));
  const run = (...args: string[]) =>
    promisify(execFile)(process.execPath, [command, ...args], { env: { DATABASE_URL: appUrl } });

  it("invites the first Super Admin", async () => {
    await expect(run("not-an-address")).rejects.toMatchObject({ code: 1 });
    expect((await run("Owner@gmail.com")).stdout).toContain("Invited owner@gmail.com");
    const browser = new TestBrowser(running.url, google);
    await browser.login("owner");
    expect((await browser.session()).user?.staff?.role).toBe("superAdmin");
    const [entry] = await db
      .select()
      .from(auditLog)
      .where(and(eq(auditLog.action, "staff.invited"), isNull(auditLog.actorId)));
    expect(entry?.details).toEqual({ email: "owner@gmail.com", role: "superAdmin" });
  });

  it("replaces an open invitation, and says when an account cannot be invited", async () => {
    const boss = await person("superAdmin");
    await invite(boss, "rescue@gmail.com", "editor");
    await inviteSuperAdmin(db, "rescue@gmail.com");
    const browser = new TestBrowser(running.url, google);
    await browser.login("rescue");
    expect((await browser.session()).user?.staff?.role).toBe("superAdmin");
    await expect(inviteSuperAdmin(db, boss.email)).rejects.toThrow("Use another Gmail address");
  });
});
