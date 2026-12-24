import { type OutlineDraft, outlineDraftSchema } from "@academic-classes/contracts/learning";
import type { Database, Transaction } from "@academic-classes/db";
import { eq } from "drizzle-orm";
import { asDraft } from "./outline-draft.js";
import { type courseOutlines, outlineDrafts } from "./schema.js";
import { readLectureLists, readSyllabus } from "./syllabus.js";

// Syllabus changes of a course that has been on the site. They wait until someone puts them there.

/** What is on the site, also in the form of a draft. */
export async function readLive(tx: Transaction, outline: typeof courseOutlines.$inferSelect) {
  const syllabus = await readSyllabus(tx, outline.courseId);
  const listsOf = await readLectureLists(
    tx,
    syllabus.lectures.map(({ id }) => id),
  );
  return { syllabus, live: asDraft(outline, syllabus, listsOf) };
}

export async function readOutlineDraft(db: Pick<Database, "select">, courseId: string) {
  const [draft] = await db.select().from(outlineDrafts).where(eq(outlineDrafts.courseId, courseId));
  return {
    value: draft?.value ? outlineDraftSchema.parse(draft.value) : null,
    version: draft?.version ?? 0,
  };
}

/** The row stays, also when it is empty, so an old browser tab never meets its old version again. */
export async function writeOutlineDraft(
  tx: Transaction,
  updatedBy: string,
  courseId: string,
  oldVersion: number,
  value: OutlineDraft | null,
): Promise<number> {
  const change = { value, updatedBy, version: oldVersion + 1 };
  await tx
    .insert(outlineDrafts)
    .values({ courseId, ...change })
    .onConflictDoUpdate({ target: outlineDrafts.courseId, set: change });
  return change.version;
}
