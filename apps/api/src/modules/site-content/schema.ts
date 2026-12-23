import { files, localizedText } from "@academic-classes/db";
import { type SQL, sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  boolean,
  check,
  foreignKey,
  index,
  integer,
  jsonb,
  pgSchema,
  primaryKey,
  smallint,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";

export const siteContent = pgSchema("site_content");

const id = () => uuid().primaryKey().default(sql`uuidv7()`);
const time = (name: string) => timestamp(name, { withTimezone: true });
const updatedAt = () => time("updated_at").notNull().defaultNow().$onUpdate(() => sql`now()`);
const version = () => integer().notNull().default(1);
const isSlug = (column: AnyPgColumn): SQL => sql`${column} ~ '^[a-z0-9]+(-[a-z0-9]+)*$'`;
const isObject = (column: AnyPgColumn): SQL => sql`jsonb_typeof(${column}) = 'object'`;

const draftColumns = {
  /** Empty when nothing waits. The row stays, so an old browser tab never meets its old version again. */
  value: jsonb().$type<Record<string, unknown>>(),
  updatedBy: uuid("updated_by").notNull(),
  updatedAt: updatedAt(),
  version: version(),
};

/** The buttons on the mentor page ("Physics"). Not the Question Bank's subjects ("Physics 1st Paper"). */
export const mentorSubjects = siteContent.table(
  "mentor_subjects",
  {
    id: id(),
    slug: text().notNull(),
    name: localizedText().notNull(),
    position: integer().notNull().default(0),
  },
  (table) => [
    unique("mentor_subjects_slug_key").on(table.slug),
    check("mentor_subjects_slug_check", isSlug(table.slug)),
  ],
);

export const mentors = siteContent.table(
  "mentors",
  {
    id: id(),
    slug: text().notNull(),
    /** Id of a user, only when this mentor also has an account. */
    teacherUserId: uuid("teacher_user_id"),
    mentorSubjectId: uuid("mentor_subject_id")
      .notNull()
      .references(() => mentorSubjects.id),
    name: localizedText().notNull(),
    university: localizedText().notNull(),
    photoFileId: uuid("photo_file_id"),
    photoPurpose: text("photo_purpose").generatedAlwaysAs(sql`'mentorPhoto'`),
    bio: localizedText(),
    /** The page counts the years from this, so nobody has to change it each January. */
    teachingSince: smallint("teaching_since"),
    introVideoId: text("intro_video_id"),
    facebookUrl: text("facebook_url"),
    youtubeUrl: text("youtube_url"),
    position: integer().notNull().default(0),
    isHidden: boolean("is_hidden").notNull().default(true),
    version: version(),
  },
  (table) => [
    unique("mentors_slug_key").on(table.slug),
    unique("mentors_teacher_user_id_key").on(table.teacherUserId),
    unique("mentors_photo_file_id_key").on(table.photoFileId),
    foreignKey({
      name: "mentors_photo_file_fk",
      columns: [table.photoFileId, table.photoPurpose],
      foreignColumns: [files.id, files.usableAs],
    }),
    index("mentors_public_idx").on(table.position).where(sql`not ${table.isHidden}`),
    check("mentors_slug_check", isSlug(table.slug)),
    check("mentors_teaching_since_check", sql`${table.teachingSince} between 1950 and 2100`),
    check("mentors_intro_video_id_check", sql`${table.introVideoId} ~ '^[A-Za-z0-9_-]{11}$'`),
    check("mentors_facebook_url_check", sql`${table.facebookUrl} ~ '^https://'`),
    check("mentors_youtube_url_check", sql`${table.youtubeUrl} ~ '^https://'`),
    check("mentors_photo_check", sql`${table.isHidden} or ${table.photoFileId} is not null`),
  ],
);

/** Changes to a mentor on the site, saved but not shown yet. */
export const mentorDrafts = siteContent.table(
  "mentor_drafts",
  {
    mentorId: uuid("mentor_id")
      .primaryKey()
      .references(() => mentors.id),
    ...draftColumns,
  },
  (table) => [check("mentor_drafts_value_check", isObject(table.value))],
);

export const mentorLines = siteContent.table(
  "mentor_lines",
  {
    mentorId: uuid("mentor_id")
      .notNull()
      .references(() => mentors.id),
    kind: text({ enum: ["education", "experience"] }).notNull(),
    position: integer().notNull(),
    text: localizedText().notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.mentorId, table.kind, table.position] }),
    check("mentor_lines_kind_check", sql`${table.kind} in ('education', 'experience')`),
  ],
);

export const banners = siteContent.table(
  "banners",
  {
    id: id(),
    placement: text({ enum: ["home", "courseList"] }).notNull(),
    fileId: uuid("file_id").notNull(),
    purpose: text().generatedAlwaysAs(sql`'banner'`),
    /**
     * Id of a Catalog course. The web page takes the link and the words from that course, and
     * leaves the banner out while the course is not published.
     */
    courseId: uuid("course_id"),
    alt: text(),
    /** A page of this site or an https address. */
    href: text(),
    position: integer().notNull().default(0),
    isHidden: boolean("is_hidden").notNull().default(false),
    endsAt: time("ends_at"),
    version: version(),
  },
  (table) => [
    unique("banners_file_id_key").on(table.fileId),
    foreignKey({
      name: "banners_file_fk",
      columns: [table.fileId, table.purpose],
      foreignColumns: [files.id, files.usableAs],
    }),
    check("banners_placement_check", sql`${table.placement} in ('home', 'courseList')`),
    check("banners_alt_check", sql`btrim(${table.alt}) <> ''`),
    // Never "javascript:" or "//other-site".
    check("banners_href_check", sql`${table.href} ~ '^(/([^/\\\\]|$)|https://)'`),
    // Words and link come from the course, or from here, never from both.
    check(
      "banners_target_check",
      sql`case when ${table.courseId} is null then ${table.alt} is not null else num_nonnulls(${table.alt}, ${table.href}) = 0 end`,
    ),
  ],
);

export const faqs = siteContent.table("faqs", {
  id: id(),
  question: localizedText().notNull(),
  answer: localizedText().notNull(),
  position: integer().notNull().default(0),
  version: version(),
});

export const policies = siteContent.table(
  "policies",
  {
    key: text({ enum: ["privacy", "refund", "terms"] }).primaryKey(),
    isPublished: boolean("is_published").notNull().default(false),
    /** Summary and sections. The API checks the shape. */
    content: jsonb().$type<Record<string, unknown>>().notNull(),
    updatedAt: updatedAt(),
    version: version(),
  },
  (table) => [
    check("policies_key_check", sql`${table.key} in ('privacy', 'refund', 'terms')`),
    check("policies_content_check", isObject(table.content)),
  ],
);

/**
 * One row for each group of settings. A missing row means the defaults in packages/contracts.
 * "display" holds what each page shows. What a page must always show has no name there, so it
 * cannot be switched off.
 */
export const settings = siteContent.table(
  "settings",
  {
    key: text({
      enum: ["hero", "contact", "socialLinks", "externalLinks", "display"],
    }).primaryKey(),
    value: jsonb().$type<Record<string, unknown>>().notNull(),
    updatedAt: updatedAt(),
    version: version(),
  },
  (table) => [
    check(
      "settings_key_check",
      sql`${table.key} in ('hero', 'contact', 'socialLinks', 'externalLinks', 'display')`,
    ),
    check("settings_value_check", isObject(table.value)),
  ],
);

/** Changes under "Site text", one row for each tab, saved but not on the site yet. */
export const drafts = siteContent.table(
  "drafts",
  {
    key: text({ enum: ["home", "faqs", "policies", "contact", "display"] }).primaryKey(),
    ...draftColumns,
  },
  (table) => [
    check(
      "drafts_key_check",
      sql`${table.key} in ('home', 'faqs', 'policies', 'contact', 'display')`,
    ),
    check("drafts_value_check", isObject(table.value)),
  ],
);
