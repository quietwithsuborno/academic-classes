import type { Layout } from "@academic-classes/contracts/learning";
import type { Database } from "@academic-classes/db";
import { inArray } from "drizzle-orm";
import { courseOutlines } from "./schema.js";

/** A course nobody has made a syllabus for is not in the answer. It has the usual layout, 1. */
export async function courseLayouts(
  db: Pick<Database, "select">,
  courseIds: string[],
): Promise<Map<string, Layout>> {
  const rows = await db
    .select({ id: courseOutlines.courseId, layout: courseOutlines.layout })
    .from(courseOutlines)
    .where(inArray(courseOutlines.courseId, courseIds));
  return new Map(rows.map(({ id, layout }) => [id, layout]));
}
