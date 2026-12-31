import type { Database } from "@academic-classes/db";
import { type CourseOffer, courseOffers } from "../catalog/index.js";
import { accessTo } from "../enrollment/index.js";
import { courseLayouts } from "../learning/index.js";

/**
 * Not sold yet, because the buyer would not get what the course promises: in 2 the next lecture opens
 * after an exam, and 4 has live classes. Neither exists so far. The page of a course has the same list.
 */
const UNSOLD_LAYOUTS = [2, 4];

type Choice = {
  courseId: string;
  /** Empty when there is no such course. */
  course: CourseOffer | undefined;
  /** The price now. Empty when it cannot be bought. */
  priceTaka: number | null;
  /** On the site for nothing. */
  isFree: boolean;
  /** This person has it already. */
  owned: boolean;
};

/** What this person can do with each of these courses now, in the same order. */
export async function readChoices(
  db: Pick<Database, "select">,
  userId: string,
  courseIds: string[],
): Promise<Choice[]> {
  // One after the other: a transaction has only one connection.
  const offers = await courseOffers(db, courseIds);
  const layouts = await courseLayouts(db, courseIds);
  const owned = await accessTo(db, userId, courseIds);
  return courseIds.map((courseId) => {
    const course = offers.get(courseId);
    const layout = layouts.get(courseId) ?? 1;
    const offered = course?.status === "published" && !UNSOLD_LAYOUTS.includes(layout);
    return {
      courseId,
      course,
      priceTaka: (offered && course.priceTaka) || null,
      isFree: offered && course.priceTaka === 0,
      owned: owned.has(courseId),
    };
  });
}
