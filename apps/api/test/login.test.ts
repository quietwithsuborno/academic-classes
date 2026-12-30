import { errorResponseSchema } from "@academic-classes/contracts/errors";
import { permissions } from "@academic-classes/contracts/identity";
import { baseMigrations, createDatabase, runMigrations } from "@academic-classes/db";
import { createTestDatabase, testValkeyUrl } from "@academic-classes/testing";
import { fakeClient, type FakeGoogle, startFakeGoogle } from "@academic-classes/testing/fake-google";
import { Controller, Get } from "@nestjs/common";
import { and, eq, isNull, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { z } from "zod";
import { LoggedIn, RequirePermission, SuperAdminOnly } from "../src/http/access.js";
import { accountKey } from "../src/modules/identity/accounts.js";
import { IdentityCache } from "../src/modules/identity/identity-cache.js";
import { identityMigrations } from "../src/modules/identity/setup.js";
import {
  devices,
  sessions,
  userIdentities,
  userPermissions,
  users,
} from "../src/modules/identity/schema.js";
import { startApp, WEB_ORIGIN } from "./start-app.js";
import { TestBrowser } from "./test-browser.js";

@Controller("rooms")
class RoomsController {
  @LoggedIn()
  @Get("member")
  member() {
    return {};
  }

  @RequirePermission("qb.approve")
  @Get("approver")
  approver() {
    return {};
  }

  @SuperAdminOnly()
  @Get("owner")
  owner() {
    return {};
  }
}

let google: FakeGoogle;
let connection: ReturnType<typeof createDatabase>;
let db: (typeof connection)["db"];
let settings: Record<string, string>;
let running: Awaited<ReturnType<typeof startApp>>;

beforeAll(async () => {
  google = await startFakeGoogle();
  const urls = await createTestDatabase();
  await runMigrations(urls.ownerUrl, [baseMigrations, identityMigrations]);
  connection = createDatabase({ url: urls.appUrl, onIdleError: () => {} });
  db = connection.db;
  settings = {
    DATABASE_URL: urls.appUrl,
    VALKEY_URL: testValkeyUrl(),
    GOOGLE_ISSUER: google.issuer,
    GOOGLE_CLIENT_ID: fakeClient.id,
    GOOGLE_CLIENT_SECRET: fakeClient.secret,
    LOGIN_RATE_LIMIT_PER_MINUTE: "1000",
  };
  running = await startApp(settings, { controllers: [RoomsController] });
});
afterAll(async () => {
  await running?.app.close();
  await connection?.close();
  await google?.close();
});

const newBrowser = () => new TestBrowser(running.url, google);
const newBrowsers = (count: number) => Array.from({ length: count }, newBrowser);

/** The same cookies, but at another copy of the API. */
function moveTo(url: string, browser: TestBrowser) {
  const moved = new TestBrowser(url, google);
  for (const [name, value] of browser.cookies) moved.cookies.set(name, value);
  return moved;
}

async function userIdOf(sub: string): Promise<string> {
  const rows = await db.select().from(userIdentities).where(eq(userIdentities.subject, sub));
  expect(rows).toHaveLength(1);
  return rows[0]?.userId ?? "";
}
const devicesOf = async (sub: string) =>
  db.select().from(devices).where(eq(devices.userId, await userIdOf(sub)));
const sessionsOf = async (sub: string) =>
  db
    .select()
    .from(sessions)
    .where(eq(sessions.userId, await userIdOf(sub)))
    .orderBy(sessions.createdAt);

/** Changes a user the way the admin panel will: first the database, then the cache. */
async function changeUser(sub: string, values: Partial<typeof users.$inferInsert>) {
  const id = await userIdOf(sub);
  await db.update(users).set(values).where(eq(users.id, id));
  await running.app.get(IdentityCache).forget(accountKey(id));
  return id;
}

describe("the chosen character", () => {
  const choose = (browser: TestBrowser, mascot: unknown) =>
    browser.fetch("/me/mascot", {
      method: "PUT",
      headers: { origin: WEB_ORIGIN, "content-type": "application/json" },
      body: JSON.stringify({ mascot }),
    });

  it("is kept for the next login and can be changed", async () => {
    const browser = newBrowser();
    await browser.login("mascot");
    for (const mascot of ["girl", "boy"]) {
      expect((await choose(browser, mascot)).status).toBe(204);
      expect((await browser.session()).user?.mascot).toBe(mascot);
    }
    const other = newBrowser();
    await other.login("mascot");
    expect((await other.session()).user?.mascot).toBe("boy");
  });

  it("takes only a character we have, from someone logged in", async () => {
    const browser = newBrowser();
    expect((await choose(browser, "boy")).status).toBe(401);
    await browser.login("mascot-wrong");
    expect((await choose(browser, "cat")).status).toBe(400);
    expect((await browser.session()).user?.mascot).toBeNull();
  });
});

describe("a login", () => {
  it("creates the account the first time and finds it again later", async () => {
    const browser = newBrowser();
    expect(await browser.session()).toEqual({ user: null, endReason: null });
    expect(await browser.login("first")).toBe("ok");
    const id = await userIdOf("first");
    const user = { id, name: "first", email: "first@gmail.com", avatarUrl: null, mascot: null, staff: null };
    expect(await browser.session()).toEqual({ user, endReason: null });

    // Google's permanent id decides, so a new address or name is still the same account.
    const callback = await browser.approve({ sub: "first", email: "new@gmail.com", name: "New" });
    expect(await browser.finish(callback)).toBe("ok");
    expect(await browser.session()).toMatchObject({
      user: { id, email: "new@gmail.com", name: "New" },
    });
  });

  it("keeps only a hash of the cookies, which last 400 days", async () => {
    const browser = newBrowser();
    const callback = await browser.approve({ sub: "hash" });
    const lines = (await browser.fetch(callback)).headers.getSetCookie();
    for (const name of ["session", "device"]) {
      expect(lines).toContainEqual(
        expect.stringMatching(
          new RegExp(`^__Host-${name}=[\\w-]{43}; Max-Age=34560000; Path=/;.*HttpOnly; Secure; SameSite=Lax$`),
        ),
      );
    }
    const stored = JSON.stringify([await sessionsOf("hash"), await devicesOf("hash")]);
    for (const value of browser.cookies.values()) {
      expect(stored).not.toContain(JSON.stringify(Buffer.from(value)));
      expect(stored).not.toContain(JSON.stringify(Buffer.from(value, "base64url")));
    }
  });

  it("ends the earlier login on the same browser", async () => {
    const browser = newBrowser();
    await browser.login("again");
    const old = moveTo(running.url, browser);
    await old.session();
    await browser.login("again");

    expect(await old.session()).toEqual({ user: null, endReason: "newLogin" });
    expect((await browser.session()).user).not.toBeNull();
    expect(await devicesOf("again")).toHaveLength(1);
    expect((await sessionsOf("again")).map((row) => row.revokedReason)).toEqual(["newLogin", null]);
  });

  it("counts two tabs of a new browser as one device", async () => {
    const browser = newBrowser();
    const [one, two] = [await browser.approve({ sub: "tabs" }), await browser.approve({ sub: "tabs" })];
    expect(await browser.finish(one)).toBe("ok");
    expect(await browser.finish(two)).toBe("ok");
    expect(await devicesOf("tabs")).toHaveLength(1);
  });

  it("lets two people take turns on one phone", async () => {
    const browser = newBrowser();
    await browser.login("sister");
    const sister = moveTo(running.url, browser);
    await browser.login("brother");
    expect((await browser.session()).user?.name).toBe("brother");
    expect(await sister.session()).toEqual({ user: null, endReason: "newLogin" });
    expect(await devicesOf("sister")).toHaveLength(1);
    expect(await devicesOf("brother")).toHaveLength(1);
  });

  it("is refused for a suspended account and a replaced Google account", async () => {
    const browser = newBrowser();
    await browser.login("suspended");
    const id = await changeUser("suspended", { status: "suspended" });
    expect(await browser.session()).toEqual({ user: null, endReason: "suspended" });
    expect(await newBrowser().login("suspended")).toBe("suspended");

    await changeUser("suspended", { status: "active" });
    await db
      .update(userIdentities)
      .set({ retiredAt: new Date() })
      .where(eq(userIdentities.userId, id));
    expect(await newBrowser().login("suspended")).toBe("moved");
    expect(await sessionsOf("suspended")).toHaveLength(1);
  });

  it("goes back to the page when the database fails", async () => {
    const broken = await startApp({ ...settings, DATABASE_URL: "postgres://x:x@127.0.0.1:1/x" });
    try {
      const browser = new TestBrowser(broken.url, google);
      expect(await browser.login("nobody")).toBe("failed");
      expect(browser.cookies.has("__Host-session")).toBe(false);
    } finally {
      await broken.app.close();
    }
  });
});

describe("the device limit", () => {
  it("refuses a third device, and keeps a place after a logout", async () => {
    const [one, two, three] = [newBrowser(), newBrowser(), newBrowser()];
    expect(await one.login("limit")).toBe("ok");
    expect(await two.login("limit")).toBe("ok");
    expect(await three.login("limit")).toBe("device-limit");
    expect(await three.session()).toEqual({ user: null, endReason: null });

    await one.logout();
    expect(await three.login("limit")).toBe("device-limit");
    expect(await one.login("limit")).toBe("ok");
    expect(await devicesOf("limit")).toMatchObject([
      { kind: "phone", os: "Android", browser: "Chrome" },
      { kind: "phone", os: "Android", browser: "Chrome" },
    ]);
  });

  it("does not apply to staff", async () => {
    await newBrowser().login("staff");
    await changeUser("staff", { staffRole: "teacher" });
    for (const browser of newBrowsers(3)) expect(await browser.login("staff")).toBe("ok");
  });

  // The first run also creates the account ten times at once.
  it.each(["new-account", "known-account"])(
    "holds when ten devices log in at the same moment: %s",
    async (name) => {
      if (name === "known-account") {
        await db.transaction(async (tx) => {
          const [user] = await tx.insert(users).values({}).returning();
          await tx.insert(userIdentities).values({
            userId: user?.id ?? "",
            provider: "google",
            subject: name,
            email: "known@gmail.com",
            emailVerified: true,
            name,
          });
        });
      }
      const before = await db.$count(users);
      const browsers = newBrowsers(10);
      const callbacks: string[] = [];
      for (const browser of browsers) callbacks.push(await browser.approve({ sub: name }));

      const results = await Promise.all(
        browsers.map((browser, index) => browser.finish(callbacks[index] ?? "")),
      );
      expect(results.sort()).toEqual([...Array<string>(8).fill("device-limit"), "ok", "ok"]);
      expect(await devicesOf(name)).toHaveLength(2);
      expect(await sessionsOf(name)).toHaveLength(2);
      expect(await db.$count(users)).toBe(name === "new-account" ? before + 1 : before);
    },
  );
});

describe("a logout", () => {
  it("ends the login at once, everywhere the cookie was copied to", async () => {
    const browser = newBrowser();
    await browser.login("logout");
    const copy = moveTo(running.url, browser);
    expect((await copy.session()).user).not.toBeNull();

    expect((await browser.logout()).status).toBe(204);
    expect([...browser.cookies.keys()].sort()).toEqual(["__Host-device", "__Host-login"]);
    expect(await copy.session()).toEqual({ user: null, endReason: "logout" });
    expect((await browser.logout()).status).toBe(204);
  });

  it("cannot be ordered by another website", async () => {
    const browser = newBrowser();
    await browser.login("csrf");
    const init = { method: "POST", headers: { origin: "https://evil.test" } };
    expect((await browser.fetch("/auth/logout", init)).status).toBe(403);
    expect((await browser.session()).user).not.toBeNull();
  });
});

describe("the time a login lasts", () => {
  const daysLeft = sql<number>`round(extract(epoch from ${sessions.expiresAt} - now()) / 86400)::int`;
  const timeLeft = async (sub: string) =>
    db
      .select({ days: daysLeft })
      .from(sessions)
      .where(and(eq(sessions.userId, await userIdOf(sub)), isNull(sessions.revokedAt)));

  /** Pretends the login was last used some time ago, and that nothing is cached. */
  async function age(browser: TestBrowser, sub: string, idle: string, left: string) {
    await db
      .update(sessions)
      .set({
        lastUsedAt: sql`now() - ${idle}::interval`,
        expiresAt: sql`now() + ${left}::interval`,
      })
      .where(eq(sessions.userId, await userIdOf(sub)));
    // A copy of the API without Valkey reads the database every time.
    const uncached = await startApp({ ...settings, VALKEY_URL: "redis://127.0.0.1:1" });
    try {
      return await moveTo(uncached.url, browser).session();
    } finally {
      await uncached.app.close();
    }
  }

  it("starts again when it is used, but is written at most once an hour", async () => {
    const browser = newBrowser();
    await browser.login("time");
    expect(await timeLeft("time")).toEqual([{ days: 30 }]);

    await age(browser, "time", "50 minutes", "3 days");
    expect(await timeLeft("time")).toEqual([{ days: 3 }]);
    await age(browser, "time", "70 minutes", "3 days");
    expect(await timeLeft("time")).toEqual([{ days: 30 }]);
  });

  it("is 7 days for staff", async () => {
    const browser = newBrowser();
    await browser.login("staff-time");
    await changeUser("staff-time", { staffRole: "editor" });
    await age(browser, "staff-time", "2 hours", "1 day");
    expect(await timeLeft("staff-time")).toEqual([{ days: 7 }]);
    await browser.login("staff-time");
    expect(await timeLeft("staff-time")).toEqual([{ days: 7 }]);
  });

  it("is over after that, and use does not bring it back", async () => {
    const browser = newBrowser();
    await browser.login("expired");
    const answer = await age(browser, "expired", "31 days", "-1 second");
    expect(answer).toEqual({ user: null, endReason: null });
    expect(await timeLeft("expired")).toEqual([{ days: 0 }]);
  });
});

describe("closed routes", () => {
  const rooms = async (browser: TestBrowser) =>
    Promise.all(
      ["member", "approver", "owner"].map(async (room) => {
        const response = await browser.fetch(`/rooms/${room}`);
        if (response.ok) return "open";
        return errorResponseSchema.parse(await response.json()).error.code;
      }),
    );

  it("open only for the right people, and a change works on the next request", async () => {
    const browser = newBrowser();
    expect(await rooms(browser)).toEqual(Array(3).fill("UNAUTHENTICATED"));
    await browser.login("guard");
    expect(await rooms(browser)).toEqual(["open", "FORBIDDEN", "FORBIDDEN"]);

    const userId = await changeUser("guard", { staffRole: "editor" });
    expect(await rooms(browser)).toEqual(["open", "FORBIDDEN", "FORBIDDEN"]);
    const editor = ["qb.addQuestion", "qb.aiImport", "qb.reports"];
    expect((await browser.session()).user?.staff).toEqual({ role: "editor", permissions: editor });

    await db.insert(userPermissions).values([
      { userId, permission: "qb.approve", allowed: true },
      { userId, permission: "qb.reports", allowed: false },
      { userId, permission: "qb.unknown" as "qb.approve", allowed: true },
    ]);
    await changeUser("guard", { updatedAt: new Date() });
    expect(await rooms(browser)).toEqual(["open", "open", "FORBIDDEN"]);
    expect((await browser.session()).user?.staff?.permissions).toEqual(
      permissions.filter((name) => ["qb.addQuestion", "qb.aiImport", "qb.approve"].includes(name)),
    );

    await changeUser("guard", { staffRole: "superAdmin" });
    expect(await rooms(browser)).toEqual(["open", "open", "open"]);

    // Someone who is no longer staff keeps nothing, even if a row stayed behind.
    await changeUser("guard", { staffRole: null });
    expect(await rooms(browser)).toEqual(["open", "FORBIDDEN", "FORBIDDEN"]);
  });

  it("say why a login was ended", async () => {
    const browser = newBrowser();
    await browser.login("reason");
    await changeUser("reason", { status: "suspended" });
    const response = await browser.fetch("/rooms/member");
    expect(response.status).toBe(401);
    expect(errorResponseSchema.parse(await response.json()).error).toMatchObject({
      code: "SESSION_REVOKED",
      reason: "suspended",
    });
  });
});

describe("the cache", () => {
  it("is not needed: without Valkey people stay logged in and can log out", async () => {
    const browser = newBrowser();
    await browser.login("no-valkey");
    const down = await startApp({ ...settings, VALKEY_URL: "redis://127.0.0.1:1" });
    try {
      const moved = moveTo(down.url, browser);
      expect((await moved.session()).user?.name).toBe("no-valkey");
      expect((await moved.logout()).status).toBe(204);
    } finally {
      await down.app.close();
    }
    expect(await sessionsOf("no-valkey")).toMatchObject([{ revokedReason: "logout" }]);
  });

  it("saves reading the database", async () => {
    const cache = running.app.get(IdentityCache);
    const never = () => Promise.reject(new Error("must not be read again"));
    await cache.read("test:saved", z.number(), () => Promise.resolve(1));
    expect(await cache.read("test:saved", z.number(), never)).toBe(1);
  });

  it("ignores what another version of the API wrote", async () => {
    const cache = running.app.get(IdentityCache);
    await cache.read("test:version", z.string(), () => Promise.resolve("old form"));
    expect(await cache.read("test:version", z.number(), () => Promise.resolve(2))).toBe(2);
  });

  it("never keeps an answer that was read before a change", async () => {
    const cache = running.app.get(IdentityCache);
    await cache.read("test:race", z.string(), async () => {
      // The change happens while this request still holds the old answer.
      await cache.forget("test:race");
      return "old";
    });
    expect(await cache.read("test:race", z.string(), () => Promise.resolve("new"))).toBe("new");
  });
});
