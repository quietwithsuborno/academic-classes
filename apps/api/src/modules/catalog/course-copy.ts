import type { CopyCourseRequest } from "@academic-classes/contracts/catalog";
import type { Database, Transaction } from "@academic-classes/db";
import { and, eq, ne } from "drizzle-orm";
import { ApiError } from "../../http/api-error.js";
import { useFile } from "../files/index.js";
import { readLists, saveFaqs, saveFeatures, saveMentors } from "./course-content.js";
import { takeSlug } from "./course-writer.js";
import { courses } from "./schema.js";

/** The image to make a copy of, before copyCourse(). */
export async function findCourseImage(db: Pick<Database, "select">, courseId: string) {
  const [course] = await db
    .select({ imageFileId: courses.imageFileId })
    .from(courses)
    .where(and(eq(courses.id, courseId), ne(courses.status, "discarded")));
  if (!course) throw new ApiError("NOT_FOUND");
  return course.imageFileId;
}

/**
 * A new draft with the class, the text and the mentors of another course, as the site shows them.
 * The caller has locked `source`. One image belongs to one course, so `imageFileId` is a new file.
 */
export async function copyCourse(
  tx: Transaction,
  actorId: string,
  source: typeof courses.$inferSelect,
  { title, slug }: CopyCourseRequest,
  imageFileId: string | null,
) {
  if (imageFileId) await useFile(tx, actorId, "courseImage", imageFileId, "imageFileId");
  const { gradeId, description, overviewVideoId, display } = source;
  const [course] = await tx
    .insert(courses)
    .values({
      title,
      slug,
      gradeId,
      description,
      overviewVideoId,
      display,
      imageFileId,
      createdBy: actorId,
    })
    .returning({ id: courses.id, version: courses.version });
  if (!course) throw new Error("The course was not saved");
  await takeSlug(tx, course.id, slug);
  const { features, faqs, mentorIds } = await readLists(tx, source.id);
  await saveFeatures(tx, course.id, features);
  await saveFaqs(tx, course.id, faqs);
  await saveMentors(tx, course.id, mentorIds);
  return course;
}
