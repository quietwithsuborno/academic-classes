import type { Database, Transaction } from "@academic-classes/db";
import { eq } from "drizzle-orm";
import { courses, grades } from "./schema.js";

// The class of a course. Learning changes it, because the subjects have to change with it.

/** The Question Bank class of a course, and since when students know the course. */
export async function findCourseClass(db: Pick<Database, "select">, courseId: string) {
  const [row] = await db
    .select({ qbClassId: grades.qbClassId, firstPublishedAt: courses.firstPublishedAt })
    .from(courses)
    .innerJoin(grades, eq(grades.id, courses.gradeId))
    .where(eq(courses.id, courseId));
  return row;
}

/** The Question Bank class behind a class of the site. */
export async function findGradeClass(db: Pick<Database, "select">, gradeId: string) {
  const [row] = await db
    .select({ qbClassId: grades.qbClassId })
    .from(grades)
    .where(eq(grades.id, gradeId));
  return row?.qbClassId;
}

/** Call it with a course from lockCourse(), and write the audit log. Gives the new version. */
export async function changeGrade(
  tx: Transaction,
  course: { id: string; version: number },
  gradeId: string,
): Promise<number> {
  const version = course.version + 1;
  await tx.update(courses).set({ gradeId, version }).where(eq(courses.id, course.id));
  return version;
}
