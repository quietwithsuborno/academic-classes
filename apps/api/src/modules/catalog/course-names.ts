import type { Database } from "@academic-classes/db";
import { inArray } from "drizzle-orm";
import type { AuditNames } from "../../infrastructure/audit-names.js";
import { courses, grades } from "./schema.js";

type Reader = Pick<Database, "select">;

/** What the audit log calls courses and classes, also the discarded ones. */
export function nameCoursesInAuditLog(names: AuditNames) {
  names.add("course", async (db: Reader, ids) => {
    const rows = await db
      .select({ id: courses.id, title: courses.title })
      .from(courses)
      .where(inArray(courses.id, ids));
    return new Map(rows.map(({ id, title }) => [id, title]));
  });
  names.add("grade", async (db: Reader, ids) => {
    const rows = await db
      .select({ id: grades.id, name: grades.name })
      .from(grades)
      .where(inArray(grades.id, ids));
    return new Map(rows.map(({ id, name }) => [id, name]));
  });
}
