import type { Database } from "@academic-classes/db";
import { and, eq, inArray } from "drizzle-orm";
import { courses, grades } from "./schema.js";

// For modules that show courses and classes only by name. Also the hidden and archived ones.

const gradeName = { id: grades.id, name: grades.name };

export async function courseTitles(db: Pick<Database, "select">, ids: string[]) {
  const rows = await db
    .select({ id: courses.id, title: courses.title, grade: gradeName })
    .from(courses)
    .innerJoin(grades, eq(grades.id, courses.gradeId))
    .where(inArray(courses.id, ids));
  return new Map(rows.map((row) => [row.id, row]));
}

export async function gradeNames(db: Pick<Database, "select">, ids: string[]) {
  const rows = await db.select(gradeName).from(grades).where(inArray(grades.id, ids));
  return new Map(rows.map((row) => [row.id, row]));
}

/** Whether the site shows this class, so that a student can choose it. */
export async function isOpenGrade(db: Pick<Database, "select">, id: string): Promise<boolean> {
  const rows = await db
    .select({ id: grades.id })
    .from(grades)
    .where(and(eq(grades.id, id), eq(grades.isHidden, false)));
  return rows.length > 0;
}
