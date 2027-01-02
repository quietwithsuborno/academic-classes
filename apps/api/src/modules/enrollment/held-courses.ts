import type { Database } from "@academic-classes/db";
import { and, desc, eq, inArray, max, min, sql } from "drizzle-orm";
import { holdsNow } from "./course-access.js";
import { enrollments, grants } from "./schema.js";

/**
 * The courses these students have or had, the newest first. Also the ones that have ended, so
 * nobody wonders where a course went.
 */
export async function heldCourses(db: Pick<Database, "select">, studentIds: string[]) {
  const since = min(grants.startsAt).mapWith(grants.startsAt);
  const rows = await db
    .select({
      studentId: enrollments.studentId,
      courseId: enrollments.courseId,
      since,
      isOpen: sql<boolean>`bool_or(${holdsNow})`,
      // One without a last day wins over the ones with.
      lastDay: sql<string | null>`case when bool_or(${holdsNow} and ${grants.lastDay} is null)
        then null else ${max(grants.lastDay)} end`,
    })
    .from(enrollments)
    .innerJoin(grants, eq(grants.enrollmentId, enrollments.id))
    .where(and(inArray(enrollments.studentId, studentIds), grants.wasActive))
    .groupBy(enrollments.studentId, enrollments.courseId)
    .orderBy(desc(since), desc(enrollments.courseId));
  return rows.map((row) => ({ ...row, since: row.since?.toISOString() ?? "" }));
}
