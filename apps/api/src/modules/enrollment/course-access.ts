import type { Database } from "@academic-classes/db";
import { and, eq, inArray, isNull, notInArray, or, sql } from "drizzle-orm";
import { enrollments, grants } from "./schema.js";

/** A condition on the table of grants: today is in the time it is for. */
export const inItsTime = sql<boolean>`(${grants.startsAt} <= now()
  and (${grants.lastDay} is null or ${grants.lastDay} >= (now() at time zone 'Asia/Dhaka')::date))`;

/** The same, and it opens its course now. */
export const holdsNow = sql`(${grants.wasActive} and ${grants.revokedAt} is null and ${inItsTime})`;

/**
 * Which of these courses this person can open now. Always from the database, never from a cache.
 * `withoutItems`: as if these bought items were taken back already.
 */
export async function accessTo(
  db: Pick<Database, "select">,
  userId: string,
  courseIds: string[],
  { withoutItems = [] }: { withoutItems?: string[] } = {},
): Promise<Set<string>> {
  const rows = await db
    .select({ courseId: enrollments.courseId })
    .from(enrollments)
    .innerJoin(grants, eq(grants.enrollmentId, enrollments.id))
    .where(
      and(
        eq(enrollments.studentId, userId),
        inArray(enrollments.courseId, courseIds),
        holdsNow,
        or(isNull(grants.orderItemId), notInArray(grants.orderItemId, withoutItems)),
      ),
    );
  return new Set(rows.map(({ courseId }) => courseId));
}

/** Which of these bought items were handed over, also when the course was taken back later. */
export async function itemsWithGrant(
  db: Pick<Database, "select">,
  orderItemIds: string[],
): Promise<Set<string>> {
  const rows = await db
    .select({ id: grants.orderItemId })
    .from(grants)
    .where(inArray(grants.orderItemId, orderItemIds));
  return new Set(rows.flatMap(({ id }) => id ?? []));
}

/** The same, without the ones that were taken back. */
export async function itemsStillGranted(
  db: Pick<Database, "select">,
  orderItemIds: string[],
): Promise<Set<string>> {
  const rows = await db
    .select({ id: grants.orderItemId })
    .from(grants)
    .where(and(inArray(grants.orderItemId, orderItemIds), isNull(grants.revokedAt)));
  return new Set(rows.flatMap(({ id }) => id ?? []));
}

/** Which of these bought items open their course today. */
export async function itemsOpenNow(
  db: Pick<Database, "select">,
  orderItemIds: string[],
): Promise<Set<string>> {
  const rows = await db
    .select({ id: grants.orderItemId })
    .from(grants)
    .where(and(inArray(grants.orderItemId, orderItemIds), holdsNow));
  return new Set(rows.flatMap(({ id }) => id ?? []));
}
