import type { InvitationRequest, StaffContact } from "@academic-classes/contracts/staff";
import type { Database } from "@academic-classes/db";
import { and, eq, isNull, or, type SQL, sql } from "drizzle-orm";
import { writeAudit } from "../../infrastructure/audit.js";
import { settings, staffInvitations, userIdentities, users } from "./schema.js";
import { lockSuperAdmins } from "./super-admin-lock.js";
import type { Transaction } from "./transaction.js";

export const isOpen = and(isNull(staffInvitations.acceptedAt), isNull(staffInvitations.cancelledAt));

/** An invitation that is over does not keep how to reach the person. */
export const noContact = { phone: null, address: null };

/** People are told a date ("before 14 January"), so that whole day in Bangladesh still counts. */
const endOfLastDay = sql`(date_trunc('day', now() at time zone 'Asia/Dhaka')
  + make_interval(days => (select ${settings.invitationDays} from ${settings}) + 1)
  - interval '1 second') at time zone 'Asia/Dhaka'`;

export async function createInvitation(
  tx: Transaction,
  actorId: string | null,
  { email, role, phone, address }: Pick<InvitationRequest, "email" | "role"> & Partial<StaffContact>,
) {
  // Only one can be open for an address. An expired one still counts until it is cancelled.
  await cancelInvitations(tx, actorId, eq(staffInvitations.email, email));
  const [created] = await tx
    .insert(staffInvitations)
    .values({
      email,
      role,
      phone,
      address,
      invitedBy: actorId,
      expiresAt: endOfLastDay,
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
    .set({ cancelledAt: sql`now()`, ...noContact })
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
    await createInvitation(tx, null, { email, role: "superAdmin" });
  });
}
