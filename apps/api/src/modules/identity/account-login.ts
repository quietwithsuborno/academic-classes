import type { Database } from "@academic-classes/db";
import { Inject, Injectable } from "@nestjs/common";
import { and, count, eq, isNull, or, sql } from "drizzle-orm";
import { DATABASE } from "../../infrastructure/database.module.js";
import { accountKey } from "./accounts.js";
import type { BrowserInfo } from "./browser-info.js";
import { newToken } from "./cookies.js";
import type { GoogleIdentity } from "./google/google-client.js";
import { hashToken } from "./hash.js";
import { IdentityCache } from "./identity-cache.js";
import { devices, sessions, settings, userIdentities, users } from "./schema.js";
import { sessionKey } from "./sessions.js";

type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];
type User = Pick<typeof users.$inferSelect, "id" | "status" | "staffRole">;

export type Browser = {
  /** The cookie that recognises this browser. */
  deviceToken: string;
  /** The login this browser had until now, perhaps of someone else. */
  oldSessionToken: string | undefined;
  info: BrowserInfo;
};

export type LoginResult =
  | { result: "ok"; sessionToken: string }
  | { result: "device-limit" | "suspended" | "moved" };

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

  private async loginOnce(
    tx: Transaction,
    identity: GoogleIdentity,
    browser: Browser,
  ): Promise<LoginResult & { changed: string[] }> {
    const found = await this.findAndLock(tx, identity.subject);
    if (found?.retiredAt) return { result: "moved", changed: [] };
    if (found?.user.status === "suspended") return { result: "suspended", changed: [] };

    const user = found?.user ?? (await this.createUser(tx, identity));
    const changed = [accountKey(user.id)];
    if (found) await this.updateIdentity(tx, identity);

    const [numbers] = await tx.select().from(settings);
    if (!numbers) throw new Error("identity.settings is empty");

    const deviceId = await this.findOrAddDevice(tx, user, browser, numbers.deviceLimit);
    if (!deviceId) return { result: "device-limit", changed };

    const days = user.staffRole ? numbers.staffSessionIdleDays : numbers.sessionIdleDays;
    const { sessionToken, ended } = await this.startSession(tx, user, deviceId, browser, days);
    return { result: "ok", sessionToken, changed: [...changed, ...ended.map(sessionKey)] };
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
      .set({ email, emailVerified, name, pictureUrl, lastLoginAt: sql`now()` })
      .where(isGoogleAccount(subject));
  }

  /** Returns nothing when all places are taken. Staff have no limit. */
  private async findOrAddDevice(
    tx: Transaction,
    user: User,
    { deviceToken, info }: Browser,
    limit: number,
  ): Promise<string | undefined> {
    const tokenHash = hashToken(deviceToken);
    const registered = and(eq(devices.userId, user.id), isNull(devices.removedAt));

    const [known] = await tx
      .update(devices)
      .set({ ...info, lastUsedAt: sql`now()` })
      .where(and(registered, eq(devices.tokenHash, tokenHash)))
      .returning({ id: devices.id });
    if (known) return known.id;

    if (!user.staffRole) {
      const [taken] = await tx.select({ count: count() }).from(devices).where(registered);
      if (!taken || taken.count >= limit) return undefined;
    }
    const [added] = await tx
      .insert(devices)
      .values({ userId: user.id, tokenHash, ...info })
      .returning({ id: devices.id });
    return added?.id;
  }

  private async startSession(
    tx: Transaction,
    user: User,
    deviceId: string,
    { oldSessionToken }: Browser,
    days: number,
  ) {
    const ended = await tx
      .update(sessions)
      .set({ revokedAt: sql`now()`, revokedReason: "newLogin" })
      .where(
        and(
          isNull(sessions.revokedAt),
          or(
            eq(sessions.deviceId, deviceId),
            // This browser forgets the old cookie now, so nobody could log that session out later.
            oldSessionToken ? eq(sessions.tokenHash, hashToken(oldSessionToken)) : undefined,
          ),
        ),
      )
      .returning({ tokenHash: sessions.tokenHash });

    const sessionToken = newToken();
    await tx.insert(sessions).values({
      userId: user.id,
      deviceId,
      tokenHash: hashToken(sessionToken),
      expiresAt: sql`now() + make_interval(days => ${days})`,
    });
    return { sessionToken, ended: ended.map(({ tokenHash }) => tokenHash) };
  }
}
