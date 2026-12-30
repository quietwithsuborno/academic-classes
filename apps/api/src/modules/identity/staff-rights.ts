import type { Permission } from "@academic-classes/contracts/identity";
import type { Database, Transaction } from "@academic-classes/db";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { ApiError } from "../../http/api-error.js";
import { type Account, readAccount } from "./accounts.js";
import { userIdentities, users } from "./schema.js";

// What other modules ask about staff. Everything here reads the database, not the cache.

/**
 * Checks a permission again, in the transaction of the change itself. The route has checked it
 * already, but its answer may be up to a minute old. Until the transaction ends nobody can take
 * the role or the permission away. Call it before locking anything else.
 */
export async function authorize(tx: Transaction, userId: string, permission: Permission) {
  const account = await lockAccount(tx, userId);
  if (!account?.permissions.includes(permission)) throw new ApiError("FORBIDDEN");
}

/** The same for what only a Super Admin may do. */
export async function authorizeSuperAdmin(tx: Transaction, userId: string) {
  const account = await lockAccount(tx, userId);
  if (account?.staffRole !== "superAdmin") throw new ApiError("FORBIDDEN");
}

/** For what everyone may do with their own things. Until the transaction ends nobody can suspend them. */
export async function requireActiveUser(tx: Transaction, userId: string) {
  const [user] = await tx
    .select({ status: users.status })
    .from(users)
    .where(eq(users.id, userId))
    .for("share");
  if (user?.status !== "active") throw new ApiError("FORBIDDEN");
}

async function lockAccount(tx: Transaction, userId: string): Promise<Account | undefined> {
  // First the lock, then a new query: only that one sees what we may have waited for.
  await tx.select({ id: users.id }).from(users).where(eq(users.id, userId)).for("share");
  const account = await readAccount(tx, userId);
  return account?.status === "active" ? account : undefined;
}

/**
 * The people among these ids who are Teachers now, also when their account is suspended. Without
 * ids: all of them.
 */
export function findTeachers(db: Pick<Database, "select">, ids?: string[]) {
  return db
    .select({
      id: users.id,
      status: users.status,
      name: userIdentities.name,
      email: userIdentities.email,
      avatarUrl: userIdentities.pictureUrl,
      /** Goes up when the role changes. An assignment counts only for the number it was made with. */
      roleGrant: users.staffRoleGrant,
    })
    .from(users)
    .innerJoin(
      userIdentities,
      and(eq(userIdentities.userId, users.id), isNull(userIdentities.retiredAt)),
    )
    .where(and(ids && inArray(users.id, ids), eq(users.staffRole, "teacher")));
}
