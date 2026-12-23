import type { PublishNeed } from "@academic-classes/contracts/catalog";
import type { Database, LocalizedText, Transaction } from "@academic-classes/db";
import { eq } from "drizzle-orm";
import { courseFaqs, courseFeatures, courseMentors, type courses } from "./schema.js";

type Faq = { question: LocalizedText; answer: LocalizedText };

/** The parts of a course that have their own tables, in the Admin's order. */
export async function readLists(db: Pick<Database, "select">, courseId: string) {
  // One after the other: a transaction has only one connection.
  const features = await db
    .select({ text: courseFeatures.text })
    .from(courseFeatures)
    .where(eq(courseFeatures.courseId, courseId))
    .orderBy(courseFeatures.position);
  const faqs = await db
    .select({ question: courseFaqs.question, answer: courseFaqs.answer })
    .from(courseFaqs)
    .where(eq(courseFaqs.courseId, courseId))
    .orderBy(courseFaqs.position);
  const mentors = await db
    .select({ id: courseMentors.mentorId })
    .from(courseMentors)
    .where(eq(courseMentors.courseId, courseId))
    .orderBy(courseMentors.position);
  return {
    features: features.map(({ text }) => text),
    faqs,
    mentorIds: mentors.map(({ id }) => id),
  };
}

// Each of these replaces the whole list. Drizzle refuses to insert an empty one.

export async function saveFeatures(tx: Transaction, courseId: string, features: LocalizedText[]) {
  await tx.delete(courseFeatures).where(eq(courseFeatures.courseId, courseId));
  if (features.length === 0) return;
  await tx
    .insert(courseFeatures)
    .values(features.map((text, position) => ({ courseId, position, text })));
}

export async function saveFaqs(tx: Transaction, courseId: string, faqs: Faq[]) {
  await tx.delete(courseFaqs).where(eq(courseFaqs.courseId, courseId));
  if (faqs.length === 0) return;
  await tx
    .insert(courseFaqs)
    .values(faqs.map((faq, position) => ({ courseId, position, ...faq })));
}

export async function saveMentors(tx: Transaction, courseId: string, mentorIds: string[]) {
  await tx.delete(courseMentors).where(eq(courseMentors.courseId, courseId));
  if (mentorIds.length === 0) return;
  await tx
    .insert(courseMentors)
    .values(mentorIds.map((mentorId, position) => ({ courseId, position, mentorId })));
}

/** What a course still needs before it can be on the site. */
export function missingForSite(course: typeof courses.$inferSelect): PublishNeed[] {
  const missing: PublishNeed[] = [];
  if (!course.description) missing.push("description");
  if (!course.imageFileId) missing.push("image");
  if (course.priceTaka === null) missing.push("priceTaka");
  return missing;
}
