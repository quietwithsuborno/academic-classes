import { sql } from "drizzle-orm";
import {
  check,
  customType,
  index,
  integer,
  jsonb,
  pgSchema,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";

// Tables shared by every module. Each module's own tables live in that module's PostgreSQL schema.
export const platform = pgSchema("platform");

/**
 * Who did what, when and why. Rows can only be added: the app role may not change or delete them.
 * Write the row in the same transaction as the action, so one never exists without the other.
 */
export const auditLog = platform.table(
  "audit_log",
  {
    id: uuid().primaryKey().default(sql`uuidv7()`),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull().defaultNow(),
    /** Empty when a server command or a background job did it. */
    actorId: uuid("actor_id"),
    action: text().notNull(),
    targetType: text("target_type").notNull(),
    targetId: text("target_id").notNull(),
    reason: text(),
    details: jsonb().$type<Record<string, unknown>>().notNull().default({}),
  },
  (table) => [
    index("audit_log_target_idx").on(table.targetType, table.targetId, table.occurredAt.desc().nullsFirst()),
    index("audit_log_actor_idx").on(table.actorId, table.occurredAt.desc().nullsFirst()),
  ],
);

/** Text an Admin writes. Bangla is required, English is optional. */
export type LocalizedText = { bn: string; en?: string };

/**
 * The database checks the shape too, with the domain platform.localized_text.
 * drizzle-kit writes the name with wrong quotes: change "platform.localized_text" to
 * "platform"."localized_text" in each generated migration.
 */
export const localizedText = customType<{ data: LocalizedText; driverData: unknown }>({
  dataType: () => "platform.localized_text",
  toDriver: (value) => JSON.stringify(value),
});

export const filePurposes = ["courseImage", "gradeIcon", "mentorPhoto", "banner"] as const;
export type FilePurpose = (typeof filePurposes)[number];

/**
 * Uploaded images. Other tables point at (id, usable_as), so only a file that is in use and was
 * uploaded for that purpose fits. This is the only table another module's foreign key may reach.
 */
export const files = platform.table(
  "files",
  {
    id: uuid().primaryKey().default(sql`uuidv7()`),
    purpose: text({ enum: filePurposes }).notNull(),
    /** Made by the server. The name of the uploaded file is never used. */
    objectKey: text("object_key").notNull(),
    status: text({ enum: ["pending", "ready", "used", "deleting"] }).notNull().default("pending"),
    uploadedBy: uuid("uploaded_by").notNull(),
    /** What the server measured, not what the browser said. Empty until then. */
    contentType: text("content_type", { enum: ["image/jpeg", "image/png", "image/webp"] }),
    byteSize: integer("byte_size"),
    width: integer(),
    height: integer(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    readyAt: timestamp("ready_at", { withTimezone: true }),
    /** When a page stopped using it. It stays a day longer, for pages still in a cache. */
    deletingAt: timestamp("deleting_at", { withTimezone: true }),
    usableAs: text("usable_as").generatedAlwaysAs(sql`case when status = 'used' then purpose end`),
  },
  (table) => [
    unique("files_object_key_key").on(table.objectKey),
    unique("files_id_usable_as_key").on(table.id, table.usableAs),
    index("files_cleanup_idx").on(table.status, table.createdAt).where(sql`${table.status} <> 'used'`),
    check(
      "files_purpose_check",
      sql`${table.purpose} in ('courseImage', 'gradeIcon', 'mentorPhoto', 'banner')`,
    ),
    check("files_status_check", sql`${table.status} in ('pending', 'ready', 'used', 'deleting')`),
    check(
      "files_content_type_check",
      sql`${table.contentType} in ('image/jpeg', 'image/png', 'image/webp')`,
    ),
    check("files_byte_size_check", sql`${table.byteSize} > 0`),
    check("files_width_check", sql`${table.width} > 0`),
    check("files_height_check", sql`${table.height} > 0`),
    check(
      "files_deleting_check",
      sql`(${table.status} = 'deleting') = (${table.deletingAt} is not null)`,
    ),
    check(
      "files_checked_check",
      sql`${table.status} not in ('ready', 'used') or num_nonnulls(${table.readyAt}, ${table.contentType}, ${table.byteSize}, ${table.width}, ${table.height}) = 5`,
    ),
  ],
);
