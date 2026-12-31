import type { InvitationList, InvitationRequest } from "@academic-classes/contracts/staff";
import type { Database } from "@academic-classes/db";
import { Inject, Injectable } from "@nestjs/common";
import { and, desc, eq, gt, sql } from "drizzle-orm";
import { ApiError } from "../../http/api-error.js";
import { writeAudit } from "../../infrastructure/audit.js";
import { DATABASE } from "../../infrastructure/database.module.js";
import { requireSuperAdmin } from "./admin-rights.js";
import { endSessions } from "./end-sessions.js";
import type { GoogleIdentity } from "./google/google-client.js";
import { cancelInvitations, createInvitation, isOpen, noContact } from "./invitation-rows.js";
import { sessions, staffInvitations, users } from "./schema.js";
import { saveContact } from "./staff-contacts.js";
import type { Transaction } from "./transaction.js";

type User = Pick<typeof users.$inferSelect, "id" | "status" | "staffRole">;

/** Gives people a role by their Gmail address, before they have ever logged in. */
@Injectable()
export class Invitations {
  constructor(@Inject(DATABASE) private readonly db: Database) {}

  async list(): Promise<InvitationList> {
    const invitations = await this.db
      .select({
        id: staffInvitations.id,
        email: staffInvitations.email,
        role: staffInvitations.role,
        phone: staffInvitations.phone,
        address: staffInvitations.address,
        createdAt: staffInvitations.createdAt,
        expiresAt: staffInvitations.expiresAt,
        expired: sql<boolean>`${staffInvitations.expiresAt} <= now()`,
      })
      .from(staffInvitations)
      .where(isOpen)
      .orderBy(desc(staffInvitations.id));
    return {
      invitations: invitations.map((invitation) => ({
        ...invitation,
        createdAt: invitation.createdAt.toISOString(),
        expiresAt: invitation.expiresAt.toISOString(),
      })),
    };
  }

  async invite(actorId: string, request: InvitationRequest) {
    await this.db.transaction(async (tx) => {
      await requireSuperAdmin(tx, actorId);
      const [open] = await tx
        .select({ id: staffInvitations.id })
        .from(staffInvitations)
        .where(
          and(
            isOpen,
            eq(staffInvitations.email, request.email),
            gt(staffInvitations.expiresAt, sql`now()`),
          ),
        );
      if (open) throw new ApiError("INVITATION_EXISTS");
      await createInvitation(tx, actorId, request);
    });
  }

  async cancel(actorId: string, id: string) {
    await this.db.transaction(async (tx) => {
      await requireSuperAdmin(tx, actorId);
      const cancelled = await cancelInvitations(tx, actorId, eq(staffInvitations.id, id));
      if (cancelled === 0) throw new ApiError("NOT_FOUND");
    });
  }
}

/**
 * Part of a login. The email address decides here and nowhere else, so it must be one that Google
 * itself hands out: for any other address Google does not promise who owns it.
 * Returns the user with the new role, and the cache keys to forget.
 */
export async function acceptInvitation<T extends User>(
  tx: Transaction,
  user: T,
  { email, emailVerified, hostedDomain }: GoogleIdentity,
): Promise<{ user: T; changed: string[] }> {
  const address = email.toLowerCase();
  const ownedByGoogle = address.endsWith("@gmail.com") || hostedDomain !== null;
  // Someone who is staff already keeps the role. An old invitation must not change it silently.
  if (user.staffRole || !emailVerified || !ownedByGoogle) return { user, changed: [] };

  const [accepted] = await tx
    .update(staffInvitations)
    .set({ acceptedAt: sql`now()`, acceptedBy: user.id })
    .where(
      and(isOpen, eq(staffInvitations.email, address), gt(staffInvitations.expiresAt, sql`now()`)),
    )
    .returning();
  if (!accepted) return { user, changed: [] };

  const { id, role: staffRole, phone, address: home } = accepted;
  const [grant] = await tx
    .update(users)
    .set({ staffRole })
    .where(eq(users.id, user.id))
    .returning({ staffRoleGrant: users.staffRoleGrant });
  if (phone) {
    await saveContact(tx, user.id, { phone, address: home });
    await tx.update(staffInvitations).set(noContact).where(eq(staffInvitations.id, id));
  }
  await writeAudit(tx, {
    actorId: user.id,
    action: "staff.invitationAccepted",
    target: { type: "user", id: user.id },
    details: { invitationId: id, email: address, from: null, to: staffRole, ...grant },
  });
  const changed = await endSessions(tx, eq(sessions.userId, user.id), "roleChanged");
  return { user: { ...user, staffRole }, changed };
}
