import type { Permission } from "@academic-classes/contracts/identity";
import type { Transaction } from "@academic-classes/db";
import { eq } from "drizzle-orm";
import { ApiError } from "../../http/api-error.js";
import type { SignedInUser } from "../../http/authenticator.js";
import { courseAccess, findCourseClass, lockCourse } from "../catalog/index.js";
import { authorize } from "../identity/index.js";
import { courseOutlines } from "./schema.js";

type Allowed = {
  /** Only these count, read from the database. Left out: what an assigned Teacher may do too. */
  permissions?: Permission[];
  /** Left out: only a draft. */
  statuses?: ("draft" | "published" | "archived")[];
};

/**
 * Locks a course for a change to its syllabus. All changes to one course wait for each other here,
 * so nothing below needs a lock of its own.
 */
export async function openCourse(
  tx: Transaction,
  user: SignedInUser,
  courseId: string,
  { permissions = [], statuses = ["draft"] }: Allowed = {},
) {
  for (const permission of permissions) await authorize(tx, user.id, permission);
  const course = await lockCourse(tx, courseId);
  // After the lock: a Teacher who was just taken off the course must not get through.
  const access = permissions.length === 0 ? await courseAccess(tx, user, courseId) : "manage";
  const open = statuses.some((status) => status === course.status);
  // A Teacher only looks at an archived course.
  if (!open || (access === "teach" && course.status === "archived")) {
    throw new ApiError("COURSE_STATE");
  }
  return { course, access };
}

/** Call it after openCourse(). Empty when nobody has worked on the syllabus yet. */
export async function readOutline(tx: Transaction, courseId: string, version: number) {
  const [outline] = await tx
    .select()
    .from(courseOutlines)
    .where(eq(courseOutlines.courseId, courseId));
  if ((outline?.version ?? 0) !== version) throw new ApiError("VERSION_CONFLICT");
  return outline;
}

export async function startOutline(tx: Transaction, courseId: string) {
  const course = await findCourseClass(tx, courseId);
  if (!course) throw new ApiError("NOT_FOUND");
  const [outline] = await tx
    .insert(courseOutlines)
    .values({ courseId, qbClassId: course.qbClassId })
    .returning();
  if (!outline) throw new Error("The syllabus was not saved");
  return outline;
}

/**
 * The moment to compare opening times with: an open lecture cannot be closed again. Empty when
 * nothing can be open yet, because no student ever saw these dates.
 */
export const openSince = (
  course: { firstPublishedAt: Date | null },
  outline: { layout: number },
): Date | null => (course.firstPublishedAt && outline.layout === 3 ? new Date() : null);
