import { canHold, permissions } from "@academic-classes/contracts/identity";
import type { StaffDetails } from "@academic-classes/contracts/staff";
import type { Database } from "@academic-classes/db";
import { eq } from "drizzle-orm";
import { readAccount } from "./accounts.js";
import { userPermissions } from "./schema.js";

/** Every permission the role of this person can have. Empty for people who are not staff. */
export async function permissionSettingsOf(
  db: Pick<Database, "select">,
  userId: string,
): Promise<StaffDetails["permissions"]> {
  const [account, exceptions] = await Promise.all([
    readAccount(db, userId),
    db.select().from(userPermissions).where(eq(userPermissions.userId, userId)),
  ]);
  const role = account?.staffRole;
  if (!role) return [];
  const allowed = new Set(account.permissions);
  const settingOf = (name: string) => {
    const exception = exceptions.find(({ permission }) => permission === name);
    if (!exception) return "default";
    return exception.allowed ? "on" : "off";
  };
  return permissions
    .filter((name) => canHold(role, name))
    .map((name) => ({ name, setting: settingOf(name), allowed: allowed.has(name) }));
}
