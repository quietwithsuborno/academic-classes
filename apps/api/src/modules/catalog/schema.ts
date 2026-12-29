import { files, localizedText } from "@academic-classes/db";
import { type SQL, sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  boolean,
  check,
  date,
  foreignKey,
  index,
  integer,
  jsonb,
  pgSchema,
  primaryKey,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";

// Triggers, grants and the deferred foreign key of a course's address are only in the migration,
// because Drizzle cannot describe them.

export const catalog = pgSchema("catalog");

const id = () => uuid().primaryKey().default(sql`uuidv7()`);
const time = (name: string) => timestamp(name, { withTimezone: true });
/** Goes up with every change. A save with an old number is refused. */
const version = () => integer().notNull().default(1);
const isSlug = (column: AnyPgColumn): SQL => sql`${column} ~ '^[a-z0-9]+(-[a-z0-9]+)*$'`;
const isObject = (column: AnyPgColumn): SQL => sql`jsonb_typeof(${column}) = 'object'`;

/** A class as the site shows it, for example "SSC". */
export const grades = catalog.table(
  "grades",
  {
    id: id(),
    slug: text().notNull(),
    name: localizedText().notNull(),
    description: localizedText().notNull(),
    iconFileId: uuid("icon_file_id"),
    iconPurpose: text("icon_purpose").generatedAlwaysAs(sql`'gradeIcon'`),
    institution: text({ enum: ["school", "college"] }).notNull(),
    hasGroups: boolean("has_groups").notNull(),
    /** Id of the Question Bank class. The app role may not change it: courses rely on it. */
    qbClassId: uuid("qb_class_id").notNull(),
    position: integer().notNull().default(0),
    isHidden: boolean("is_hidden").notNull().default(false),
    version: version(),
  },
  (table) => [
    unique("grades_slug_key").on(table.slug),
    unique("grades_icon_file_id_key").on(table.iconFileId),
    unique("grades_qb_class_id_key").on(table.qbClassId),
    foreignKey({
      name: "grades_icon_file_fk",
      columns: [table.iconFileId, table.iconPurpose],
      foreignColumns: [files.id, files.usableAs],
    }),
    check("grades_slug_check", isSlug(table.slug)),
    check("grades_institution_check", sql`${table.institution} in ('school', 'college')`),
  ],
);

export const courses = catalog.table(
  "courses",
  {
    id: id(),
    /** Empty only for a discarded course, so its address is free again. */
    slug: text(),
    gradeId: uuid("grade_id")
      .notNull()
      .references(() => grades.id),
    status: text({ enum: ["draft", "published", "archived", "discarded"] })
      .notNull()
      .default("draft"),
    title: localizedText().notNull(),
    description: localizedText(),
    imageFileId: uuid("image_file_id"),
    imagePurpose: text("image_purpose").generatedAlwaysAs(sql`'courseImage'`),
    overviewVideoId: text("overview_video_id"),
    /** Whole taka. 0 is a free course; empty means nobody has decided yet. */
    priceTaka: integer("price_taka"),
    /** The last day of the course. Empty: it has no end, and a buyer keeps it for ever. */
    endsOn: date("ends_on"),
    /** What a buyer can still see after that day. */
    afterEnd: text("after_end", { enum: ["always", "untilDate", "none"] }),
    visibleUntil: date("visible_until"),
    /** Only the differences from the site's own display settings. */
    display: jsonb().$type<Record<string, boolean>>().notNull().default({}),
    position: integer(),
    firstPublishedAt: time("first_published_at"),
    createdBy: uuid("created_by").notNull(),
    createdAt: time("created_at").notNull().defaultNow(),
    updatedAt: time("updated_at").notNull().defaultNow().$onUpdate(() => sql`now()`),
    version: version(),
  },
  (table) => [
    unique("courses_image_file_id_key").on(table.imageFileId),
    foreignKey({
      name: "courses_image_file_fk",
      columns: [table.imageFileId, table.imagePurpose],
      foreignColumns: [files.id, files.usableAs],
    }),
    index("courses_public_idx")
      .on(table.position, table.firstPublishedAt.desc().nullsFirst())
      .where(sql`${table.status} = 'published'`),
    index("courses_grade_idx").on(table.gradeId),
    check(
      "courses_status_check",
      sql`${table.status} in ('draft', 'published', 'archived', 'discarded')`,
    ),
    check("courses_overview_video_id_check", sql`${table.overviewVideoId} ~ '^[A-Za-z0-9_-]{11}$'`),
    check("courses_price_taka_check", sql`${table.priceTaka} >= 0`),
    check("courses_display_check", isObject(table.display)),
    check(
      "courses_terms_check",
      sql`(${table.endsOn} is null) = (${table.afterEnd} is null)
        and (${table.afterEnd} is null or ${table.afterEnd} in ('always', 'untilDate', 'none'))
        and (${table.afterEnd} is not distinct from 'untilDate') = (${table.visibleUntil} is not null)
        and (${table.visibleUntil} is null or ${table.visibleUntil} >= ${table.endsOn})`,
    ),
    check("courses_slug_check", sql`(${table.status} = 'discarded') = (${table.slug} is null)`),
    check(
      "courses_ready_check",
      sql`${table.status} in ('draft', 'discarded') or num_nonnulls(${table.description}, ${table.imageFileId}, ${table.priceTaka}) = 3`,
    ),
    // With the trigger guard_course: once published, never a draft or discarded again.
    check(
      "courses_published_check",
      sql`(${table.status} in ('published', 'archived')) = (${table.firstPublishedAt} is not null)`,
    ),
  ],
);

/**
 * Every address a published course ever had, and the only address of a draft. The primary key
 * stops another course from taking an old one.
 */
export const courseSlugs = catalog.table(
  "course_slugs",
  {
    slug: text().primaryKey(),
    courseId: uuid("course_id")
      .notNull()
      .references(() => courses.id),
  },
  (table) => [
    unique("course_slugs_slug_course_id_key").on(table.slug, table.courseId),
    index("course_slugs_course_idx").on(table.courseId),
    check("course_slugs_slug_check", isSlug(table.slug)),
  ],
);

const ofCourse = {
  courseId: uuid("course_id")
    .notNull()
    .references(() => courses.id),
  position: integer().notNull(),
};

export const courseFeatures = catalog.table(
  "course_features",
  { ...ofCourse, text: localizedText().notNull() },
  (table) => [primaryKey({ columns: [table.courseId, table.position] })],
);

export const courseFaqs = catalog.table(
  "course_faqs",
  { ...ofCourse, question: localizedText().notNull(), answer: localizedText().notNull() },
  (table) => [primaryKey({ columns: [table.courseId, table.position] })],
);

/** Who the page shows. Gives no access to anything. */
export const courseMentors = catalog.table(
  "course_mentors",
  {
    ...ofCourse,
    /** Id of a Site Content mentor. */
    mentorId: uuid("mentor_id").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.courseId, table.mentorId] }),
    unique("course_mentors_course_id_position_key").on(table.courseId, table.position),
    index("course_mentors_mentor_idx").on(table.mentorId),
  ],
);

/** Who may work on the course. Not shown to anyone. */
export const courseTeachers = catalog.table(
  "course_teachers",
  {
    courseId: ofCourse.courseId,
    userId: uuid("user_id").notNull(),
    /** The user's staff_role_grant at that moment. A different number now: the assignment is over. */
    roleGrant: integer("role_grant").notNull(),
    assignedBy: uuid("assigned_by").notNull(),
    assignedAt: time("assigned_at").notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.courseId, table.userId] }),
    index("course_teachers_user_idx").on(table.userId),
  ],
);

const draftColumns = {
  /** Empty when nothing waits. The row stays, so an old browser tab never meets its old version again. */
  value: jsonb().$type<Record<string, unknown>>(),
  updatedBy: uuid("updated_by").notNull(),
  updatedAt: time("updated_at").notNull().defaultNow().$onUpdate(() => sql`now()`),
  version: version(),
};

/** Changes to a class on the site, saved but not shown yet. */
export const gradeDrafts = catalog.table(
  "grade_drafts",
  {
    gradeId: uuid("grade_id")
      .primaryKey()
      .references(() => grades.id),
    ...draftColumns,
  },
  (table) => [check("grade_drafts_value_check", isObject(table.value))],
);

/**
 * Changes to a published course, saved but not on the site yet. Two parts, because a Teacher may
 * put only "content" on the site.
 */
export const courseDrafts = catalog.table(
  "course_drafts",
  {
    courseId: ofCourse.courseId,
    part: text({ enum: ["content", "listing"] }).notNull(),
    ...draftColumns,
  },
  (table) => [
    primaryKey({ columns: [table.courseId, table.part] }),
    check("course_drafts_part_check", sql`${table.part} in ('content', 'listing')`),
    check("course_drafts_value_check", isObject(table.value)),
  ],
);
