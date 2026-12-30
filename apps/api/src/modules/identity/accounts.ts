import {
  type Mascot,
  mascotSchema,
  type Permission,
  permissionSchema,
  permissions,
  type StaffRole,
  staffRoleSchema,
} from "@academic-classes/contracts/identity";
import type { Database } from "@academic-classes/db";
import { Inject, Injectable } from "@nestjs/common";
import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { DATABASE } from "../../infrastructure/database.module.js";
import { IdentityCache } from "./identity-cache.js";
import { rolePermissions, userIdentities, userPermissions, users } from "./schema.js";

const accountSchema = z.object({
  id: z.string(),
  status: z.enum(users.status.enumValues),
  staffRole: staffRoleSchema.nullable(),
  permissions: z.array(permissionSchema),
  name: z.string(),
  email: z.string(),
  avatarUrl: z.string().nullable(),
  mascot: mascotSchema.nullable(),
});
export type Account = z.infer<typeof accountSchema>;

export const accountKey = (userId: string) => `account:${userId}`;

/** Who a user is and what they may do. */
@Injectable()
export class Accounts {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    private readonly cache: IdentityCache,
  ) {}

  find(userId: string): Promise<Account | undefined> {
    return this.cache.read(accountKey(userId), accountSchema, () => readAccount(this.db, userId));
  }

  async chooseMascot(userId: string, mascot: Mascot) {
    await this.db.update(users).set({ mascot }).where(eq(users.id, userId));
    await this.cache.forget(accountKey(userId));
  }
}

/** Reads the database itself, not the cache. */
export async function readAccount(
  db: Pick<Database, "select">,
  userId: string,
): Promise<Account | undefined> {
  const [account] = await db
    .select({
      id: users.id,
      status: users.status,
      staffRole: users.staffRole,
      name: userIdentities.name,
      email: userIdentities.email,
      avatarUrl: userIdentities.pictureUrl,
      mascot: users.mascot,
    })
    .from(users)
    .innerJoin(
      userIdentities,
      and(eq(userIdentities.userId, users.id), isNull(userIdentities.retiredAt)),
    )
    .where(eq(users.id, userId));
  if (!account) return undefined;
  return { ...account, permissions: await readPermissions(db, userId, account.staffRole) };
}

/** The role's defaults, changed by what a Super Admin decided for this one person. */
async function readPermissions(
  db: Pick<Database, "select">,
  userId: string,
  role: StaffRole | null,
): Promise<Permission[]> {
  if (!role) return [];
  if (role === "superAdmin") return [...permissions];

  // One after the other: a transaction has only one connection.
  const defaults = await db.select().from(rolePermissions).where(eq(rolePermissions.role, role));
  const changes = await db.select().from(userPermissions).where(eq(userPermissions.userId, userId));
  const granted = new Set(defaults.map(({ permission }) => permission));
  for (const { permission, allowed } of changes) {
    if (allowed) granted.add(permission);
    else granted.delete(permission);
  }
  // From the list in code, so a name only the database knows gives nothing.
  return permissions.filter((permission) => granted.has(permission));
}
