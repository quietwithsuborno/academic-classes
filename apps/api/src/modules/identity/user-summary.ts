import { and, eq, isNull } from "drizzle-orm";
import { userIdentities, users } from "./schema.js";

// The part of a user that every list of people shows.

export const currentIdentity = and(
  eq(userIdentities.userId, users.id),
  isNull(userIdentities.retiredAt),
);
export const summaryColumns = {
  id: users.id,
  name: userIdentities.name,
  email: userIdentities.email,
  avatarUrl: userIdentities.pictureUrl,
  status: users.status,
  staffRole: users.staffRole,
  createdAt: users.createdAt,
  lastLoginAt: userIdentities.lastLoginAt,
};

export const toText = <T extends { createdAt: Date; lastLoginAt: Date }>(row: T) => ({
  ...row,
  createdAt: row.createdAt.toISOString(),
  lastLoginAt: row.lastLoginAt.toISOString(),
});
