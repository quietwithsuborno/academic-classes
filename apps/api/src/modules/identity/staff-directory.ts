import { staffRoles } from "@academic-classes/contracts/identity";
import type {
  StaffDetails,
  StaffList,
  StaffLookup,
  StaffSearch,
} from "@academic-classes/contracts/staff";
import { toDigits, withoutCountry } from "@academic-classes/contracts/text";
import { auditLog, type Database } from "@academic-classes/db";
import { Inject, Injectable } from "@nestjs/common";
import { and, desc, eq, gt, ilike, isNotNull, or, sql } from "drizzle-orm";
import { ApiError } from "../../http/api-error.js";
import { DATABASE } from "../../infrastructure/database.module.js";
import { containing } from "../../infrastructure/search.js";
import { isOpen } from "./invitation-rows.js";
import { peopleByIds } from "./people.js";
import { permissionSettingsOf } from "./permission-settings.js";
import { staffContacts, staffInvitations, userIdentities, users } from "./schema.js";
import { currentIdentity, summaryColumns, toText } from "./user-summary.js";

/** Far more than there will be. A search finds the others. */
const MOST_SHOWN = 200;

const contact = { phone: staffContacts.phone, address: staffContacts.address };
const roleRank = sql`array_position(${sql.raw(`array['${staffRoles.join("','")}']`)}, ${users.staffRole})`;

/** What a Super Admin can look up about staff. */
@Injectable()
export class StaffDirectory {
  constructor(@Inject(DATABASE) private readonly db: Database) {}

  async list({ search, role }: StaffSearch): Promise<StaffList> {
    const rows = await this.members()
      .where(
        and(
          isNotNull(users.staffRole),
          role ? eq(users.staffRole, role) : undefined,
          search === undefined ? undefined : matches(search),
        ),
      )
      .orderBy(roleRank, userIdentities.name, users.id)
      .limit(MOST_SHOWN + 1);
    return {
      staff: rows.slice(0, MOST_SHOWN).flatMap((row) => member(row) ?? []),
      more: rows.length > MOST_SHOWN,
    };
  }

  async details(userId: string): Promise<StaffDetails> {
    const [row] = await this.members().where(eq(users.id, userId));
    const person = row && member(row);
    if (!person) throw new ApiError("NOT_FOUND");
    const [permissions, suspension] = await Promise.all([
      permissionSettingsOf(this.db, userId),
      this.suspensionOf(person),
    ]);
    return { ...person, permissions, suspension };
  }

  async lookup(email: string): Promise<StaffLookup> {
    // Two accounts may have the same address. The one that is staff matters most.
    const [found] = await this.db
      .select(summaryColumns)
      .from(users)
      .innerJoin(userIdentities, currentIdentity)
      .where(eq(sql`lower(${userIdentities.email})`, email))
      .orderBy(desc(isNotNull(users.staffRole)), desc(userIdentities.lastLoginAt), desc(users.id))
      .limit(1);
    if (found) {
      const person = { ...toText(found), suspension: await this.suspensionOf(found) };
      const role = found.staffRole ? "staff" : "user";
      return {
        state: found.status === "suspended" ? "suspended" : role,
        person,
        invitation: null,
      };
    }
    const [invitation] = await this.db
      .select({
        id: staffInvitations.id,
        role: staffInvitations.role,
        expiresAt: staffInvitations.expiresAt,
      })
      .from(staffInvitations)
      .where(
        and(isOpen, eq(staffInvitations.email, email), gt(staffInvitations.expiresAt, sql`now()`)),
      );
    if (!invitation) return { state: "new", person: null, invitation: null };
    const expiresAt = invitation.expiresAt.toISOString();
    return { state: "invited", person: null, invitation: { ...invitation, expiresAt } };
  }

  private members() {
    return this.db
      .select({ ...summaryColumns, ...contact })
      .from(users)
      .innerJoin(userIdentities, currentIdentity)
      .leftJoin(staffContacts, eq(staffContacts.userId, users.id));
  }

  /** The audit log is the only place that knows when and why. */
  private async suspensionOf({ id, status }: { id: string; status: string }) {
    if (status !== "suspended") return null;
    const [entry] = await this.db
      .select()
      .from(auditLog)
      .where(
        and(
          eq(auditLog.targetType, "user"),
          eq(auditLog.targetId, id),
          eq(auditLog.action, "user.suspended"),
        ),
      )
      .orderBy(desc(auditLog.occurredAt), desc(auditLog.id))
      .limit(1);
    if (!entry) return null;
    const { actorId, reason } = entry;
    const people = await peopleByIds(this.db, actorId ? [actorId] : []);
    return {
      at: entry.occurredAt.toISOString(),
      by: actorId ? { id: actorId, name: people.get(actorId)?.name ?? null } : null,
      reason,
    };
  }
}

/** The compiler does not know that the query asked for staff only. */
const member = <T extends Parameters<typeof toText>[0] & { staffRole: unknown }>(row: T) => {
  const { staffRole } = row;
  return staffRole ? { ...toText(row), staffRole: staffRole as NonNullable<T["staffRole"]> } : undefined;
};

function matches(search: string) {
  const pattern = containing(search);
  const digits = withoutCountry(toDigits(search));
  return or(
    ilike(userIdentities.name, pattern),
    ilike(userIdentities.email, pattern),
    /^\d+$/.test(digits) ? ilike(staffContacts.phone, containing(digits)) : undefined,
  );
}
