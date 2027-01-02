import { errorResponseSchema } from "@academic-classes/contracts/errors";
import { devicesResponseSchema } from "@academic-classes/contracts/identity";
import { auditLog, baseMigrations, createDatabase, runMigrations } from "@academic-classes/db";
import { createTestDatabase, testValkeyUrl } from "@academic-classes/testing";
import { fakeClient, type FakeGoogle, startFakeGoogle } from "@academic-classes/testing/fake-google";
import { and, eq, isNull } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { accountKey } from "../src/modules/identity/accounts.js";
import { IdentityCache } from "../src/modules/identity/identity-cache.js";
import { identityMigrations } from "../src/modules/identity/setup.js";
import { devices, userIdentities, users } from "../src/modules/identity/schema.js";
import { startApp, WEB_ORIGIN } from "./start-app.js";
import { TestBrowser } from "./test-browser.js";

let google: FakeGoogle;
let connection: ReturnType<typeof createDatabase>;
let db: (typeof connection)["db"];
let running: Awaited<ReturnType<typeof startApp>>;

beforeAll(async () => {
  google = await startFakeGoogle();
  const urls = await createTestDatabase();
  await runMigrations(urls.ownerUrl, [baseMigrations, identityMigrations]);
  connection = createDatabase({ url: urls.appUrl, onIdleError: () => {} });
  db = connection.db;
  running = await startApp({
    DATABASE_URL: urls.appUrl,
    VALKEY_URL: testValkeyUrl(),
    GOOGLE_ISSUER: google.issuer,
    GOOGLE_CLIENT_ID: fakeClient.id,
    GOOGLE_CLIENT_SECRET: fakeClient.secret,
    LOGIN_RATE_LIMIT_PER_MINUTE: "1000",
  });
});
afterAll(async () => {
  await running?.app.close();
  await connection?.close();
  await google?.close();
});

const newBrowser = () => new TestBrowser(running.url, google);

/** An account with both places taken: `one`, then `two`. */
async function fullAccount(sub: string) {
  const [one, two] = [newBrowser(), newBrowser()];
  expect(await one.login(sub)).toBe("ok");
  expect(await two.login(sub)).toBe("ok");
  return { one, two };
}

async function thirdBrowser(sub: string) {
  const browser = newBrowser();
  expect(await browser.login(sub)).toBe("device-limit");
  return browser;
}

const list = async (browser: TestBrowser, path = "/auth/pending-device") => {
  const response = await browser.fetch(path);
  expect(response.status).toBe(200);
  return devicesResponseSchema.parse(await response.json());
};
const idsOf = async (browser: TestBrowser) =>
  (await list(browser)).devices.map((device) => device.id);

/** Returns "done", or the code of the error. */
async function replace(browser: TestBrowser, deviceId = "") {
  const response = await browser.fetch("/auth/pending-device/replace", {
    method: "POST",
    headers: { origin: WEB_ORIGIN, "content-type": "application/json" },
    body: JSON.stringify({ deviceId }),
  });
  if (response.status === 204) return "done";
  return errorResponseSchema.parse(await response.json()).error.code;
}

async function userOf(sub: string) {
  const [row] = await db
    .select()
    .from(users)
    .innerJoin(userIdentities, eq(userIdentities.userId, users.id))
    .where(eq(userIdentities.subject, sub));
  if (!row) throw new Error("Expected a user");
  return row.users;
}
async function changeUser(sub: string, values: Partial<typeof users.$inferInsert>) {
  const { id } = await userOf(sub);
  await db.update(users).set(values).where(eq(users.id, id));
  await running.app.get(IdentityCache).forget(accountKey(id));
}
const registeredOf = async (sub: string) =>
  db
    .select()
    .from(devices)
    .where(and(eq(devices.userId, (await userOf(sub)).id), isNull(devices.removedAt)));

describe("a third device", () => {
  it("shows the other two, but is not logged in", async () => {
    await fullAccount("third");
    const three = await thirdBrowser("third");
    const { devices: shown, changes } = await list(three);
    expect(changes).toEqual({ limit: 2, left: 2 });
    expect(shown).toHaveLength(2);
    expect(shown).toMatchObject([
      { kind: "phone", os: "Android", browser: "Chrome", current: false },
      { kind: "phone", os: "Android", browser: "Chrome", current: false },
    ]);
    // The last used one first.
    expect((shown[0]?.lastUsedAt ?? "") > (shown[1]?.lastUsedAt ?? "")).toBe(true);
    expect((await three.session()).user).toBeNull();
    expect((await three.fetch("/me/devices")).status).toBe(401);
  });

  it("takes the place of the chosen one, which is told why it was logged out", async () => {
    const { one, two } = await fullAccount("replace");
    await one.session();
    const three = await thirdBrowser("replace");
    const [, oldest] = await idsOf(three);

    expect(await replace(three, oldest)).toBe("done");
    expect((await three.session()).user?.name).toBe("replace");
    expect(await one.session()).toEqual({ user: null, endReason: "deviceRemoved" });
    expect((await two.session()).user?.name).toBe("replace");
    expect(await list(three, "/me/devices")).toMatchObject({
      devices: [{ current: true }, { current: false }],
      changes: { limit: 2, left: 1 },
    });
    const { id } = await userOf("replace");
    expect(await db.select().from(auditLog).where(eq(auditLog.targetId, id))).toMatchObject([
      { action: "device.replaced", actorId: id, details: { deviceId: oldest } },
    ]);
    // The half finished login is over.
    expect(await replace(three, oldest)).toBe("LOGIN_EXPIRED");
    // The replaced browser has lost its place.
    expect(await one.login("replace")).toBe("device-limit");
  });

  it("counts as a login only once it has a place", async () => {
    await fullAccount("last-login");
    const lastLogin = async () => {
      const { id } = await userOf("last-login");
      const [row] = await db.select().from(userIdentities).where(eq(userIdentities.userId, id));
      return row?.lastLoginAt.getTime() ?? 0;
    };
    const before = await lastLogin();
    const three = await thirdBrowser("last-login");
    expect(await lastLogin()).toBe(before);

    expect(await replace(three, (await idsOf(three))[1])).toBe("done");
    expect(await lastLogin()).toBeGreaterThan(before);
  });

  it("is refused after two changes, until a Super Admin gives another one", async () => {
    await fullAccount("used-up");
    for (let change = 0; change < 2; change++) {
      const browser = await thirdBrowser("used-up");
      expect(await replace(browser, (await idsOf(browser))[1])).toBe("done");
    }
    const browser = await thirdBrowser("used-up");
    const [first] = await idsOf(browser);
    expect((await list(browser)).changes).toEqual({ limit: 2, left: 0 });
    expect(await replace(browser, first)).toBe("DEVICE_CHANGES_USED_UP");
    expect(await registeredOf("used-up")).toHaveLength(2);

    await changeUser("used-up", { deviceChangesExtra: 1 });
    expect((await list(browser)).changes).toEqual({ limit: 3, left: 1 });
    expect(await replace(browser, first)).toBe("done");
  });

  it("cannot remove a device of someone else", async () => {
    const { one } = await fullAccount("victim");
    await fullAccount("attacker");
    const attacker = await thirdBrowser("attacker");
    const [victimDevice] = await registeredOf("victim");
    expect(await replace(attacker, victimDevice?.id)).toBe("VALIDATION");
    expect(await replace(attacker, "not-an-id")).toBe("VALIDATION");
    expect((await one.session()).user).not.toBeNull();
    expect((await userOf("attacker")).deviceChangesUsed).toBe(0);
    // A mistake does not end the half finished login.
    expect(await replace(attacker, (await idsOf(attacker))[0])).toBe("done");
  });

  it("does not use up a change when a place has become free", async () => {
    await fullAccount("free");
    const three = await thirdBrowser("free");
    const [first] = await idsOf(three);
    await db
      .update(devices)
      .set({ removedAt: new Date(), removedReason: "admin" })
      .where(eq(devices.id, first ?? ""));
    expect(await replace(three, first)).toBe("done");
    expect((await userOf("free")).deviceChangesUsed).toBe(0);
    expect(await registeredOf("free")).toHaveLength(2);
  });

  it("is refused when the account was suspended in the meantime", async () => {
    await fullAccount("bad");
    const three = await thirdBrowser("bad");
    const [first] = await idsOf(three);
    await changeUser("bad", { status: "suspended" });
    expect(await replace(three, first)).toBe("LOGIN_EXPIRED");
    expect(await registeredOf("bad")).toHaveLength(2);
  });

  it("can only be finished in the browser that started it", async () => {
    await fullAccount("other");
    const three = await thirdBrowser("other");
    const [first] = await idsOf(three);
    const stranger = newBrowser();
    expect((await stranger.fetch("/auth/pending-device")).status).toBe(410);
    expect(await replace(stranger, first)).toBe("LOGIN_EXPIRED");
    await stranger.approve({ sub: "stranger" });
    expect(await replace(stranger, first)).toBe("LOGIN_EXPIRED");
  });
});

describe("replacing at the same moment", () => {
  it("counts two tabs of one browser once", async () => {
    await fullAccount("tabs");
    const three = await thirdBrowser("tabs");
    const [first, second] = await idsOf(three);
    const results = await Promise.all([replace(three, first), replace(three, second)]);
    expect(results).toContain("done");
    // The slower tab is logged in too, or finds that the login is finished already.
    for (const result of results) expect(["done", "LOGIN_EXPIRED"]).toContain(result);
    expect((await userOf("tabs")).deviceChangesUsed).toBe(1);
    expect(await registeredOf("tabs")).toHaveLength(2);
  });

  it("gives the last change to one of two browsers", async () => {
    await fullAccount("last");
    await changeUser("last", { deviceChangesUsed: 1 });
    const [three, four] = [await thirdBrowser("last"), await thirdBrowser("last")];
    const [first, second] = await idsOf(three);
    const results = await Promise.all([replace(three, first), replace(four, second)]);
    expect(results.sort()).toEqual(["DEVICE_CHANGES_USED_UP", "done"]);
    expect((await userOf("last")).deviceChangesUsed).toBe(2);
    expect(await registeredOf("last")).toHaveLength(2);
  });
});

describe("the device list of a profile", () => {
  it("marks this browser, and has no limit for staff", async () => {
    const { one } = await fullAccount("profile");
    const mine = (await list(one, "/me/devices")).devices.filter((device) => device.current);
    expect(mine).toHaveLength(1);

    await changeUser("profile", { staffRole: "teacher" });
    expect((await list(one, "/me/devices")).changes).toBeNull();
  });
});
