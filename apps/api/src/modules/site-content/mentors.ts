import type { Database } from "@academic-classes/db";
import { eq, inArray } from "drizzle-orm";
import { mentors } from "./schema.js";

// What other modules ask about mentors.

/** The ids among these that belong to a mentor. */
export async function findMentorIds(db: Pick<Database, "select">, ids: string[]) {
  const rows = await db.select({ id: mentors.id }).from(mentors).where(inArray(mentors.id, ids));
  return rows.map(({ id }) => id);
}

/** The mentor page of a Teacher, if that person has one. */
export async function findMentorOfTeacher(db: Pick<Database, "select">, userId: string) {
  const [mentor] = await db
    .select({ id: mentors.id })
    .from(mentors)
    .where(eq(mentors.teacherUserId, userId));
  return mentor?.id;
}

export async function mentorNames(db: Pick<Database, "select">, ids: string[]) {
  const rows = await db
    .select({ id: mentors.id, name: mentors.name })
    .from(mentors)
    .where(inArray(mentors.id, ids));
  return new Map(rows.map(({ id, name }) => [id, name]));
}
