import type { Permission } from "@academic-classes/contracts/identity";
import { and, eq } from "drizzle-orm";
import { ApiError } from "../../http/api-error.js";
import { readAccount } from "./accounts.js";
import { users } from "./schema.js";
import type { Transaction } from "./transaction.js";

/**
 * Every change to a user starts here. The lock makes such changes wait for each other, so two
 * Super Admins cannot remove each other at the same moment. Always locked first and in the same
 * order, or two changes could wait for each other forever.
 */
export async function lockSuperAdmins(tx: Transaction): Promise<string[]> {
  const rows = await tx
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.staffRole, "superAdmin"), eq(users.status, "active")))
    .orderBy(users.id)
    .for("update");
  return rows.map(({ id }) => id);
}

// The guard on the route may have used an answer that is up to a minute old. These two read the
// database again, because what follows cannot simply be undone.

export async function requireSuperAdmin(tx: Transaction, actorId: string): Promise<string[]> {
  const superAdmins = await lockSuperAdmins(tx);
  if (!superAdmins.includes(actorId)) throw new ApiError("FORBIDDEN");
  return superAdmins;
}

export async function requirePermission(
  tx: Transaction,
  actorId: string,
  permission: Permission,
): Promise<string[]> {
  const superAdmins = await lockSuperAdmins(tx);
  const actor = await readAccount(tx, actorId);
  if (actor?.status !== "active" || !actor.permissions.includes(permission)) {
    throw new ApiError("FORBIDDEN");
  }
  return superAdmins;
}
