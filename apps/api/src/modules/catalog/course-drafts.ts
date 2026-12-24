import { isDeepStrictEqual } from "node:util";
import {
  courseContentDraftSchema,
  courseContentSchema,
  courseListingDraftSchema,
  courseListingSchema,
} from "@academic-classes/contracts/catalog";
import type { Database, Transaction } from "@academic-classes/db";
import { eq } from "drizzle-orm";
import { ApiError } from "../../http/api-error.js";
import { findMentorIds } from "../site-content/index.js";
import { readLists } from "./course-content.js";
import { complete, contentOf, listingOf, writeContent, writeListing } from "./course-writer.js";
import { courseDrafts, courses } from "./schema.js";

// Changes to a course that has been on the site. They wait in course_drafts until someone puts
// them there. Lock the course before any of these.

type Course = typeof courses.$inferSelect;
type Part = "content" | "listing";

/** What the page was showing. Without `listing` that part stays as it is: a Teacher's button. */
export type DraftVersions = { content: number; listing?: number };

export async function readDrafts(db: Pick<Database, "select">, courseId: string) {
  const rows = await db.select().from(courseDrafts).where(eq(courseDrafts.courseId, courseId));
  const content = rows.find(({ part }) => part === "content");
  const listing = rows.find(({ part }) => part === "listing");
  return {
    content: {
      value: content?.value ? courseContentDraftSchema.parse(content.value) : null,
      version: content?.version ?? 0,
    },
    listing: {
      value: listing?.value ? courseListingDraftSchema.parse(listing.value) : null,
      version: listing?.version ?? 0,
    },
  };
}

export async function saveForLater(
  tx: Transaction,
  actorId: string,
  courseId: string,
  part: Part,
  version: number,
  live: object,
  next: object,
) {
  const draft = (await readDrafts(tx, courseId))[part];
  if (draft.version !== version) throw new ApiError("VERSION_CONFLICT");
  if (isDeepStrictEqual(draft.value ?? live, next)) return { draftVersion: version };
  // Written back to what the site shows already: then nothing waits.
  const value = isDeepStrictEqual(live, next) ? null : next;
  return { draftVersion: await writeDraft(tx, actorId, courseId, part, version, value) };
}

/** Puts the waiting changes on the site. Returns the names of the fields that changed. */
export async function applyCourseDrafts(
  tx: Transaction,
  actorId: string,
  course: Course,
  versions: DraftVersions,
): Promise<string[]> {
  const drafts = await readDrafts(tx, course.id);
  expectVersions(drafts, versions);
  const lists = await readLists(tx, course.id);
  const changed: string[] = [];
  let values: Partial<typeof courses.$inferInsert> = {};

  if (drafts.content.value) {
    const next = complete(courseContentSchema, drafts.content.value, "content");
    if (!next.description) throw ApiError.missing(["content.description"]);
    const written = await writeContent(tx, course.id, contentOf(course, lists), next);
    changed.push(...written.changed);
    values = written.values;
  }
  if (drafts.listing.value && versions.listing !== undefined) {
    const next = complete(courseListingSchema, drafts.listing.value, "listing");
    if (next.priceTaka === null) throw ApiError.missing(["listing.priceTaka"]);
    // It may have waited for weeks.
    const known = await findMentorIds(tx, next.mentorIds);
    if (known.length < next.mentorIds.length) throw ApiError.invalid("listing.mentorIds");
    const written = await writeListing(tx, actorId, course, listingOf(course, lists), next);
    changed.push(...written.changed);
    values = { ...values, ...written.values };
  }
  await clearDrafts(tx, actorId, course.id, drafts, versions);
  if (changed.length > 0) {
    await tx
      .update(courses)
      .set({ ...values, version: course.version + 1 })
      .where(eq(courses.id, course.id));
  }
  return changed;
}

/** Throws the waiting changes away. */
export async function resetCourseDrafts(
  tx: Transaction,
  actorId: string,
  courseId: string,
  versions: DraftVersions,
) {
  const drafts = await readDrafts(tx, courseId);
  expectVersions(drafts, versions);
  await clearDrafts(tx, actorId, courseId, drafts, versions);
}

type Drafts = Awaited<ReturnType<typeof readDrafts>>;

function expectVersions({ content, listing }: Drafts, versions: DraftVersions) {
  if (
    content.version !== versions.content ||
    (versions.listing !== undefined && listing.version !== versions.listing)
  ) {
    throw new ApiError("VERSION_CONFLICT");
  }
}

async function clearDrafts(
  tx: Transaction,
  actorId: string,
  courseId: string,
  drafts: Drafts,
  versions: DraftVersions,
) {
  for (const part of ["content", "listing"] as const) {
    const { value, version } = drafts[part];
    if (value && versions[part] !== undefined) {
      await writeDraft(tx, actorId, courseId, part, version, null);
    }
  }
}

/** The row stays, also when it is empty, so an old browser tab never meets its old version again. */
async function writeDraft(
  tx: Transaction,
  updatedBy: string,
  courseId: string,
  part: Part,
  oldVersion: number,
  value: object | null,
): Promise<number> {
  const change = { value: value as Record<string, unknown> | null, updatedBy, version: oldVersion + 1 };
  await tx
    .insert(courseDrafts)
    .values({ courseId, part, ...change })
    .onConflictDoUpdate({ target: [courseDrafts.courseId, courseDrafts.part], set: change });
  return change.version;
}
