import type {
  AuditLog,
  AuditLogQuery,
  UserDetails,
  UserList,
  UserSearch,
} from "@academic-classes/contracts/staff";
import { auditLog, type Database } from "@academic-classes/db";
import { Inject, Injectable } from "@nestjs/common";
import { and, desc, eq, ilike, isNull, lt, ne, or } from "drizzle-orm";
import { ApiError } from "../../http/api-error.js";
import { AuditNames, type NamedThing } from "../../infrastructure/audit-names.js";
import { DATABASE } from "../../infrastructure/database.module.js";
import { containing } from "../../infrastructure/search.js";
import { permissionSettingsOf } from "./permission-settings.js";
import { peopleByIds } from "./people.js";
import { RegisteredDevices } from "./registered-devices.js";
import { devices, sessions, userIdentities, users } from "./schema.js";
import { currentIdentity, summaryColumns, toText } from "./user-summary.js";

const PAGE_SIZE = 50;

/** What an admin can look up. */
@Injectable()
export class UserDirectory {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    private readonly devices: RegisteredDevices,
    private readonly names: AuditNames,
  ) {
    names.add("user", async (db, ids) => {
      const people = await peopleByIds(db, ids);
      return new Map([...people].map(([id, { name }]) => [id, { bn: name }]));
    });
  }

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

    const [registered, logins, permissions] = await Promise.all([
      this.devices.list(userId),
      this.logins(userId),
      permissionSettingsOf(this.db, userId),
    ]);
    return { ...toText(user), ...registered, logins, permissions };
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
          // Thousands of students do this, and it is not what staff did.
          userId ? undefined : ne(auditLog.action, "device.replaced"),
          // The ids are made in order of time.
          before ? lt(auditLog.id, before) : undefined,
        ),
      )
      .orderBy(desc(auditLog.id))
      .limit(PAGE_SIZE + 1);
    const shown = rows.slice(0, PAGE_SIZE);
    return {
      entries: shown.map(({ entry, actorName }) => ({
        id: entry.id,
        occurredAt: entry.occurredAt.toISOString(),
        actor: entry.actorId ? { id: entry.actorId, name: actorName } : null,
        action: entry.action,
        targetType: entry.targetType,
        targetId: entry.targetId,
        reason: entry.reason,
        details: entry.details,
      })),
      names: await this.names.find(this.db, shown.flatMap(({ entry }) => thingsIn(entry))),
      more: rows.length > PAGE_SIZE,
    };
  }
}

/** Everything in one entry that has a name. What `from` and `to` mean depends on the action. */
function thingsIn({ action, targetType, targetId, details }: typeof auditLog.$inferSelect) {
  const { userId, mentorId, gradeId, from, to } = details;
  const all = [
    [targetType, targetId],
    ["user", userId],
    ["mentor", mentorId],
    ["grade", gradeId],
    ...(action === "course.copied" ? [["course", from]] : []),
    ...(action === "course.classChanged" ? [["grade", from], ["grade", to]] : []),
  ];
  return all.filter((thing): thing is [NamedThing["type"], string] => typeof thing[1] === "string")
    .map(([type, id]) => ({ type, id }));
}
