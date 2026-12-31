import {
  deviceKinds,
  mascots,
  type Permission,
  sessionEndReasons,
  staffRoles,
  userStatuses,
} from "@academic-classes/contracts/identity";
import { type SQL, sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  boolean,
  check,
  customType,
  foreignKey,
  index,
  integer,
  pgSchema,
  primaryKey,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

export const identity = pgSchema("identity");

const bytea = customType<{ data: Buffer }>({ dataType: () => "bytea" });

const id = () => uuid().primaryKey().default(sql`uuidv7()`);
const time = (name: string) => timestamp(name, { withTimezone: true });

/** Only for values written in this file or in contracts, never for input. */
const oneOf = (column: AnyPgColumn, values: readonly string[]): SQL =>
  sql`${column} in (${sql.raw(values.map((value) => `'${value}'`).join(", "))})`;

const isMobile = (column: AnyPgColumn): SQL => sql`${column} ~ '^01[3-9][0-9]{8}$'`;

const identityProviders = ["google"] as const;
const deviceRemovedReasons = ["replaced", "admin"] as const;
// A Super Admin can do everything, so no rows are kept for that role.
const rolesWithDefaults = ["subAdmin", "teacher", "editor"] as const;

/** One account. Name, school and phone number belong to the student profile, not here. */
export const users = identity.table(
  "users",
  {
    id: id(),
    status: text({ enum: userStatuses }).notNull().default("active"),
    /** Empty for everyone who is not staff. */
    staffRole: text("staff_role", { enum: staffRoles }),
    /** The database adds one each time the role changes. A course assignment counts only for the same number. */
    staffRoleGrant: integer("staff_role_grant").notNull().default(0),
    deviceChangesUsed: integer("device_changes_used").notNull().default(0),
    /** Extra device changes a Super Admin granted. */
    deviceChangesExtra: integer("device_changes_extra").notNull().default(0),
    /** The character on the student's dashboard. Empty until chosen. */
    mascot: text({ enum: mascots }),
    createdAt: time("created_at").notNull().defaultNow(),
    updatedAt: time("updated_at").notNull().defaultNow().$onUpdate(() => sql`now()`),
  },
  (table) => [
    index("users_staff_role_idx").on(table.staffRole).where(sql`${table.staffRole} is not null`),
    check("users_status_check", oneOf(table.status, userStatuses)),
    check("users_staff_role_check", oneOf(table.staffRole, staffRoles)),
    check("users_mascot_check", oneOf(table.mascot, mascots)),
    check("users_device_changes_used_check", sql`${table.deviceChangesUsed} >= 0`),
    check("users_device_changes_extra_check", sql`${table.deviceChangesExtra} >= 0`),
  ],
);

/** A Google account that belongs to a user. Replaced ones stay, marked retired. */
export const userIdentities = identity.table(
  "user_identities",
  {
    id: id(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id),
    provider: text({ enum: identityProviders }).notNull(),
    /** Google's permanent id (`sub`). This is what recognises an account. */
    subject: text().notNull(),
    /** For contact and search only. It can change, and two accounts may have the same one. */
    email: text().notNull(),
    emailVerified: boolean("email_verified").notNull(),
    name: text().notNull(),
    pictureUrl: text("picture_url"),
    createdAt: time("created_at").notNull().defaultNow(),
    lastLoginAt: time("last_login_at").notNull().defaultNow(),
    retiredAt: time("retired_at"),
  },
  (table) => [
    // Covers retired rows too, so a replaced Google account can never log in to another user.
    unique("user_identities_provider_subject_key").on(table.provider, table.subject),
    uniqueIndex("user_identities_one_current_idx")
      .on(table.userId, table.provider)
      .where(sql`${table.retiredAt} is null`),
    index("user_identities_email_idx").on(sql`lower(${table.email})`),
    check("user_identities_provider_check", oneOf(table.provider, identityProviders)),
    check("user_identities_subject_check", sql`length(${table.subject}) between 1 and 255`),
  ],
);

/** A browser registered to a user. It stays registered after its session ends. */
export const devices = identity.table(
  "devices",
  {
    id: id(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id),
    /** SHA-256 of the random id kept in the browser. */
    tokenHash: bytea("token_hash").notNull(),
    kind: text({ enum: deviceKinds }).notNull(),
    os: text().notNull(),
    browser: text().notNull(),
    createdAt: time("created_at").notNull().defaultNow(),
    lastUsedAt: time("last_used_at").notNull().defaultNow(),
    removedAt: time("removed_at"),
    removedReason: text("removed_reason", { enum: deviceRemovedReasons }),
  },
  (table) => [
    // Lets sessions point at a device together with its user.
    unique("devices_id_user_id_key").on(table.id, table.userId),
    uniqueIndex("devices_registered_idx")
      .on(table.userId, table.tokenHash)
      .where(sql`${table.removedAt} is null`),
    check("devices_token_hash_check", sql`length(${table.tokenHash}) = 32`),
    check("devices_kind_check", oneOf(table.kind, deviceKinds)),
    check("devices_removed_reason_check", oneOf(table.removedReason, deviceRemovedReasons)),
    check(
      "devices_removed_check",
      sql`(${table.removedAt} is null) = (${table.removedReason} is null)`,
    ),
  ],
);

/** One login. Ended sessions stay as the login history. */
export const sessions = identity.table(
  "sessions",
  {
    id: id(),
    userId: uuid("user_id").notNull(),
    deviceId: uuid("device_id").notNull(),
    /** SHA-256 of the session cookie. The cookie value itself is never stored. */
    tokenHash: bytea("token_hash").notNull(),
    createdAt: time("created_at").notNull().defaultNow(),
    lastUsedAt: time("last_used_at").notNull().defaultNow(),
    expiresAt: time("expires_at").notNull(),
    revokedAt: time("revoked_at"),
    revokedReason: text("revoked_reason", { enum: sessionEndReasons }),
  },
  (table) => [
    unique("sessions_token_hash_key").on(table.tokenHash),
    // Both columns, so a session can never use someone else's device.
    foreignKey({
      name: "sessions_device_fk",
      columns: [table.deviceId, table.userId],
      foreignColumns: [devices.id, devices.userId],
    }),
    uniqueIndex("sessions_one_per_device_idx")
      .on(table.deviceId)
      .where(sql`${table.revokedAt} is null`),
    index("sessions_user_idx").on(table.userId, table.createdAt.desc().nullsFirst()),
    check("sessions_token_hash_check", sql`length(${table.tokenHash}) = 32`),
    check("sessions_revoked_reason_check", oneOf(table.revokedReason, sessionEndReasons)),
    check(
      "sessions_revoked_check",
      sql`(${table.revokedAt} is null) = (${table.revokedReason} is null)`,
    ),
  ],
);

/** What a role can do unless a Super Admin decides otherwise for one person. */
export const rolePermissions = identity.table(
  "role_permissions",
  {
    role: text({ enum: rolesWithDefaults }).notNull(),
    permission: text().$type<Permission>().notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.role, table.permission] }),
    check("role_permissions_role_check", oneOf(table.role, rolesWithDefaults)),
  ],
);

/** Only the differences from the role's defaults, one row for each permission. */
export const userPermissions = identity.table(
  "user_permissions",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id),
    permission: text().$type<Permission>().notNull(),
    allowed: boolean().notNull(),
    updatedAt: time("updated_at").notNull().defaultNow().$onUpdate(() => sql`now()`),
  },
  (table) => [primaryKey({ columns: [table.userId, table.permission] })],
);

/** Gives a role to a Gmail address before that person has logged in. */
export const staffInvitations = identity.table(
  "staff_invitations",
  {
    id: id(),
    /** Lower case. */
    email: text().notNull(),
    role: text({ enum: staffRoles }).notNull(),
    /** Goes to staff_contacts when the person accepts. Empty after that, after a cancellation, and when the server command invited. */
    phone: text(),
    address: text(),
    /** Empty when the server command for the first Super Admin created it. */
    invitedBy: uuid("invited_by").references(() => users.id),
    createdAt: time("created_at").notNull().defaultNow(),
    expiresAt: time("expires_at").notNull(),
    acceptedAt: time("accepted_at"),
    acceptedBy: uuid("accepted_by").references(() => users.id),
    cancelledAt: time("cancelled_at"),
  },
  (table) => [
    uniqueIndex("staff_invitations_open_idx")
      .on(table.email)
      .where(sql`${table.acceptedAt} is null and ${table.cancelledAt} is null`),
    check("staff_invitations_email_check", sql`${table.email} = lower(${table.email})`),
    check("staff_invitations_phone_check", isMobile(table.phone)),
    check("staff_invitations_address_check", sql`length(${table.address}) between 1 and 300`),
    check("staff_invitations_role_check", oneOf(table.role, staffRoles)),
    check(
      "staff_invitations_accepted_check",
      sql`(${table.acceptedAt} is null) = (${table.acceptedBy} is null)`,
    ),
    check(
      "staff_invitations_one_end_check",
      sql`${table.acceptedAt} is null or ${table.cancelledAt} is null`,
    ),
  ],
);

/** How to reach a staff member. Removed when the person leaves the staff. */
export const staffContacts = identity.table(
  "staff_contacts",
  {
    userId: uuid("user_id")
      .primaryKey()
      .references(() => users.id),
    /** Eleven digits, without +88. */
    phone: text().notNull(),
    address: text(),
    updatedAt: time("updated_at").notNull().defaultNow().$onUpdate(() => sql`now()`),
  },
  (table) => [
    check("staff_contacts_phone_check", isMobile(table.phone)),
    check("staff_contacts_address_check", sql`length(${table.address}) between 1 and 300`),
  ],
);

/** The numbers a Super Admin can change. Always exactly one row. */
export const settings = identity.table(
  "settings",
  {
    id: boolean().primaryKey().default(true),
    deviceLimit: integer("device_limit").notNull().default(2),
    deviceChangeLimit: integer("device_change_limit").notNull().default(2),
    sessionIdleDays: integer("session_idle_days").notNull().default(30),
    staffSessionIdleDays: integer("staff_session_idle_days").notNull().default(7),
    invitationDays: integer("invitation_days").notNull().default(14),
  },
  (table) => [
    check("settings_one_row_check", sql`${table.id}`),
    check("settings_device_limit_check", sql`${table.deviceLimit} >= 1`),
    check("settings_device_change_limit_check", sql`${table.deviceChangeLimit} >= 0`),
    check("settings_session_idle_days_check", sql`${table.sessionIdleDays} >= 1`),
    check("settings_staff_session_idle_days_check", sql`${table.staffSessionIdleDays} >= 1`),
    check("settings_invitation_days_check", sql`${table.invitationDays} >= 1`),
  ],
);
