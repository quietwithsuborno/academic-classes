import type { Permission } from "@academic-classes/contracts/identity";
import type { Transaction } from "@academic-classes/db";
import { eq } from "drizzle-orm";
import { ApiError } from "../../http/api-error.js";
import type { SignedInUser } from "../../http/authenticator.js";
import { courseAccess, findCourseClass, lockCourse } from "../catalog/index.js";
import { authorize } from "../identity/index.js";
import { courseOutlines } from "./schema.js";

/**
 * Locks a draft for a change to its syllabus. All changes to one course wait for each other here,
 * so nothing below needs a lock of its own.
 *
 * With `permissions` only those count, read from the database. Without them it is what an assigned
 * Teacher may do too.
 */
export async function lockDraft(
  tx: Transaction,
  user: SignedInUser,
  courseId: string,
  ...permissions: Permission[]
) {
  for (const permission of permissions) await authorize(tx, user.id, permission);
  const course = await lockCourse(tx, courseId);
  // After the lock: a Teacher who was just taken off the course must not get through.
  if (permissions.length === 0) await courseAccess(tx, user, courseId);
  if (course.status !== "draft") throw new ApiError("COURSE_STATE");
  return course;
}

/** Call it after lockDraft(). Empty when nobody has worked on the syllabus yet. */
export async function readOutline(tx: Transaction, courseId: string, version: number) {
  const [outline] = await tx
    .select()
    .from(courseOutlines)
    .where(eq(courseOutlines.courseId, courseId));
  if ((outline?.version ?? 0) !== version) throw new ApiError("VERSION_CONFLICT");
  return outline;
}

export async function startOutline(tx: Transaction, courseId: string) {
  const qbClassId = await findCourseClass(tx, courseId);
  if (!qbClassId) throw new ApiError("NOT_FOUND");
  const [outline] = await tx.insert(courseOutlines).values({ courseId, qbClassId }).returning();
  if (!outline) throw new Error("The syllabus was not saved");
  return outline;
}
