import { canHold, type Permission } from "@academic-classes/contracts/identity";
import type {
  DeviceChangesRequest,
  PermissionRequest,
  StaffContact,
  StaffRoleRequest,
} from "@academic-classes/contracts/staff";
import type { Database } from "@academic-classes/db";
import { Inject, Injectable } from "@nestjs/common";
import { and, desc, eq, inArray, isNull, notInArray, or, sql } from "drizzle-orm";
import { ApiError } from "../../http/api-error.js";
import { writeAudit } from "../../infrastructure/audit.js";
import { DATABASE } from "../../infrastructure/database.module.js";
import { accountKey } from "./accounts.js";
import { requirePermission, requireSuperAdmin } from "./admin-rights.js";
import { endSessions } from "./end-sessions.js";
import { IdentityCache } from "./identity-cache.js";
import { cancelInvitations } from "./invitation-rows.js";
import {
  devices,
  rolePermissions,
  sessions,
  settings,
  staffContacts,
  staffInvitations,
  userIdentities,
  userPermissions,
  users,
} from "./schema.js";
import { saveContact } from "./staff-contacts.js";
import type { Transaction } from "./transaction.js";

const notStaff = () => ApiError.invalid("id");

/** What an admin can change about a user. Every change is in the audit log. */
@Injectable()
export class UserAdmin {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    private readonly cache: IdentityCache,
  ) {}

  /** `actorId` needs "identity.manageUsers". Only a Super Admin can do this to staff. */
  async setSuspended(actorId: string, userId: string, suspended: boolean, reason: string) {
    await this.change(userId, async (tx) => {
      const superAdmins = await requirePermission(tx, actorId, "identity.manageUsers");
      const user = await this.lockUser(tx, userId);
      if (user.staffRole && !superAdmins.includes(actorId)) throw new ApiError("FORBIDDEN");

      const status = suspended ? "suspended" : "active";
      if (user.status === status) return [];
      if (suspended) this.keepOneSuperAdmin(superAdmins, userId);

      await tx.update(users).set({ status }).where(eq(users.id, userId));
      await writeAudit(tx, {
        actorId,
        action: suspended ? "user.suspended" : "user.unsuspended",
        target: { type: "user", id: userId },
        reason,
        details: { from: user.status, to: status },
      });
      if (!suspended) return [];
      await this.cancelInvitationsOf(tx, actorId, userId);
      return endSessions(tx, eq(sessions.userId, userId), "suspended");
    });
  }

  /** The person has to log in again. Extra permissions from the old role do not stay. */
  async setStaffRole(actorId: string, userId: string, { role, contact }: StaffRoleRequest) {
    await this.change(userId, async (tx) => {
      const superAdmins = await requireSuperAdmin(tx, actorId);
      const user = await this.lockUser(tx, userId);
      const becomesStaff = role !== null && !user.staffRole;
      if (becomesStaff !== (contact !== undefined)) throw ApiError.invalid("contact");
      if (user.staffRole === role) return [];
      if (user.staffRole === "superAdmin") this.keepOneSuperAdmin(superAdmins, userId);

      const [changed] = await tx
        .update(users)
        .set({ staffRole: role })
        .where(eq(users.id, userId))
        .returning({ staffRoleGrant: users.staffRoleGrant });
      await tx.delete(userPermissions).where(eq(userPermissions.userId, userId));
      if (contact) await saveContact(tx, userId, contact);
      if (role === null) await tx.delete(staffContacts).where(eq(staffContacts.userId, userId));
      await writeAudit(tx, {
        actorId,
        action: "user.roleChanged",
        target: { type: "user", id: userId },
        // The new number shows which course assignments ended here.
        details: { from: user.staffRole, to: role, ...changed },
      });
      await this.cancelInvitationsOf(tx, actorId, userId);
      const ended = await endSessions(tx, eq(sessions.userId, userId), "roleChanged");
      if (role === null) await this.keepAllowedDevices(tx, userId);
      return ended;
    });
  }

  /** The log says what changed, not the number or the address: nothing is ever removed from it. */
  async setContact(actorId: string, userId: string, contact: StaffContact) {
    await this.db.transaction(async (tx) => {
      await requireSuperAdmin(tx, actorId);
      const { staffRole } = await this.lockUser(tx, userId);
      if (!staffRole) throw notStaff();
      const fields = await saveContact(tx, userId, contact);
      if (fields.length === 0) return;
      await writeAudit(tx, {
        actorId,
        action: "user.contactChanged",
        target: { type: "user", id: userId },
        details: { fields },
      });
    });
  }

  async setPermission(
    actorId: string,
    userId: string,
    permission: Permission,
    setting: PermissionRequest["setting"],
  ) {
    await this.change(userId, async (tx) => {
      await requireSuperAdmin(tx, actorId);
      const { staffRole: role } = await this.lockUser(tx, userId);
      // A Super Admin has every permission, always.
      if (!role || role === "superAdmin" || !canHold(role, permission)) throw notStaff();

      const own = and(
        eq(userPermissions.userId, userId),
        eq(userPermissions.permission, permission),
      );
      const [byRole] = await tx
        .select()
        .from(rolePermissions)
        .where(and(eq(rolePermissions.role, role), eq(rolePermissions.permission, permission)));
      const [exception] = await tx.select().from(userPermissions).where(own);

      const usual = byRole !== undefined;
      const from = exception?.allowed ?? usual;
      const to = setting === "default" ? usual : setting === "on";
      if (from === to) return [];

      // Only differences from the role are kept.
      await tx.delete(userPermissions).where(own);
      if (to !== usual) await tx.insert(userPermissions).values({ userId, permission, allowed: to });
      await writeAudit(tx, {
        actorId,
        action: "user.permissionChanged",
        target: { type: "user", id: userId },
        details: { permission, from, to },
      });
      return [];
    });
  }

  /** `actorId` needs "identity.manageUsers". Not for staff: they have no device limit. */
  async grantDeviceChanges(
    actorId: string,
    userId: string,
    { count, reason }: DeviceChangesRequest,
  ) {
    await this.change(userId, async (tx) => {
      await requirePermission(tx, actorId, "identity.manageUsers");
      const { staffRole, deviceChangesExtra: from } = await this.lockUser(tx, userId);
      if (staffRole) throw ApiError.invalid("id");
      const to = from + count;
      await tx.update(users).set({ deviceChangesExtra: to }).where(eq(users.id, userId));
      await writeAudit(tx, {
        actorId,
        action: "user.deviceChangesGranted",
        target: { type: "user", id: userId },
        reason,
        details: { from, to },
      });
      return [];
    });
  }

  /** `run` returns the sessions that ended, as cache keys. */
  private async change(userId: string, run: (tx: Transaction) => Promise<string[]>) {
    const ended = await this.db.transaction(run);
    await this.cache.forget(accountKey(userId), ...ended);
  }

  private async lockUser(tx: Transaction, userId: string) {
    const [user] = await tx.select().from(users).where(eq(users.id, userId)).for("update");
    if (!user) throw new ApiError("NOT_FOUND");
    return user;
  }

  private keepOneSuperAdmin(superAdmins: string[], leaving: string) {
    if (superAdmins.length === 1 && superAdmins[0] === leaving) {
      throw new ApiError("LAST_SUPER_ADMIN");
    }
  }

  /**
   * An open invitation could undo the change later: one to this person would give a role again at
   * the next login, and one this person sent could let a second account in.
   */
  private async cancelInvitationsOf(tx: Transaction, actorId: string, userId: string) {
    const addresses = tx
      .select({ email: sql`lower(${userIdentities.email})` })
      .from(userIdentities)
      .where(and(eq(userIdentities.userId, userId), isNull(userIdentities.retiredAt)));
    const which = or(
      eq(staffInvitations.invitedBy, userId),
      inArray(staffInvitations.email, addresses),
    );
    if (which) await cancelInvitations(tx, actorId, which);
  }

  /** Staff have no device limit, everyone else does. The last used devices stay registered. */
  private async keepAllowedDevices(tx: Transaction, userId: string) {
    const [numbers] = await tx.select().from(settings);
    if (!numbers) throw new Error("identity.settings is empty");
    const registered = and(eq(devices.userId, userId), isNull(devices.removedAt));
    const kept = tx
      .select({ id: devices.id })
      .from(devices)
      .where(registered)
      .orderBy(desc(devices.lastUsedAt), desc(devices.id))
      .limit(numbers.deviceLimit);
    await tx
      .update(devices)
      .set({ removedAt: sql`now()`, removedReason: "admin" })
      .where(and(registered, notInArray(devices.id, kept)));
  }
}
