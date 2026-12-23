import type { LocalizedText, Transaction } from "@academic-classes/db";
import { courseFaqs, courseFeatures, courseMentors, courses, courseSlugs, grades } from "./schema.js";

export type SampleGrade = Pick<
  typeof grades.$inferInsert,
  "slug" | "name" | "description" | "institution" | "hasGroups" | "qbClassId"
>;
export type SampleCourse = {
  slug: string;
  title: LocalizedText;
  description: LocalizedText;
  priceTaka: number;
  overviewVideoId: string | null;
  gradeId: string;
  imageFileId: string;
  createdBy: string;
  features: LocalizedText[];
  faqs: { question: LocalizedText; answer: LocalizedText }[];
  mentorIds: string[];
};

/** Returns the new ids by slug. */
export async function addSampleGrades(tx: Transaction, items: SampleGrade[]) {
  const rows = await tx
    .insert(grades)
    .values(items.map((item, position) => ({ ...item, position })))
    .returning({ slug: grades.slug, id: grades.id });
  return new Map(rows.map(({ slug, id }) => [slug, id]));
}

/** Adds published courses, in the given order. Returns the new ids by slug. */
export async function addSampleCourses(tx: Transaction, items: SampleCourse[]) {
  const ids = new Map<string, string>();
  for (const [position, { features, faqs, mentorIds, ...course }] of items.entries()) {
    const [row] = await tx
      .insert(courses)
      .values({ ...course, position, status: "published", firstPublishedAt: new Date() })
      .returning({ id: courses.id });
    if (!row) throw new Error("The course was not saved");
    const courseId = row.id;
    ids.set(course.slug, courseId);

    await tx.insert(courseSlugs).values({ slug: course.slug, courseId });
    // Drizzle refuses an empty list.
    if (features.length > 0)
      await tx
        .insert(courseFeatures)
        .values(features.map((text, order) => ({ courseId, position: order, text })));
    if (faqs.length > 0)
      await tx
        .insert(courseFaqs)
        .values(faqs.map((faq, order) => ({ courseId, position: order, ...faq })));
    if (mentorIds.length > 0)
      await tx
        .insert(courseMentors)
        .values(mentorIds.map((mentorId, order) => ({ courseId, position: order, mentorId })));
  }
  return ids;
}
