import { localizedText } from "@academic-classes/db";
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
  smallint,
  text,
  time as timeOfDay,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

// Which constraints wait until commit, and the grants, are only in the migration.

export const learning = pgSchema("learning");

const id = () => uuid().primaryKey().default(sql`uuidv7()`);
const time = (name: string) => timestamp(name, { withTimezone: true });
const version = () => integer().notNull().default(1);

/** Made when someone first works on the syllabus. Locked while the order changes. */
export const courseOutlines = learning.table(
  "course_outlines",
  {
    /** Id of a Catalog course. */
    courseId: uuid("course_id").primaryKey(),
    /** Id of the Question Bank class this syllabus is made for. */
    qbClassId: uuid("qb_class_id").notNull(),
    layout: smallint().$type<1 | 2 | 3 | 4>().notNull().default(1),
    /** Layout 3: the weekly class times that give each lecture its date. Dhaka time. */
    scheduleStartsOn: date("schedule_starts_on"),
    scheduleTime: timeOfDay("schedule_time"),
    /** One bit for each day: Saturday 1, Sunday 2 ... Friday 64. */
    scheduleDays: smallint("schedule_days"),
    updatedAt: time("updated_at").notNull().defaultNow().$onUpdate(() => sql`now()`),
    version: version(),
  },
  (table) => [
    unique("course_outlines_course_id_qb_class_id_key").on(table.courseId, table.qbClassId),
    check("course_outlines_layout_check", sql`${table.layout} between 1 and 4`),
    check("course_outlines_schedule_days_check", sql`${table.scheduleDays} between 1 and 127`),
    check(
      "course_outlines_schedule_check",
      sql`num_nonnulls(${table.scheduleStartsOn}, ${table.scheduleTime}, ${table.scheduleDays}) in (0, 3)`,
    ),
  ],
);

/** Syllabus changes of a published course, saved but not on the site yet. */
export const outlineDrafts = learning.table(
  "outline_drafts",
  {
    courseId: uuid("course_id")
      .primaryKey()
      .references(() => courseOutlines.courseId),
    /** Empty when nothing waits. The row stays, so an old browser tab never meets its old version again. */
    value: jsonb().$type<Record<string, unknown>>(),
    updatedBy: uuid("updated_by").notNull(),
    updatedAt: time("updated_at").notNull().defaultNow().$onUpdate(() => sql`now()`),
    version: version(),
  },
  (table) => [check("outline_drafts_value_check", sql`jsonb_typeof(${table.value}) = 'object'`)],
);

/**
 * Subjects, chapters and lectures are removed, never deleted. `live` is true, or empty once
 * removed. A live row needs a live parent, so nothing under a removed chapter can stay behind.
 */
const removable = {
  position: integer(),
  removedAt: time("removed_at"),
  live: boolean().generatedAlwaysAs(sql`case when removed_at is null then true end`),
};
const removedCheck = (table: Record<"removedAt" | "position", AnyPgColumn>): SQL =>
  sql`(${table.removedAt} is null) = (${table.position} is not null)`;

export const courseSubjects = learning.table(
  "course_subjects",
  {
    id: id(),
    courseId: uuid("course_id")
      .notNull()
      .references(() => courseOutlines.courseId),
    /** Id of a Question Bank subject, and the class it belongs to there. */
    subjectId: uuid("subject_id").notNull(),
    qbClassId: uuid("qb_class_id").notNull(),
    ...removable,
    liveClass: uuid("live_class").generatedAlwaysAs(
      sql`case when removed_at is null then qb_class_id end`,
    ),
  },
  (table) => [
    unique("course_subjects_id_live_key").on(table.id, table.live),
    unique("course_subjects_course_id_position_key").on(table.courseId, table.position),
    // Every live subject is from the class of the outline.
    foreignKey({
      name: "course_subjects_same_class_fk",
      columns: [table.courseId, table.liveClass],
      foreignColumns: [courseOutlines.courseId, courseOutlines.qbClassId],
    }),
    uniqueIndex("course_subjects_live_idx")
      .on(table.courseId, table.subjectId)
      .where(sql`${table.removedAt} is null`),
    index("course_subjects_subject_idx").on(table.subjectId).where(sql`${table.removedAt} is null`),
    check("course_subjects_removed_check", removedCheck(table)),
  ],
);

export const chapters = learning.table(
  "chapters",
  {
    id: id(),
    courseSubjectId: uuid("course_subject_id")
      .notNull()
      .references(() => courseSubjects.id),
    title: localizedText().notNull(),
    ...removable,
    version: version(),
  },
  (table) => [
    unique("chapters_id_live_key").on(table.id, table.live),
    unique("chapters_course_subject_id_position_key").on(table.courseSubjectId, table.position),
    foreignKey({
      name: "chapters_live_subject_fk",
      columns: [table.courseSubjectId, table.live],
      foreignColumns: [courseSubjects.id, courseSubjects.live],
    }),
    check("chapters_removed_check", removedCheck(table)),
  ],
);

export const lectures = learning.table(
  "lectures",
  {
    id: id(),
    chapterId: uuid("chapter_id")
      .notNull()
      .references(() => chapters.id),
    title: localizedText().notNull(),
    isFree: boolean("is_free").notNull().default(false),
    /** Layout 3: opens at this time. */
    opensAt: time("opens_at"),
    /** Someone typed this time, so the weekly class times leave it alone. */
    opensAtByHand: boolean("opens_at_by_hand").notNull().default(false),
    ...removable,
    version: version(),
  },
  (table) => [
    unique("lectures_chapter_id_position_key").on(table.chapterId, table.position),
    foreignKey({
      name: "lectures_live_chapter_fk",
      columns: [table.chapterId, table.live],
      foreignColumns: [chapters.id, chapters.live],
    }),
    check("lectures_removed_check", removedCheck(table)),
    check(
      "lectures_by_hand_check",
      sql`not ${table.opensAtByHand} or ${table.opensAt} is not null`,
    ),
  ],
);

/**
 * The only place that holds a lecture's video. Public queries never read it for a paid lecture.
 */
export const lectureParts = learning.table(
  "lecture_parts",
  {
    lectureId: uuid("lecture_id")
      .notNull()
      .references(() => lectures.id),
    position: integer().notNull(),
    provider: text({ enum: ["youtube"] }).notNull(),
    videoRef: text("video_ref").notNull(),
    durationSeconds: integer("duration_seconds"),
  },
  (table) => [
    primaryKey({ columns: [table.lectureId, table.position] }),
    check("lecture_parts_provider_check", sql`${table.provider} in ('youtube')`),
    check("lecture_parts_duration_seconds_check", sql`${table.durationSeconds} > 0`),
    check(
      "lecture_parts_video_ref_check",
      sql`${table.provider} <> 'youtube' or ${table.videoRef} ~ '^[A-Za-z0-9_-]{11}$'`,
    ),
  ],
);

export const lectureTopics = learning.table(
  "lecture_topics",
  {
    lectureId: uuid("lecture_id")
      .notNull()
      .references(() => lectures.id),
    position: integer().notNull(),
    text: localizedText().notNull(),
  },
  (table) => [primaryKey({ columns: [table.lectureId, table.position] })],
);
