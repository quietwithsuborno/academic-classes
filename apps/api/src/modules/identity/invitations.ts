import type { InvitationList, InvitationRequest } from "@academic-classes/contracts/staff";
import type { Database } from "@academic-classes/db";
import { Inject, Injectable } from "@nestjs/common";
import { and, desc, eq, gt, isNull, or, type SQL, sql } from "drizzle-orm";
import { ApiError } from "../../http/api-error.js";
import { writeAudit } from "../../infrastructure/audit.js";
import { DATABASE } from "../../infrastructure/database.module.js";
import { lockSuperAdmins, requireSuperAdmin } from "./admin-rights.js";
import { endSessions } from "./end-sessions.js";
import type { GoogleIdentity } from "./google/google-client.js";
import { sessions, settings, staffInvitations, userIdentities, users } from "./schema.js";
import type { Transaction } from "./transaction.js";

type User = Pick<typeof users.$inferSelect, "id" | "status" | "staffRole">;

const isOpen = and(isNull(staffInvitations.acceptedAt), isNull(staffInvitations.cancelledAt));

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

  async invite(actorId: string, { email, role }: InvitationRequest) {
    await this.db.transaction(async (tx) => {
      await requireSuperAdmin(tx, actorId);
      const [open] = await tx
        .select({ id: staffInvitations.id })
        .from(staffInvitations)
        .where(
          and(isOpen, eq(staffInvitations.email, email), gt(staffInvitations.expiresAt, sql`now()`)),
        );
      if (open) throw new ApiError("INVITATION_EXISTS");
      await createInvitation(tx, actorId, email, role);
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

async function createInvitation(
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

  const { id, role: staffRole } = accepted;
  const [grant] = await tx
    .update(users)
    .set({ staffRole })
    .where(eq(users.id, user.id))
    .returning({ staffRoleGrant: users.staffRoleGrant });
  await writeAudit(tx, {
    actorId: user.id,
    action: "staff.invitationAccepted",
    target: { type: "user", id: user.id },
    details: { invitationId: id, email: address, from: null, to: staffRole, ...grant },
  });
  const changed = await endSessions(tx, eq(sessions.userId, user.id), "roleChanged");
  return { user: { ...user, staffRole }, changed };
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
