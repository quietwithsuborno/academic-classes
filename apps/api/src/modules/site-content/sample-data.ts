import type { LocalizedText, Transaction } from "@academic-classes/db";
import {
  banners,
  faqs,
  mentorLines,
  mentors,
  mentorSubjects,
  policies,
  settings,
} from "./schema.js";

export type SampleMentor = Pick<
  typeof mentors.$inferInsert,
  | "slug"
  | "name"
  | "university"
  | "bio"
  | "teachingSince"
  | "introVideoId"
  | "facebookUrl"
  | "youtubeUrl"
> & {
  /** Slug of one of the given subjects. */
  subject: string;
  photoFileId: string;
  education: LocalizedText[];
  experience: LocalizedText[];
};

export type SampleSite = {
  banners: Pick<
    typeof banners.$inferInsert,
    "placement" | "fileId" | "courseId" | "alt" | "href"
  >[];
  faqs: { question: LocalizedText; answer: LocalizedText }[];
  policies: Pick<typeof policies.$inferInsert, "key" | "isPublished" | "content">[];
  hero: Record<string, unknown>;
};

/** Returns the new ids by slug. */
export async function addSampleMentors(
  tx: Transaction,
  subjects: { slug: string; name: LocalizedText }[],
  items: SampleMentor[],
) {
  const subjectRows = await tx
    .insert(mentorSubjects)
    .values(subjects.map((subject, position) => ({ ...subject, position })))
    .returning({ slug: mentorSubjects.slug, id: mentorSubjects.id });
  const subjectIds = new Map(subjectRows.map(({ slug, id }) => [slug, id]));

  const ids = new Map<string, string>();
  for (const [position, { subject, education, experience, ...mentor }] of items.entries()) {
    const mentorSubjectId = subjectIds.get(subject);
    if (!mentorSubjectId) throw new Error(`No mentor subject "${subject}"`);
    const [row] = await tx
      .insert(mentors)
      .values({ ...mentor, mentorSubjectId, position, isHidden: false })
      .returning({ id: mentors.id });
    if (!row) throw new Error("The mentor was not saved");
    ids.set(mentor.slug, row.id);

    const lines = Object.entries({ education, experience }).flatMap(([kind, texts]) =>
      texts.map((text, order) => ({
        mentorId: row.id,
        kind: kind as "education" | "experience",
        position: order,
        text,
      })),
    );
    if (lines.length > 0) await tx.insert(mentorLines).values(lines);
  }
  return ids;
}

export async function addSampleSite(tx: Transaction, site: SampleSite) {
  await tx.insert(banners).values(site.banners.map((banner, position) => ({ ...banner, position })));
  await tx.insert(faqs).values(site.faqs.map((faq, position) => ({ ...faq, position })));
  await tx.insert(policies).values(site.policies);
  await tx.insert(settings).values({ key: "hero", value: site.hero });
}
