import { sql } from "drizzle-orm";
import { index, jsonb, pgSchema, text, timestamp, uuid } from "drizzle-orm/pg-core";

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
