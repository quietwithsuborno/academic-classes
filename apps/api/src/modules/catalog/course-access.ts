import type { Database, Transaction } from "@academic-classes/db";
import { and, eq, ne, sql } from "drizzle-orm";
import { ApiError } from "../../http/api-error.js";
import type { SignedInUser } from "../../http/authenticator.js";
import { findTeachers } from "../identity/index.js";
import { courses, courseTeachers } from "./schema.js";

export type CourseAccess = "manage" | "teach";

/**
 * The courses this person may open, as a condition on the courses table. With only
 * "catalog.editOwnCourse" these are the assigned ones, read from the database each time, so
 * taking someone off a course works at once.
 */
export async function openCourses(db: Pick<Database, "select">, user: SignedInUser) {
  if (user.permissions.has("catalog.manageCourses")) return { access: "manage" as const };

  const [teacher] = user.permissions.has("catalog.editOwnCourse")
    ? await findTeachers(db, [user.id])
    : [];
  if (!teacher) return { access: "teach" as const, only: sql`false` };
  const assigned = db
    .select({ one: sql`1` })
    .from(courseTeachers)
    .where(
      and(
        eq(courseTeachers.courseId, courses.id),
        eq(courseTeachers.userId, teacher.id),
        eq(courseTeachers.roleGrant, teacher.roleGrant),
      ),
    );
  return {
    access: "teach" as const,
    only: and(ne(courses.status, "discarded"), sql`exists ${assigned}`),
  };
}

/** Says "not found" too when the course belongs to someone else: nobody learns that it exists. */
export async function courseAccess(
  db: Pick<Database, "select">,
  user: SignedInUser,
  courseId: string,
): Promise<CourseAccess> {
  const { access, only } = await openCourses(db, user);
  const [course] = await db
    .select({ id: courses.id })
    .from(courses)
    .where(and(eq(courses.id, courseId), only));
  if (!course) throw new ApiError("NOT_FOUND");
  return access;
}

export async function discardedCourseIds(db: Pick<Database, "select">): Promise<string[]> {
  const rows = await db
    .select({ id: courses.id })
    .from(courses)
    .where(eq(courses.status, "discarded"));
  return rows.map(({ id }) => id);
}

/** Changes to one course wait for each other. Read what depends on the course only after this. */
export async function lockCourse(tx: Transaction, id: string) {
  const [course] = await tx.select().from(courses).where(eq(courses.id, id)).for("update");
  if (!course) throw new ApiError("NOT_FOUND");
  return course;
}
