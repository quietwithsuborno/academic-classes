import {
  heroSchema,
  policyContentSchema,
  type PolicyParams,
  type PublicMentorDetails,
  type PublicMentors,
  type PublicPolicy,
  type PublicSite,
} from "@academic-classes/contracts/public";
import type { Database } from "@academic-classes/db";
import { Inject, Injectable } from "@nestjs/common";
import { and, eq, getTableColumns, gt, isNull, or, sql } from "drizzle-orm";
import { ApiError } from "../../http/api-error.js";
import { DATABASE } from "../../infrastructure/database.module.js";
import { FileStore } from "../files/index.js";
import {
  banners,
  faqs,
  mentorLines,
  mentors,
  mentorSubjects,
  policies,
  settings,
} from "./schema.js";

/** What everyone may read of the site's own text. Nothing here reads the changes that wait. */
@Injectable()
export class PublicSiteReader {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    private readonly fileStore: FileStore,
  ) {}

  async site(): Promise<PublicSite> {
    const [hero] = await this.db.select().from(settings).where(eq(settings.key, "hero"));
    const bannerRows = await this.db
      .select()
      .from(banners)
      .where(
        and(
          eq(banners.isHidden, false),
          or(isNull(banners.endsAt), gt(banners.endsAt, sql`now()`)),
        ),
      )
      .orderBy(banners.position, banners.id);
    const images = await this.fileStore.views(
      this.db,
      bannerRows.map(({ fileId }) => fileId),
    );
    const faqRows = await this.db.select().from(faqs).orderBy(faqs.position, faqs.id);
    return {
      hero: hero ? heroSchema.parse(hero.value) : null,
      banners: bannerRows.map((banner) => ({ ...banner, image: imageOf(banner.fileId, images) })),
      faqs: faqRows,
    };
  }

  async mentors(): Promise<PublicMentors> {
    const rows = await this.mentorRows();
    const photos = await this.photosOf(rows);
    return {
      mentors: rows.map((mentor) => ({ ...mentor, photo: imageOf(mentor.photoFileId, photos) })),
    };
  }

  async mentor(slug: string): Promise<PublicMentorDetails> {
    const [mentor] = await this.mentorRows(slug);
    if (!mentor) throw new ApiError("NOT_FOUND");
    const lines = await this.db
      .select()
      .from(mentorLines)
      .where(eq(mentorLines.mentorId, mentor.id))
      .orderBy(mentorLines.position);
    const linesOf = (kind: "education" | "experience") =>
      lines.filter((line) => line.kind === kind).map(({ text }) => text);
    return {
      ...mentor,
      photo: imageOf(mentor.photoFileId, await this.photosOf([mentor])),
      education: linesOf("education"),
      experience: linesOf("experience"),
    };
  }

  async policy(key: PolicyParams["key"]): Promise<PublicPolicy> {
    const [policy] = await this.db
      .select()
      .from(policies)
      .where(and(eq(policies.key, key), policies.isPublished));
    if (!policy) throw new ApiError("NOT_FOUND");
    return {
      ...policyContentSchema.parse(policy.content),
      updatedAt: policy.updatedAt.toISOString(),
    };
  }

  private mentorRows(slug?: string) {
    return this.db
      .select({
        ...getTableColumns(mentors),
        subject: { slug: mentorSubjects.slug, name: mentorSubjects.name },
      })
      .from(mentors)
      .innerJoin(mentorSubjects, eq(mentorSubjects.id, mentors.mentorSubjectId))
      .where(
        and(eq(mentors.isHidden, false), slug === undefined ? undefined : eq(mentors.slug, slug)),
      )
      .orderBy(mentors.position, mentors.id);
  }

  private photosOf(rows: { photoFileId: string | null }[]) {
    return this.fileStore.views(
      this.db,
      rows.map(({ photoFileId }) => photoFileId),
    );
  }
}

function imageOf(fileId: string | null, images: Awaited<ReturnType<FileStore["views"]>>) {
  const image = fileId && images.get(fileId);
  // The database lets nothing on the site without its image.
  if (!image) throw new Error(`The image ${fileId} is missing`);
  return image;
}
