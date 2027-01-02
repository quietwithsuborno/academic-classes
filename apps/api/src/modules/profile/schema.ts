import { sql } from "drizzle-orm";
import { pgSchema, timestamp, uuid } from "drizzle-orm/pg-core";

export const profile = pgSchema("profile");

/** What a student says about themselves. No row: nothing yet. */
export const studentProfiles = profile.table("student_profiles", {
  /** Id of a user of Identity. */
  userId: uuid("user_id").primaryKey(),
  /** Id of a class of Catalog, as the student chose it. Courses say nothing about it. */
  gradeId: uuid("grade_id").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => sql`now()`),
});
