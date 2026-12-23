import type { InvitationRequest } from "@academic-classes/contracts/staff";
import type { Database } from "@academic-classes/db";
import { and, eq, isNull, or, type SQL, sql } from "drizzle-orm";
import { writeAudit } from "../../infrastructure/audit.js";
import { settings, staffInvitations, userIdentities, users } from "./schema.js";
import { lockSuperAdmins } from "./super-admin-lock.js";
import type { Transaction } from "./transaction.js";

export const isOpen = and(isNull(staffInvitations.acceptedAt), isNull(staffInvitations.cancelledAt));

export async function createInvitation(
  tx: Transaction,
  actorId: string | null,
  email: string,
  role: InvitationRequest["role"],
) {
  // Only one can be open for an address. An expired one still counts until it is cancelled.
  await cancelInvitations(tx, actorId, eq(staffInvitations.email, email));
  const [created] = await tx
    .insert(staffInvitations)
    .values({
      email,
      role,
      invitedBy: actorId,
      expiresAt: sql`now() + make_interval(days => (select ${settings.invitationDays} from ${settings}))`,
    })
    .returning({ id: staffInvitations.id });
  if (!created) throw new Error("The invitation was not created");
  await writeAudit(tx, {
    actorId,
    action: "staff.invited",
    target: { type: "invitation", id: created.id },
    details: { email, role },
  });
}

/** Returns how many there were. */
export async function cancelInvitations(
  tx: Transaction,
  actorId: string | null,
  which: SQL,
): Promise<number> {
  const cancelled = await tx
    .update(staffInvitations)
    .set({ cancelledAt: sql`now()` })
    .where(and(isOpen, which))
    .returning();
  for (const { id, email, role } of cancelled) {
    await writeAudit(tx, {
      actorId,
      action: "staff.invitationCancelled",
      target: { type: "invitation", id },
      details: { email, role },
    });
  }
  return cancelled.length;
}

/**
 * For the command on the server: the very first Super Admin, or a new one when all others are
 * locked out. It replaces an invitation that is still open.
 */
export async function inviteSuperAdmin(db: Database, email: string) {
  await db.transaction(async (tx) => {
    await lockSuperAdmins(tx);
    const [blocked] = await tx
      .select({ id: users.id })
      .from(users)
      .innerJoin(userIdentities, eq(userIdentities.userId, users.id))
      .where(
        and(
          eq(sql`lower(${userIdentities.email})`, email),
          isNull(userIdentities.retiredAt),
          or(eq(users.status, "suspended"), sql`${users.staffRole} is not null`),
        ),
      )
      .limit(1);
    if (blocked) {
      throw new Error("This account is staff already, or suspended. Use another Gmail address.");
    }
    await createInvitation(tx, null, email, "superAdmin");
  });
}
