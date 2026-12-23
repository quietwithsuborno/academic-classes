import type { Permission } from "@academic-classes/contracts/identity";
import { ApiError } from "../../http/api-error.js";
import { readAccount } from "./accounts.js";
import { lockSuperAdmins } from "./super-admin-lock.js";
import type { Transaction } from "./transaction.js";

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
