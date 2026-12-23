import { and, eq } from "drizzle-orm";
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
