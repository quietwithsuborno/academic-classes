import { randomBytes } from "node:crypto";
import { permissionSchema } from "@academic-classes/contracts/identity";
import { auditLog, baseMigrations, createDatabase, runMigrations } from "@academic-classes/db";
import { createTestDatabase } from "@academic-classes/testing";
import { eq, getTableName, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { identityMigrations } from "../src/modules/identity/index.js";
import {
  devices,
  rolePermissions,
  sessions,
  settings,
  staffInvitations,
  userIdentities,
  userPermissions,
  users,
} from "../src/modules/identity/schema.js";

// Connected as the role the running API uses, so its limits are tested too.
let connection: ReturnType<typeof createDatabase>;
let db: ReturnType<typeof createDatabase>["db"];

beforeAll(async () => {
  const urls = await createTestDatabase();
  await runMigrations(urls.ownerUrl, [baseMigrations, identityMigrations]);
  connection = createDatabase({ url: urls.appUrl, onIdleError: () => {} });
  db = connection.db;
});
afterAll(() => connection?.close());

const token = () => randomBytes(32);
const nextMonth = () => new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

/** The database refused, and because of this rule and no other. */
const refusedBy = (constraint: string) => ({ cause: { constraint } });
const notAllowed = { cause: { code: "42501" } };

async function first<T>(rows: PromiseLike<T[]>): Promise<T> {
  const [row] = await rows;
  if (!row) throw new Error("Expected a row");
  return row;
}

const addUser = () => first(db.insert(users).values({}).returning());

const googleAccount = (userId: string, subject: string, email = `${subject}@gmail.com`) => ({
  userId,
  provider: "google" as const,
  subject,
  email,
  emailVerified: true,
  name: "নাম",
});
const addIdentity = (...account: Parameters<typeof googleAccount>) =>
  first(
    db
      .insert(userIdentities)
      .values(googleAccount(...account))
      .returning(),
  );

const addDevice = (userId: string, tokenHash = token()) =>
  first(
    db
      .insert(devices)
      .values({ userId, tokenHash, kind: "phone", os: "Android", browser: "Chrome" })
      .returning(),
  );
const addSession = (userId: string, deviceId: string, tokenHash = token()) =>
  first(
    db
      .insert(sessions)
      .values({ userId, deviceId, tokenHash, expiresAt: nextMonth() })
      .returning(),
  );

describe("a Google account", () => {
  it("belongs to one user only", async () => {
    const [one, two] = [await addUser(), await addUser()];
    await addIdentity(one.id, "belongs-1");
    await expect(addIdentity(two.id, "belongs-1")).rejects.toMatchObject(
      refusedBy("user_identities_provider_subject_key"),
    );
  });

  it("is not recognised by its email, so two accounts may share one", async () => {
    const [one, two] = [await addUser(), await addUser()];
    await addIdentity(one.id, "share-1", "same@gmail.com");
    await expect(addIdentity(two.id, "share-2", "same@gmail.com")).resolves.toBeDefined();
  });

  it("can be replaced, and the old one never works again", async () => {
    const [user, other] = [await addUser(), await addUser()];
    const old = await addIdentity(user.id, "replace-old");
    await expect(addIdentity(user.id, "replace-new")).rejects.toMatchObject(
      refusedBy("user_identities_one_current_idx"),
    );

    await db
      .update(userIdentities)
      .set({ retiredAt: new Date() })
      .where(eq(userIdentities.id, old.id));
    await addIdentity(user.id, "replace-new");
    await expect(addIdentity(other.id, "replace-old")).rejects.toMatchObject(
      refusedBy("user_identities_provider_subject_key"),
    );
  });
});

describe("a device", () => {
  it("is registered once for each user, and two people may share a browser", async () => {
    const [one, two] = [await addUser(), await addUser()];
    const browser = token();
    await addDevice(one.id, browser);
    await expect(addDevice(one.id, browser)).rejects.toMatchObject(
      refusedBy("devices_registered_idx"),
    );
    await expect(addDevice(two.id, browser)).resolves.toBeDefined();
  });

  it("can be registered again after it was removed", async () => {
    const user = await addUser();
    const browser = token();
    const device = await addDevice(user.id, browser);
    await db
      .update(devices)
      .set({ removedAt: new Date(), removedReason: "replaced" })
      .where(eq(devices.id, device.id));
    await expect(addDevice(user.id, browser)).resolves.toBeDefined();
  });

  it("keeps a hash, not a shorter or raw value", async () => {
    const user = await addUser();
    await expect(addDevice(user.id, randomBytes(16))).rejects.toMatchObject(
      refusedBy("devices_token_hash_check"),
    );
  });

  it("is removed together with a reason", async () => {
    const device = await addDevice((await addUser()).id);
    await expect(
      db.update(devices).set({ removedAt: new Date() }).where(eq(devices.id, device.id)),
    ).rejects.toMatchObject(refusedBy("devices_removed_check"));
  });
});

describe("a session", () => {
  it("is the only live one on its device", async () => {
    const user = await addUser();
    const device = await addDevice(user.id);
    const session = await addSession(user.id, device.id);
    await expect(addSession(user.id, device.id)).rejects.toMatchObject(
      refusedBy("sessions_one_per_device_idx"),
    );

    await db
      .update(sessions)
      .set({ revokedAt: new Date(), revokedReason: "newLogin" })
      .where(eq(sessions.id, session.id));
    await expect(addSession(user.id, device.id)).resolves.toBeDefined();
  });

  it("cannot use someone else's device", async () => {
    const [user, other] = [await addUser(), await addUser()];
    const device = await addDevice(other.id);
    await expect(addSession(user.id, device.id)).rejects.toMatchObject(
      refusedBy("sessions_device_fk"),
    );
  });

  it("has a cookie no other session has", async () => {
    const user = await addUser();
    const cookie = token();
    await addSession(user.id, (await addDevice(user.id)).id, cookie);
    const secondDevice = await addDevice(user.id);
    await expect(addSession(user.id, secondDevice.id, cookie)).rejects.toMatchObject(
      refusedBy("sessions_token_hash_key"),
    );
  });

  it("is ended together with a reason", async () => {
    const user = await addUser();
    const session = await addSession(user.id, (await addDevice(user.id)).id);
    await expect(
      db.update(sessions).set({ revokedAt: new Date() }).where(eq(sessions.id, session.id)),
    ).rejects.toMatchObject(refusedBy("sessions_revoked_check"));
  });
});

describe("staff", () => {
  it("can only have a known role", async () => {
    const user = await addUser();
    await expect(
      db.execute(sql`update identity.users set staff_role = 'boss' where id = ${user.id}`),
    ).rejects.toMatchObject(refusedBy("users_staff_role_check"));
  });

  it("starts with permissions only as an editor or a teacher", async () => {
    const defaults = await db
      .select()
      .from(rolePermissions)
      .orderBy(rolePermissions.role, rolePermissions.permission);
    expect(defaults).toEqual([
      { role: "editor", permission: "qb.addQuestion" },
      { role: "editor", permission: "qb.aiImport" },
      { role: "editor", permission: "qb.reports" },
      { role: "teacher", permission: "catalog.editOwnCourse" },
    ]);
    for (const { permission } of defaults) {
      expect(permissionSchema.safeParse(permission).success).toBe(true);
    }
  });

  it("has a number that goes up only when the role changes", async () => {
    const { id } = await addUser();
    const set = async (values: Partial<typeof users.$inferInsert>) =>
      (await first(db.update(users).set(values).where(eq(users.id, id)).returning()))
        .staffRoleGrant;

    expect(await set({ staffRole: "teacher" })).toBe(1);
    expect(await set({ staffRole: "teacher" })).toBe(1);
    expect(await set({ status: "suspended" })).toBe(1);
    expect(await set({ status: "active" })).toBe(1);
    // Lost and given back: an old course assignment does not count again.
    expect(await set({ staffRole: null })).toBe(2);
    expect(await set({ staffRole: "teacher" })).toBe(3);
  });

  it("can be given a permission, and it can be set back to the default", async () => {
    const user = await addUser();
    const own = eq(userPermissions.userId, user.id);
    await db
      .insert(userPermissions)
      .values({ userId: user.id, permission: "qb.approve", allowed: true });
    expect((await db.delete(userPermissions).where(own).returning()).length).toBe(1);
  });

  it("has one open invitation for each Gmail address", async () => {
    const invitation = { email: "new@gmail.com", role: "editor" as const, expiresAt: nextMonth() };
    await db.insert(staffInvitations).values(invitation);
    await expect(db.insert(staffInvitations).values(invitation)).rejects.toMatchObject(
      refusedBy("staff_invitations_open_idx"),
    );
    await expect(
      db.insert(staffInvitations).values({ ...invitation, email: "New@gmail.com" }),
    ).rejects.toMatchObject(refusedBy("staff_invitations_email_check"));

    await db.update(staffInvitations).set({ cancelledAt: new Date() });
    await expect(db.insert(staffInvitations).values(invitation)).resolves.toBeDefined();
  });
});

describe("the settings", () => {
  it("start with the agreed numbers and can be changed", async () => {
    expect(await db.select().from(settings)).toEqual([
      {
        id: true,
        deviceLimit: 2,
        deviceChangeLimit: 2,
        sessionIdleDays: 30,
        staffSessionIdleDays: 7,
        invitationDays: 14,
      },
    ]);
    await expect(db.update(settings).set({ deviceLimit: 0 })).rejects.toMatchObject(
      refusedBy("settings_device_limit_check"),
    );
    await expect(db.update(settings).set({ deviceLimit: 3 })).resolves.toBeDefined();
  });

  it("stay one row", async () => {
    await expect(db.insert(settings).values({})).rejects.toMatchObject(notAllowed);
    await expect(db.delete(settings)).rejects.toMatchObject(notAllowed);
  });
});

describe("the running API", () => {
  it("can add to the audit log but never change it", async () => {
    await db.insert(auditLog).values({ action: "test", targetType: "user", targetId: "1" });
    expect(await db.select().from(auditLog)).toMatchObject([{ action: "test", details: {} }]);

    await expect(db.update(auditLog).set({ action: "changed" })).rejects.toMatchObject(notAllowed);
    await expect(db.delete(auditLog)).rejects.toMatchObject(notAllowed);
    await expect(db.execute(sql`truncate platform.audit_log`)).rejects.toMatchObject(notAllowed);
  });

  it.each([users, userIdentities, devices, sessions, staffInvitations])(
    "cannot delete history (table %#)",
    async (table) => {
      await expect(db.delete(table), getTableName(table)).rejects.toMatchObject(notAllowed);
    },
  );
});
