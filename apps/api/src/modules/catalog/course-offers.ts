import type { Database } from "@academic-classes/db";
import { inArray } from "drizzle-orm";
import { courses } from "./schema.js";

/**
 * What a buyer gets, and for how much, as it is now. Also for a course that left the site, because
 * old orders still name it.
 */
export async function courseOffers(db: Pick<Database, "select">, ids: string[]) {
  const rows = await db
    .select({
      id: courses.id,
      slug: courses.slug,
      title: courses.title,
      status: courses.status,
      priceTaka: courses.priceTaka,
      terms: {
        endsOn: courses.endsOn,
        afterEnd: courses.afterEnd,
        visibleUntil: courses.visibleUntil,
      },
    })
    .from(courses)
    .where(inArray(courses.id, ids));
  return new Map(rows.map((row) => [row.id, row]));
}
export type CourseOffer = NonNullable<
  ReturnType<Awaited<ReturnType<typeof courseOffers>>["get"]>
>;
