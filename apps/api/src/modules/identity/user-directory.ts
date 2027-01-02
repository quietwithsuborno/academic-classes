import type {
  AuditLog,
  AuditLogQuery,
  UserList,
  UserSearch,
} from "@academic-classes/contracts/staff";
import { auditLog, type Database } from "@academic-classes/db";
import { Inject, Injectable } from "@nestjs/common";
import { and, desc, eq, ilike, isNull, lt, ne, or } from "drizzle-orm";
import { AuditNames, type NamedThing } from "../../infrastructure/audit-names.js";
import { DATABASE } from "../../infrastructure/database.module.js";
import { containing } from "../../infrastructure/search.js";
import { peopleByIds } from "./people.js";
import { userIdentities, users } from "./schema.js";
import { currentIdentity, summaryColumns, toText } from "./user-summary.js";

const PAGE_SIZE = 50;

/** What an admin can look up. */
@Injectable()
export class UserDirectory {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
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
