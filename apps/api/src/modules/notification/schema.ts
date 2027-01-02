import { sql } from "drizzle-orm";
import { jsonb, pgSchema, text, timestamp, uuid } from "drizzle-orm/pg-core";

// Only for queries. The table itself is in migrations/notification.

export const notification = pgSchema("notification");

export const notifications = notification.table("notifications", {
  id: uuid().primaryKey().default(sql`uuidv7()`),
  userId: uuid("user_id").notNull(),
  kind: text({ enum: ["courseOpened", "courseClosed", "proofRejected"] }).notNull(),
  /** What it is about. The same news about the same thing comes once. */
  sourceId: uuid("source_id").notNull(),
  data: jsonb().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  readAt: timestamp("read_at", { withTimezone: true }),
});
