import { canHold, permissions } from "@academic-classes/contracts/identity";
import type {
  AuditLog,
  AuditLogQuery,
  UserDetails,
  UserList,
  UserSearch,
} from "@academic-classes/contracts/staff";
import { auditLog, type Database } from "@academic-classes/db";
import { Inject, Injectable } from "@nestjs/common";
import { and, desc, eq, ilike, isNull, lt, or } from "drizzle-orm";
import { ApiError } from "../../http/api-error.js";
import { DATABASE } from "../../infrastructure/database.module.js";
import { containing } from "../../infrastructure/search.js";
import { readAccount } from "./accounts.js";
import { RegisteredDevices } from "./registered-devices.js";
import { devices, sessions, userIdentities, userPermissions, users } from "./schema.js";

const PAGE_SIZE = 50;

const currentIdentity = and(
  eq(userIdentities.userId, users.id),
  isNull(userIdentities.retiredAt),
);
const summaryColumns = {
  id: users.id,
  name: userIdentities.name,
  email: userIdentities.email,
  avatarUrl: userIdentities.pictureUrl,
  status: users.status,
  staffRole: users.staffRole,
  createdAt: users.createdAt,
  lastLoginAt: userIdentities.lastLoginAt,
};

const toText = <T extends { createdAt: Date; lastLoginAt: Date }>(row: T) => ({
  ...row,
  createdAt: row.createdAt.toISOString(),
  lastLoginAt: row.lastLoginAt.toISOString(),
});

/** What an admin can look up. */
@Injectable()
export class UserDirectory {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    private readonly devices: RegisteredDevices,
  ) {}

  async search({ search, role }: UserSearch): Promise<UserList> {
    const pattern = search === undefined ? undefined : containing(search);
    const rows = await this.db
      .select(summaryColumns)
      .from(users)
      .innerJoin(userIdentities, currentIdentity)
      .where(
        and(
          role ? eq(users.staffRole, role) : undefined,
          pattern
            ? or(ilike(userIdentities.name, pattern), ilike(userIdentities.email, pattern))
            : undefined,
        ),
      )
      .orderBy(desc(userIdentities.lastLoginAt), desc(users.id))
      .limit(PAGE_SIZE + 1);
    return { users: rows.slice(0, PAGE_SIZE).map(toText), more: rows.length > PAGE_SIZE };
  }

  async details(userId: string): Promise<UserDetails> {
    const [user] = await this.db
      .select(summaryColumns)
      .from(users)
      .innerJoin(userIdentities, currentIdentity)
      .where(eq(users.id, userId));
    if (!user) throw new ApiError("NOT_FOUND");

    const [registered, logins, account, exceptions] = await Promise.all([
      this.devices.list(userId),
      this.logins(userId),
      readAccount(this.db, userId),
      this.db.select().from(userPermissions).where(eq(userPermissions.userId, userId)),
    ]);
    const allowed = new Set(account?.permissions);
    const role = user.staffRole;
    const settingOf = (name: string) => {
      const exception = exceptions.find(({ permission }) => permission === name);
      if (!exception) return "default";
      return exception.allowed ? "on" : "off";
    };
    return {
      ...toText(user),
      ...registered,
      logins,
      permissions: role
        ? permissions
            .filter((name) => canHold(role, name))
            .map((name) => ({ name, setting: settingOf(name), allowed: allowed.has(name) }))
        : [],
    };
  }

  private async logins(userId: string): Promise<UserDetails["logins"]> {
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

  async auditLog({ userId, actorId, before }: AuditLogQuery): Promise<AuditLog> {
    const rows = await this.db
      .select({ entry: auditLog, actorName: userIdentities.name })
      .from(auditLog)
      .leftJoin(
        userIdentities,
        and(eq(userIdentities.userId, auditLog.actorId), isNull(userIdentities.retiredAt)),
      )
      .where(
        and(
          userId ? and(eq(auditLog.targetType, "user"), eq(auditLog.targetId, userId)) : undefined,
          actorId ? eq(auditLog.actorId, actorId) : undefined,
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
        action: entry.action,
        targetType: entry.targetType,
        targetId: entry.targetId,
        reason: entry.reason,
        details: entry.details,
      })),
      more: rows.length > PAGE_SIZE,
    };
  }
}
