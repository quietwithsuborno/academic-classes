import { errorResponseSchema } from "@academic-classes/contracts/errors";
import type { Permission, StaffRole } from "@academic-classes/contracts/identity";
import type { AuditAction } from "@academic-classes/contracts/staff";
import { baseMigrations, createDatabase, runMigrations } from "@academic-classes/db";
import { questionBankMigrations } from "@academic-classes/question-bank";
import { createTestDatabase, testStorage, testValkeyUrl } from "@academic-classes/testing";
import { fakeClient, startFakeGoogle } from "@academic-classes/testing/fake-google";
import { eq, sql } from "drizzle-orm";
import type { Redis } from "ioredis";
import { setupStorage } from "../src/infrastructure/storage-client.js";
import { VALKEY } from "../src/infrastructure/valkey.module.js";
import { catalogMigrations } from "../src/modules/catalog/setup.js";
import { commerceMigrations } from "../src/modules/commerce/setup.js";
import { enrollmentMigrations } from "../src/modules/enrollment/setup.js";
import { accountKey } from "../src/modules/identity/accounts.js";
import { identityMigrations } from "../src/modules/identity/setup.js";
import { userIdentities, userPermissions, users } from "../src/modules/identity/schema.js";
import { learningMigrations } from "../src/modules/learning/setup.js";
import { notificationMigrations } from "../src/modules/notification/setup.js";
import { profileMigrations } from "../src/modules/profile/setup.js";
import { siteContentMigrations } from "../src/modules/site-content/setup.js";
import { startApp, WEB_ORIGIN } from "./start-app.js";
import { TestBrowser } from "./test-browser.js";

/** The answer of the API: its status, and the error code or the data. */
export type Answer = { status: number; code?: string; fields?: string[]; rejected?: string; data: unknown };

/** The real app with every table, and people who really log in. */
export async function startStaffApp(settings: Record<string, string> = {}) {
  const google = await startFakeGoogle();
  const { ownerUrl, appUrl } = await createTestDatabase();
  await runMigrations(ownerUrl, [
    baseMigrations,
    identityMigrations,
    questionBankMigrations,
    catalogMigrations,
    learningMigrations,
    siteContentMigrations,
    commerceMigrations,
    enrollmentMigrations,
    notificationMigrations,
    profileMigrations,
  ]);
  const storage = testStorage();
  await setupStorage(storage, WEB_ORIGIN);
  const connection = createDatabase({ url: appUrl, onIdleError: () => {} });
  const { db } = connection;
  const { app, url } = await startApp({
    DATABASE_URL: appUrl,
    VALKEY_URL: testValkeyUrl(),
    GOOGLE_ISSUER: google.issuer,
    GOOGLE_CLIENT_ID: fakeClient.id,
    GOOGLE_CLIENT_SECRET: fakeClient.secret,
    LOGIN_RATE_LIMIT_PER_MINUTE: "10000",
    ...storage,
    ...settings,
  });

  /** Without telling the cache, as when Valkey was down at that moment. */
  const setRole = (id: string, staffRole: StaffRole | null) =>
    db.update(users).set({ staffRole }).where(eq(users.id, id));

  /** While `run` is busy the database refuses this entry, so the change it belongs to fails late. */
  async function refuseAudit(action: AuditAction, run: () => Promise<void>) {
    const owner = createDatabase({ url: ownerUrl, onIdleError: () => {} });
    const change = (what: string) =>
      owner.db.execute(sql.raw(`alter table platform.audit_log ${what}`));
    await change(`add constraint refused check (action <> '${action}') not valid`);
    try {
      await run();
    } finally {
      await change("drop constraint refused");
      await owner.close();
    }
  }

  let people = 0;
  /** Someone who is logged in, with this role and these extra permissions. */
  async function person(role: StaffRole | null = null, ...extra: Permission[]) {
    const sub = `person${++people}`;
    const browser = new TestBrowser(url, google);
    const login = await browser.login(sub);
    if (login !== "ok") throw new Error(`The login of ${sub} ended with "${login}"`);
    const [row] = await db.select().from(userIdentities).where(eq(userIdentities.subject, sub));
    const id = row?.userId ?? "";
    if (role) await setRole(id, role);
    for (const permission of extra)
      await db.insert(userPermissions).values({ userId: id, permission, allowed: true });
    // Not forget(): that would keep the cache off for a minute, and hide mistakes that need it.
    await app.get<Redis>(VALKEY).del(accountKey(id));

    const call = async (
      method: string,
      path: string,
      body?: object,
      headers?: Record<string, string>,
    ): Promise<Answer> => {
      const response = await browser.fetch(path, {
        method,
        headers: { origin: WEB_ORIGIN, "content-type": "application/json", ...headers },
        body: body && JSON.stringify(body),
      });
      const text = await response.text();
      const data: unknown = text ? JSON.parse(text) : undefined;
      if (response.ok) return { status: response.status, data };
      const { code, fields, rejected } = errorResponseSchema.parse(data).error;
      return { status: response.status, code, fields: fields?.map(({ path }) => path), rejected, data };
    };
    return { id, email: `${sub}@gmail.com`, call };
  }

  return {
    app,
    db,
    url,
    ownerUrl,
    appUrl,
    storage,
    person,
    setRole,
    refuseAudit,
    close: async () => {
      await app.close();
      await connection.close();
      await google.close();
    },
  };
}
export type Person = Awaited<ReturnType<Awaited<ReturnType<typeof startStaffApp>>["person"]>>;
