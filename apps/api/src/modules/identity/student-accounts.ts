import {
  type StudentDetails,
  studentEvents,
  type StudentHistory,
  type StudentSearch,
} from "@academic-classes/contracts/profile";
import { auditLog, type Database } from "@academic-classes/db";
import { Inject, Injectable } from "@nestjs/common";
import { and, desc, eq, ilike, inArray, isNull, lt, or, type SQL, sql } from "drizzle-orm";
import { ApiError } from "../../http/api-error.js";
import { DATABASE } from "../../infrastructure/database.module.js";
import { containing } from "../../infrastructure/search.js";
import { RegisteredDevices } from "./registered-devices.js";
import { devices, sessions, userIdentities, users } from "./schema.js";
import { suspensionOf } from "./suspensions.js";
import { currentIdentity, summaryColumns, toText } from "./user-summary.js";

const PAGE_SIZE = 50;

const isStudent = isNull(users.staffRole);
/** With every digit: a Date would drop the last three, and the next page would miss people. */
const loginTime = sql<string>`to_char(${userIdentities.lastLoginAt} at time zone 'UTC',
  'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`;

/**
 * The accounts of everyone who is not staff. Profile asks this, and adds the class and the courses.
 * Whoever calls it has to check "identity.manageUsers".
 */
@Injectable()
export class StudentAccounts {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    private readonly devices: RegisteredDevices,
  ) {}

  async list({ search, status, after }: StudentSearch) {
    const pattern = search === undefined ? undefined : containing(search);
    const rows = await this.accounts(
      and(
        status ? eq(users.status, status) : undefined,
        pattern
          ? or(ilike(userIdentities.name, pattern), ilike(userIdentities.email, pattern))
          : undefined,
        after ? comesAfter(after) : undefined,
      ),
    )
      .orderBy(desc(userIdentities.lastLoginAt), desc(users.id))
      .limit(PAGE_SIZE + 1);
    const shown = rows.slice(0, PAGE_SIZE);
    const last = rows.length > PAGE_SIZE ? shown.at(-1) : undefined;
    return {
      accounts: shown.map(({ account }) => toText(account)),
      next: last ? `${last.loginTime}_${last.account.id}` : null,
    };
  }

  async details(userId: string) {
    const account = await this.find(userId);
    const [registered, logins, suspension] = await Promise.all([
      this.devices.list(userId),
      this.logins(userId),
      suspensionOf(this.db, account),
    ]);
    return { ...account, ...registered, logins, suspension };
  }

  async history(userId: string, before?: string): Promise<StudentHistory> {
    await this.find(userId);
    const rows = await this.db
      .select({ entry: auditLog, actorName: userIdentities.name })
      .from(auditLog)
      .leftJoin(
        userIdentities,
        and(eq(userIdentities.userId, auditLog.actorId), isNull(userIdentities.retiredAt)),
      )
      .where(
        and(
          eq(auditLog.targetType, "user"),
          eq(auditLog.targetId, userId),
          inArray(auditLog.action, [...studentEvents]),
          // The ids are made in order of time.
          before ? lt(auditLog.id, before) : undefined,
        ),
      )
      .orderBy(desc(auditLog.id))
      .limit(PAGE_SIZE + 1);
    return {
      entries: rows.slice(0, PAGE_SIZE).map(({ entry, actorName }) => ({
        id: entry.id,
        occurredAt: entry.occurredAt.toISOString(),
        actor: entry.actorId ? { id: entry.actorId, name: actorName } : null,
        action: entry.action as StudentHistory["entries"][number]["action"],
        reason: entry.reason,
        details: entry.details,
      })),
      more: rows.length > PAGE_SIZE,
    };
  }

  private accounts(condition: SQL | undefined) {
    return this.db
      .select({ account: summaryColumns, loginTime })
      .from(users)
      .innerJoin(userIdentities, currentIdentity)
      .where(and(isStudent, condition));
  }

  private async find(userId: string) {
    const [row] = await this.accounts(eq(users.id, userId));
    if (!row) throw new ApiError("NOT_FOUND");
    return toText(row.account);
  }

  private async logins(userId: string): Promise<StudentDetails["logins"]> {
    const rows = await this.db
      .select()
      .from(sessions)
      .innerJoin(devices, eq(devices.id, sessions.deviceId))
      .where(eq(sessions.userId, userId))
      .orderBy(desc(sessions.createdAt))
      .limit(PAGE_SIZE);
    return rows.map(({ sessions: session, devices: { os, browser } }) => ({
      id: session.id,
      os,
      browser,
      startedAt: session.createdAt.toISOString(),
      lastUsedAt: session.lastUsedAt.toISOString(),
      expiresAt: session.expiresAt.toISOString(),
      endedAt: session.revokedAt?.toISOString() ?? null,
      endReason: session.revokedReason,
    }));
  }
}

/** The list goes by the last login, and then by id. */
function comesAfter(cursor: string) {
  const [time, id] = cursor.split("_");
  return sql`(${userIdentities.lastLoginAt}, ${users.id}) < (${time}::timestamptz, ${id}::uuid)`;
}
