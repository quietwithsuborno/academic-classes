import { sql } from "drizzle-orm";
import { boolean, date, pgSchema, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { outboxTable } from "../../infrastructure/outbox.js";

// Only for queries. The tables themselves, with all their rules, are in migrations/enrollment.

export const enrollment = pgSchema("enrollment");

const id = () => uuid().primaryKey().default(sql`uuidv7()`);
const time = (name: string) => timestamp(name, { withTimezone: true });

export const enrollments = enrollment.table("enrollments", {
  id: id(),
  studentId: uuid("student_id").notNull(),
  courseId: uuid("course_id").notNull(),
});

/** One reason why a student has a course. A course is open while one of them holds. */
export const grants = enrollment.table("grants", {
  id: id(),
  enrollmentId: uuid("enrollment_id")
    .notNull()
    .references(() => enrollments.id),
  source: text({ enum: ["purchase", "free", "restored"] }).notNull(),
  orderItemId: uuid("order_item_id"),
  wasActive: boolean("was_active").notNull().default(true),
  startsAt: time("starts_at").notNull().defaultNow(),
  // What was promised at the time of buying.
  endsOn: date("ends_on"),
  afterEnd: text("after_end", { enum: ["always", "untilDate", "none"] }),
  visibleUntil: date("visible_until"),
  /** The last day of access, in Dhaka. Empty: for ever. The database works it out. */
  lastDay: date("last_day").generatedAlwaysAs(sql``),
  revokedAt: time("revoked_at"),
  revokeReason: text("revoke_reason"),
});

export const outbox = outboxTable(enrollment, ["CourseAccessGranted", "CourseAccessRevoked"]);
