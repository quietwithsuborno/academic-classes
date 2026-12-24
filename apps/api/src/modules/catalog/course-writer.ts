import { isDeepStrictEqual } from "node:util";
import type { CourseContent, CourseListing } from "@academic-classes/contracts/catalog";
import type { Transaction } from "@academic-classes/db";
import { eq } from "drizzle-orm";
import type { z } from "zod";
import { ApiError } from "../../http/api-error.js";
import { writeAudit } from "../../infrastructure/audit.js";
import { type readLists, saveFaqs, saveFeatures, saveMentors } from "./course-content.js";
import { type courses, courseSlugs } from "./schema.js";

// Writes what the site shows. A draft is saved this way at once, any other course only when
// someone puts the waiting changes on the site.

type Course = typeof courses.$inferSelect;
type Lists = Awaited<ReturnType<typeof readLists>>;
type Written = { changed: string[]; values: Partial<typeof courses.$inferInsert> };

export const contentOf = (course: Course, { features, faqs }: Lists): CourseContent => ({
  description: course.description,
  overviewVideo: course.overviewVideoId,
  features,
  faqs,
});

/** Only a discarded course has no address, and nobody can save that one. */
export const listingOf = (course: Course, { mentorIds }: Lists): CourseListing => ({
  title: course.title,
  slug: course.slug ?? "",
  mentorIds,
  priceTaka: course.priceTaka,
  display: course.display,
  imageFileId: course.imageFileId,
});

/** Refuses text that is still unfinished, and says where. */
export function complete<T>(schema: z.ZodType<T>, value: unknown, part?: string): T {
  const result = schema.safeParse(value);
  if (result.success) return result.data;
  throw ApiError.missing(
    result.error.issues.map(({ path }) => [...(part ? [part] : []), ...path].join(".")),
  );
}

/** Returns the values for the course's own row. The caller saves them with the new version. */
export async function writeContent(
  tx: Transaction,
  courseId: string,
  live: CourseContent,
  next: CourseContent,
): Promise<Written> {
  const changed = differences(live, next);
  if (changed.includes("features")) await saveFeatures(tx, courseId, next.features);
  if (changed.includes("faqs")) await saveFaqs(tx, courseId, next.faqs);
  const { description, overviewVideo: overviewVideoId } = next;
  return { changed, values: { description, overviewVideoId } };
}

/** The same. A new price or address gets its own entry in the audit log. */
export async function writeListing(
  tx: Transaction,
  actorId: string,
  course: Course,
  live: CourseListing,
  next: CourseListing,
): Promise<Written> {
  const target = { type: "course", id: course.id } as const;
  const changed = differences(live, next);
  if (changed.includes("mentorIds")) await saveMentors(tx, course.id, next.mentorIds);
  if (changed.includes("slug")) {
    // Nobody has seen the address of a draft, so the old one is free again.
    if (!course.firstPublishedAt) await dropSlugs(tx, course.id);
    await takeSlug(tx, course.id, next.slug);
    await writeAudit(tx, {
      actorId,
      action: "course.listingChanged",
      target,
      details: { fields: ["slug"], from: live.slug, to: next.slug },
    });
  }
  if (changed.includes("priceTaka")) {
    await writeAudit(tx, {
      actorId,
      action: "course.priceChanged",
      target,
      details: { from: live.priceTaka, to: next.priceTaka },
    });
  }
  const { title, slug, priceTaka, display, imageFileId } = next;
  return { changed, values: { title, slug, priceTaka, display, imageFileId } };
}

export async function takeSlug(tx: Transaction, courseId: string, slug: string) {
  // Waits for someone who is taking the same address right now, then adds nothing.
  const taken = await tx
    .insert(courseSlugs)
    .values({ slug, courseId })
    .onConflictDoNothing()
    .returning({ slug: courseSlugs.slug });
  if (taken.length > 0) return;
  // An address it had before is still its own.
  const [owner] = await tx.select().from(courseSlugs).where(eq(courseSlugs.slug, slug));
  if (owner?.courseId !== courseId) throw new ApiError("SLUG_TAKEN");
}

/** Only for a course that never was on the site. The database refuses it for any other. */
export async function dropSlugs(tx: Transaction, courseId: string) {
  await tx.delete(courseSlugs).where(eq(courseSlugs.courseId, courseId));
}

/** The names of the fields that are different in `next`. */
function differences<T extends object>(current: T, next: T): string[] {
  return Object.entries(next)
    .filter(([name, value]) => !isDeepStrictEqual(current[name as keyof T], value))
    .map(([name]) => name);
}
