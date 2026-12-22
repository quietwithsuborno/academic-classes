import { type SessionEndReason, sessionEndReasons } from "@academic-classes/contracts/identity";
import type { Database } from "@academic-classes/db";
import { Inject, Injectable } from "@nestjs/common";
import { and, eq, isNull, sql } from "drizzle-orm";
import type { Request } from "express";
import { z } from "zod";
import { ENV } from "../../config/config.module.js";
import type { Env } from "../../config/env.js";
import { type Authentication, Authenticator } from "../../http/authenticator.js";
import { DATABASE } from "../../infrastructure/database.module.js";
import { type Account, Accounts } from "./accounts.js";
import { readCookie } from "./cookies.js";
import { hashToken } from "./hash.js";
import { IdentityCache } from "./identity-cache.js";
import { devices, sessions, settings, users } from "./schema.js";

const sessionSchema = z.object({
  userId: z.string(),
  deviceId: z.string(),
  /** Milliseconds since 1970. */
  expiresAt: z.number(),
  endReason: z.enum(sessionEndReasons).nullable(),
});
type Session = z.infer<typeof sessionSchema>;

export const sessionKey = (tokenHash: Buffer) => `session:${tokenHash.toString("base64url")}`;

/** When a login ends if it is not used again. Staff have a shorter time. */
const newExpiry = sql`now() + make_interval(days => (
  select case when ${users.staffRole} is null
    then ${settings.sessionIdleDays} else ${settings.staffSessionIdleDays} end
  from ${users}, ${settings} where ${users.id} = ${sessions.userId}
))`;

@Injectable()
export class Sessions extends Authenticator {
  constructor(
    @Inject(ENV) private readonly env: Env,
    @Inject(DATABASE) private readonly db: Database,
    private readonly cache: IdentityCache,
    private readonly accounts: Accounts,
  ) {
    super();
  }

  async authenticate(request: Request): Promise<Authentication> {
    const { account, deviceId, endReason } = await this.find(request);
    if (!account || !deviceId) return { endReason };
    const { id, staffRole, permissions } = account;
    return { user: { id, deviceId, staffRole, permissions: new Set(permissions) } };
  }

  async find(
    request: Request,
  ): Promise<{ account?: Account; deviceId?: string; endReason?: SessionEndReason }> {
    const token = readCookie(request, "session", this.env.WEB_ORIGIN);
    if (!token) return {};

    const tokenHash = hashToken(token);
    const session = await this.cache.read(sessionKey(tokenHash), sessionSchema, () =>
      this.load(tokenHash),
    );
    if (!session) return {};
    if (session.endReason) return { endReason: session.endReason };
    if (session.expiresAt <= Date.now()) return {};

    const account = await this.accounts.find(session.userId);
    if (account?.status === "suspended") return { endReason: "suspended" };
    return { account, deviceId: session.deviceId };
  }

  async logout(request: Request) {
    const token = readCookie(request, "session", this.env.WEB_ORIGIN);
    if (!token) return;
    const tokenHash = hashToken(token);
    await this.db
      .update(sessions)
      .set({ revokedAt: sql`now()`, revokedReason: "logout" })
      .where(and(eq(sessions.tokenHash, tokenHash), isNull(sessions.revokedAt)));
    await this.cache.forget(sessionKey(tokenHash));
  }

  private async load(tokenHash: Buffer): Promise<Session | undefined> {
    const [session] = await this.db
      .select({
        userId: sessions.userId,
        deviceId: sessions.deviceId,
        expiresAt: sessions.expiresAt,
        endReason: sessions.revokedReason,
        needsRenewal: sql<boolean>`${sessions.lastUsedAt} < now() - interval '1 hour'
          and ${sessions.revokedAt} is null and ${sessions.expiresAt} > now()`,
      })
      .from(sessions)
      .where(eq(sessions.tokenHash, tokenHash));
    if (!session) return undefined;

    const { userId, deviceId, endReason, needsRenewal } = session;
    const renewed = needsRenewal ? await this.renew(tokenHash, deviceId) : undefined;
    return { userId, deviceId, endReason, expiresAt: (renewed ?? session.expiresAt).getTime() };
  }

  /** Counts the idle days again from now. At most once an hour, not on every request. */
  private async renew(tokenHash: Buffer, deviceId: string): Promise<Date | undefined> {
    const [renewed] = await this.db
      .update(sessions)
      .set({ lastUsedAt: sql`now()`, expiresAt: newExpiry })
      // It may have ended since we read it.
      .where(and(eq(sessions.tokenHash, tokenHash), isNull(sessions.revokedAt)))
      .returning({ expiresAt: sessions.expiresAt });
    if (!renewed) return undefined;
    await this.db.update(devices).set({ lastUsedAt: sql`now()` }).where(eq(devices.id, deviceId));
    return renewed.expiresAt;
  }
}
