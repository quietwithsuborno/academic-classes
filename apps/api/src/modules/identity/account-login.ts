import type { Database } from "@academic-classes/db";
import { Inject, Injectable } from "@nestjs/common";
import { and, count, eq, isNull, or, sql } from "drizzle-orm";
import { ApiError } from "../../http/api-error.js";
import { writeAudit } from "../../infrastructure/audit.js";
import { DATABASE } from "../../infrastructure/database.module.js";
import { accountKey } from "./accounts.js";
import type { Browser } from "./browser.js";
import { newToken } from "./cookies.js";
import { endSessions } from "./end-sessions.js";
import type { GoogleIdentity } from "./google/google-client.js";
import { hashToken } from "./hash.js";
import { IdentityCache } from "./identity-cache.js";
import { acceptInvitation } from "./invitations.js";
import { countChanges } from "./registered-devices.js";
import { devices, sessions, settings, userIdentities, users } from "./schema.js";
import type { Transaction } from "./transaction.js";

type Settings = typeof settings.$inferSelect;
type User = Pick<typeof users.$inferSelect, "id" | "status" | "staffRole">;

export type LoginResult =
  | { result: "ok"; sessionToken: string }
  | { result: "device-limit"; userId: string }
  | { result: "suspended" | "moved" };

const isGoogleAccount = (subject: string) =>
  and(eq(userIdentities.provider, "google"), eq(userIdentities.subject, subject));

/** The first login of an account happened twice at once, and the other one was faster. */
const wasCreatedMeanwhile = (error: unknown) =>
  error instanceof Error &&
  error.cause instanceof Error &&
  "constraint" in error.cause &&
  error.cause.constraint === "user_identities_provider_subject_key";

/** Turns a checked Google identity into a login on this browser. */
@Injectable()
export class AccountLogin {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    private readonly cache: IdentityCache,
  ) {}

  async login(identity: GoogleIdentity, browser: Browser): Promise<LoginResult> {
    const run = () => this.db.transaction((tx) => this.loginOnce(tx, identity, browser));
    const { changed, ...login } = await run().catch((error: unknown) => {
      if (wasCreatedMeanwhile(error)) return run();
      throw error;
    });
    await this.cache.forget(...changed);
    return login;
  }

  /**
   * Finishes a login that stopped at the device limit: takes the place of `oldDeviceId` and returns
   * the token of the new session.
   */
  async replaceDevice(userId: string, oldDeviceId: string, browser: Browser): Promise<string> {
    const { sessionToken, ended } = await this.db.transaction(async (tx) => {
      const user = await this.lockActiveUser(tx, userId);
      const numbers = await this.readSettings(tx);

      // Two tabs can send this together. The second one finds its browser registered already, so
      // it takes no other place and uses up no change.
      const placed = await this.findOrAddDevice(tx, user, browser, numbers.deviceLimit);
      if (placed) return this.startSession(tx, user, placed, browser, numbers);

      if (countChanges(user, numbers).left === 0) throw new ApiError("DEVICE_CHANGES_USED_UP");
      const removed = await this.removeDevice(tx, userId, oldDeviceId, browser);
      await tx
        .update(users)
        .set({ deviceChangesUsed: sql`${users.deviceChangesUsed} + 1` })
        .where(eq(users.id, userId));
      const deviceId = await this.addDevice(tx, user, browser);
      const started = await this.startSession(tx, user, deviceId, browser, numbers);
      return { ...started, ended: [...removed, ...started.ended] };
    });
    await this.cache.forget(...ended);
    return sessionToken;
  }

  private async lockActiveUser(tx: Transaction, userId: string) {
    const [found] = await tx
      .select()
      .from(users)
      .innerJoin(
        userIdentities,
        and(eq(userIdentities.userId, users.id), isNull(userIdentities.retiredAt)),
      )
      .where(and(eq(users.id, userId), eq(users.status, "active")))
      .for("update");
    // Suspended since Google recognised this person. A new login tells them so.
    if (!found) throw new ApiError("LOGIN_EXPIRED");
    return found.users;
  }

  /** Also ends the login on that device, and returns it as a cache key. */
  private async removeDevice(
    tx: Transaction,
    userId: string,
    deviceId: string,
    { info }: Browser,
  ) {
    const [removed] = await tx
      .update(devices)
      .set({ removedAt: sql`now()`, removedReason: "replaced" })
      .where(
        and(eq(devices.id, deviceId), eq(devices.userId, userId), isNull(devices.removedAt)),
      )
      .returning({ kind: devices.kind, os: devices.os, browser: devices.browser });
    // Someone else's device, or another browser has just replaced it.
    if (!removed) {
      throw new ApiError("VALIDATION", { fields: [{ path: "deviceId", code: "INVALID" }] });
    }
    await writeAudit(tx, {
      actorId: userId,
      action: "device.replaced",
      target: { type: "user", id: userId },
      details: { deviceId, from: removed, to: info },
    });
    return endSessions(tx, eq(sessions.deviceId, deviceId), "deviceRemoved");
  }

  private async readSettings(tx: Transaction): Promise<Settings> {
    const [numbers] = await tx.select().from(settings);
    if (!numbers) throw new Error("identity.settings is empty");
    return numbers;
  }

  private async loginOnce(
    tx: Transaction,
    identity: GoogleIdentity,
    browser: Browser,
  ): Promise<LoginResult & { changed: string[] }> {
    const found = await this.findAndLock(tx, identity.subject);
    if (found?.retiredAt) return { result: "moved", changed: [] };
    if (found?.user.status === "suspended") return { result: "suspended", changed: [] };

    if (found) await this.updateIdentity(tx, identity);
    const account = found?.user ?? (await this.createUser(tx, identity));
    const { user, changed: endedByRole } = await acceptInvitation(tx, account, identity);
    const changed = [accountKey(user.id), ...endedByRole];

    const numbers = await this.readSettings(tx);
    const deviceId = await this.findOrAddDevice(tx, user, browser, numbers.deviceLimit);
    if (!deviceId) return { result: "device-limit", userId: user.id, changed };

    const { sessionToken, ended } = await this.startSession(tx, user, deviceId, browser, numbers);
    return { result: "ok", sessionToken, changed: [...changed, ...ended] };
  }

  /**
   * The lock on the user makes two logins of one account wait for each other. Otherwise both could
   * see one free place and register a third device.
   */
  private async findAndLock(tx: Transaction, subject: string) {
    const [found] = await tx
      .select({
        user: { id: users.id, status: users.status, staffRole: users.staffRole },
        retiredAt: userIdentities.retiredAt,
      })
      .from(users)
      .innerJoin(userIdentities, eq(userIdentities.userId, users.id))
      .where(isGoogleAccount(subject))
      .for("update");
    return found;
  }

  private async createUser(tx: Transaction, identity: GoogleIdentity): Promise<User> {
    const [user] = await tx.insert(users).values({}).returning();
    if (!user) throw new Error("The user was not created");
    const { subject, email, emailVerified, name, pictureUrl } = identity;
    await tx
      .insert(userIdentities)
      .values({ userId: user.id, provider: "google", subject, email, emailVerified, name, pictureUrl });
    return user;
  }

  private async updateIdentity(tx: Transaction, identity: GoogleIdentity) {
    const { subject, email, emailVerified, name, pictureUrl } = identity;
    await tx
      .update(userIdentities)
      .set({ email, emailVerified, name, pictureUrl })
      .where(isGoogleAccount(subject));
  }

  /** Returns nothing when all places are taken. Staff have no limit. */
  private async findOrAddDevice(
    tx: Transaction,
    user: User,
    browser: Browser,
    limit: number,
  ): Promise<string | undefined> {
    const tokenHash = hashToken(browser.deviceToken);
    const registered = and(eq(devices.userId, user.id), isNull(devices.removedAt));

    const [known] = await tx
      .update(devices)
      .set({ ...browser.info, lastUsedAt: sql`now()` })
      .where(and(registered, eq(devices.tokenHash, tokenHash)))
      .returning({ id: devices.id });
    if (known) return known.id;

    if (!user.staffRole) {
      const [taken] = await tx.select({ count: count() }).from(devices).where(registered);
      if (!taken || taken.count >= limit) return undefined;
    }
    return this.addDevice(tx, user, browser);
  }

  private async addDevice(tx: Transaction, user: User, { deviceToken, info }: Browser) {
    const [added] = await tx
      .insert(devices)
      .values({ userId: user.id, tokenHash: hashToken(deviceToken), ...info })
      .returning({ id: devices.id });
    if (!added) throw new Error("The device was not added");
    return added.id;
  }

  private async startSession(
    tx: Transaction,
    user: User,
    deviceId: string,
    { oldSessionToken }: Browser,
    numbers: Settings,
  ) {
    const ended = await endSessions(
      tx,
      or(
        eq(sessions.deviceId, deviceId),
        // This browser forgets the old cookie now, so nobody could log that session out later.
        oldSessionToken ? eq(sessions.tokenHash, hashToken(oldSessionToken)) : undefined,
      ),
      "newLogin",
    );

    const days = user.staffRole ? numbers.staffSessionIdleDays : numbers.sessionIdleDays;
    const sessionToken = newToken();
    await tx.insert(sessions).values({
      userId: user.id,
      deviceId,
      tokenHash: hashToken(sessionToken),
      expiresAt: sql`now() + make_interval(days => ${days})`,
    });
    // Only here: a login that stops at the device limit is not a login yet.
    await tx
      .update(userIdentities)
      .set({ lastLoginAt: sql`now()` })
      .where(and(eq(userIdentities.userId, user.id), isNull(userIdentities.retiredAt)));
    return { sessionToken, ended };
  }
}
