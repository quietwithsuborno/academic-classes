import type { DevicesResponse } from "@academic-classes/contracts/identity";
import type { Database } from "@academic-classes/db";
import { Inject, Injectable } from "@nestjs/common";
import { and, desc, eq, isNull } from "drizzle-orm";
import { DATABASE } from "../../infrastructure/database.module.js";
import { devices, settings, users } from "./schema.js";

/** How often a person may replace a device in total, and how often is left. */
export function countChanges(
  user: Pick<typeof users.$inferSelect, "deviceChangesUsed" | "deviceChangesExtra">,
  { deviceChangeLimit }: Pick<typeof settings.$inferSelect, "deviceChangeLimit">,
) {
  const limit = deviceChangeLimit + user.deviceChangesExtra;
  // A Super Admin can lower the limit after someone has used more.
  return { limit, left: Math.max(0, limit - user.deviceChangesUsed) };
}

@Injectable()
export class RegisteredDevices {
  constructor(@Inject(DATABASE) private readonly db: Database) {}

  async list(userId: string, currentDeviceId?: string): Promise<DevicesResponse> {
    const [[account], registered] = await Promise.all([
      this.db.select().from(users).innerJoin(settings, eq(settings.id, true)).where(eq(users.id, userId)),
      this.db
        .select()
        .from(devices)
        .where(and(eq(devices.userId, userId), isNull(devices.removedAt)))
        .orderBy(desc(devices.lastUsedAt), desc(devices.id)),
    ]);
    if (!account) throw new Error("The user does not exist");
    return {
      devices: registered.map(({ id, kind, os, browser, lastUsedAt }) => ({
        id,
        kind,
        os,
        browser,
        lastUsedAt: lastUsedAt.toISOString(),
        current: id === currentDeviceId,
      })),
      // Staff can use any number of devices.
      changes: account.users.staffRole ? null : countChanges(account.users, account.settings),
    };
  }
}
