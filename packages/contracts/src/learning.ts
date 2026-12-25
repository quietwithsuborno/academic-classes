import { z } from "zod";
import { localizedText, localizedTextSchema, unfinishedText } from "./text.ts";
import { youtubeVideoSchema } from "./youtube.ts";

// The syllabus of a course: subjects, chapters and lectures. Answers of these routes are for staff
// only: they hold the videos of paid lectures.

const version = z.int32().min(1);
/** 0 when there is nothing yet. */
const outlineVersion = z.int32().min(0);
const unique = (ids: string[]) => new Set(ids).size === ids.length;

/** 1 and 2 are recorded courses, 3 opens each lecture on a date, 4 is live. */
export const layoutSchema = z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]);
export type Layout = z.infer<typeof layoutSchema>;

export const weekDays = [
  "saturday",
  "sunday",
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
] as const;
export type WeekDay = (typeof weekDays)[number];

/** Keeps a mistyped year out. */
const inThisCentury = (date: string) => date >= "2020" && date < "2100";

/** The weekly classes. Each lecture opens at the next one. Dhaka time. */
export const scheduleSchema = z.strictObject({
  /** The first class is on this day or the next class day after it. */
  startsOn: z.iso.date().refine(inThisCentury),
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  days: z.array(z.enum(weekDays)).min(1).max(7).refine(unique),
});
export type Schedule = z.infer<typeof scheduleSchema>;

/** 0: only among the waiting changes, not on the site yet. */
const partVersion = z.int32().min(0);

const outlineLectureSchema = z.object({
  id: z.uuid(),
  version: partVersion,
  title: localizedTextSchema,
  isFree: z.boolean(),
  /** Layout 3: when it opens. Without a time it stays closed. */
  opensAt: z.iso.datetime().nullable(),
  /** Someone typed the time, so the weekly classes do not change it. */
  opensAtByHand: z.boolean(),
  parts: z.array(z.object({ videoId: z.string(), durationSeconds: z.int().nullable() })),
  topics: z.array(localizedTextSchema),
});

/**
 * Answer of GET /staff/courses/:id/outline. With waiting changes it is the syllabus as it will be,
 * with the dates it would get now.
 */
export const outlineSchema = z.object({
  version: outlineVersion,
  /** Goes up with every change that waits. 0 when nothing was ever saved for later. */
  draftVersion: outlineVersion,
  hasDraft: z.boolean(),
  layout: layoutSchema,
  schedule: scheduleSchema.nullable(),
  /** The Question Bank class. Only its subjects can be added. */
  qbClassId: z.uuid(),
  subjects: z.array(
    z.object({
      /** The subject in this course. Its chapters belong to this id. */
      id: z.uuid(),
      /** The same subject in the Question Bank. */
      subjectId: z.uuid(),
      name: localizedTextSchema,
      chapters: z.array(
        z.object({
          id: z.uuid(),
          version: partVersion,
          title: localizedTextSchema,
          lectures: z.array(outlineLectureSchema),
        }),
      ),
    }),
  ),
});
export type Outline = z.infer<typeof outlineSchema>;

/** Body of PUT /staff/courses/:id/outline/layout. */
export const layoutRequestSchema = z.strictObject({
  version: outlineVersion,
  layout: layoutSchema,
});
export type LayoutRequest = z.infer<typeof layoutRequestSchema>;

/** Body of PUT /staff/courses/:id/outline/schedule. Empty: no weekly classes. */
export const scheduleRequestSchema = z.strictObject({
  version: outlineVersion,
  schedule: scheduleSchema.nullable(),
});
export type ScheduleRequest = z.infer<typeof scheduleRequestSchema>;

/** Every id of that part, each once, in the new order. */
const order = z.array(z.uuid()).min(1).max(1000).refine(unique);

/** Body of PUT /staff/courses/:id/outline/order. */
export const orderRequestSchema = z.discriminatedUnion("of", [
  z.strictObject({ of: z.literal("subjects"), version, ids: order }),
  z.strictObject({ of: z.literal("chapters"), version, courseSubjectId: z.uuid(), ids: order }),
  /** Lectures from other chapters of this course may be among them: they move here. */
  z.strictObject({ of: z.literal("lectures"), version, chapterId: z.uuid(), ids: order }),
]);
export type OrderRequest = z.infer<typeof orderRequestSchema>;

/** Body of POST /staff/courses/:id/subjects. */
export const newSubjectRequestSchema = z.strictObject({
  version: outlineVersion,
  /** Id of a Question Bank subject. */
  subjectId: z.uuid(),
});
export type NewSubjectRequest = z.infer<typeof newSubjectRequestSchema>;


const parts = z
  .array(
    z.strictObject({
      /** A YouTube link or id. */
      video: youtubeVideoSchema,
      durationSeconds: z.int().min(1).max(86_400).nullable(),
    }),
  )
  .max(20);
const topics = z.array(localizedText(200)).max(50);
/** A time typed by hand. Empty: the weekly classes decide. */
const typedTime = z.iso.datetime().refine(inThisCentury).nullable();
const chapterTitle = localizedText(200);
const lectureText = { title: localizedText(200), parts };

/** Body of POST /staff/courses/:id/chapters. */
export const newChaptersRequestSchema = z.strictObject({
  version,
  courseSubjectId: z.uuid(),
  titles: z.array(chapterTitle).min(1).max(100),
});
export type NewChaptersRequest = z.infer<typeof newChaptersRequestSchema>;

/** Body of PUT /staff/courses/:id/chapters/:chapterId, with the version of the chapter. */
export const chapterRequestSchema = z.strictObject({ version, title: chapterTitle });
export type ChapterRequest = z.infer<typeof chapterRequestSchema>;

/** Body of POST /staff/courses/:id/lectures. New lectures are paid ones. */
export const newLecturesRequestSchema = z.strictObject({
  version,
  chapterId: z.uuid(),
  lectures: z.array(z.strictObject(lectureText)).min(1).max(200),
});
export type NewLecturesRequest = z.infer<typeof newLecturesRequestSchema>;

/** Body of PUT /staff/courses/:id/lectures/:lectureId, with the version of the lecture. */
export const lectureRequestSchema = z.strictObject({
  version,
  ...lectureText,
  topics,
  opensAt: typedTime,
});
export type LectureRequest = z.infer<typeof lectureRequestSchema>;

/** Body of PUT /staff/courses/:id/lectures/:lectureId/free, with the version of the lecture. */
export const lectureFreeRequestSchema = z.strictObject({ version, isFree: z.boolean() });
export type LectureFreeRequest = z.infer<typeof lectureFreeRequestSchema>;

/** Answer of GET /staff/subject-usage. A subject that no course uses is left out. */
export const subjectUsageSchema = z.object({
  subjects: z.array(
    z.object({
      /** Id of a Question Bank subject. */
      subjectId: z.uuid(),
      /** Courses with it in their syllabus. Discarded ones do not count. */
      courses: z.int().min(1),
    }),
  ),
});
export type SubjectUsage = z.infer<typeof subjectUsageSchema>;

export const courseSubjectParamsSchema = z.object({ id: z.uuid(), courseSubjectId: z.uuid() });
export type CourseSubjectParams = z.infer<typeof courseSubjectParamsSchema>;
export const chapterParamsSchema = z.object({ id: z.uuid(), chapterId: z.uuid() });
export type ChapterParams = z.infer<typeof chapterParamsSchema>;
export const lectureParamsSchema = z.object({ id: z.uuid(), lectureId: z.uuid() });
export type LectureParams = z.infer<typeof lectureParamsSchema>;

// ---------- A course that has been on the site ----------

/**
 * The whole syllabus as someone wants it. Everything that is on the site has to be in it: removing
 * has routes of its own. Something new gets any new id from the page, to recognise it at the next
 * save. The database gives it its real one.
 */
export const outlineDraftSchema = z
  .strictObject({
    layout: layoutSchema,
    schedule: scheduleSchema.nullable(),
    subjects: z
      .array(
        z.strictObject({
          id: z.uuid(),
          subjectId: z.uuid(),
          chapters: z
            .array(
              z.strictObject({
                id: z.uuid(),
                title: unfinishedText(200),
                lectures: z
                  .array(
                    z.strictObject({
                      id: z.uuid(),
                      title: unfinishedText(200),
                      isFree: z.boolean(),
                      opensAt: typedTime,
                      parts,
                      topics,
                    }),
                  )
                  .max(1000),
              }),
            )
            .max(200),
        }),
      )
      .max(50),
  })
  .refine(({ subjects }) => {
    const chapters = subjects.flatMap((subject) => subject.chapters);
    const lectures = chapters.flatMap((chapter) => chapter.lectures);
    return unique([...subjects, ...chapters, ...lectures].map(({ id }) => id));
  });
export type OutlineDraft = z.infer<typeof outlineDraftSchema>;

/** Body of PUT /staff/courses/:id/outline. It waits until someone puts it on the site. */
export const outlineDraftRequestSchema = z.strictObject({
  version: outlineVersion,
  draftVersion: outlineVersion,
  value: outlineDraftSchema,
});
export type OutlineDraftRequest = z.infer<typeof outlineDraftRequestSchema>;

/** Answer of PUT /staff/courses/:id/outline: the numbers for the next save. */
export const outlineSavedSchema = z.object({ version, draftVersion: outlineVersion });
export type OutlineSaved = z.infer<typeof outlineSavedSchema>;

/**
 * Body of POST /staff/courses/:id/apply and /reset: exactly what the page is showing. For a Teacher
 * the listing stays as it is, whatever its number.
 */
export const courseVersionsSchema = z.strictObject({
  version,
  contentVersion: outlineVersion,
  listingVersion: outlineVersion,
  outlineVersion,
  outlineDraftVersion: outlineVersion,
});
export type CourseVersions = z.infer<typeof courseVersionsSchema>;

// ---------- Another class for a draft ----------

/** Query of GET /staff/courses/:id/class-change: the class it would move to. */
export const classChangeQuerySchema = z.object({ gradeId: z.uuid() });
export type ClassChangeQuery = z.infer<typeof classChangeQuerySchema>;

/** What would change. Nothing is saved yet. */
export const classChangePlanSchema = z.object({
  /** Send both numbers back with the change. */
  version,
  outlineVersion,
  subjects: z.array(
    z.object({
      id: z.uuid(),
      name: localizedTextSchema,
      chapters: z.int(),
      lectures: z.int(),
      /** The subject of the new class with the same name. Empty: none found. */
      suggestion: z.uuid().nullable(),
    }),
  ),
  /** The subjects of the new class. */
  choices: z.array(z.object({ id: z.uuid(), name: localizedTextSchema })),
});
export type ClassChangePlan = z.infer<typeof classChangePlanSchema>;

/** Body of POST /staff/courses/:id/class-change. */
export const classChangeRequestSchema = z.strictObject({
  version,
  outlineVersion,
  gradeId: z.uuid(),
  /** One decision for every subject of the course. */
  subjects: z
    .array(
      z.strictObject({
        id: z.uuid(),
        /** The subject of the new class that takes its place. Empty: remove it with everything in it. */
        replacement: z.uuid().nullable(),
      }),
    )
    .max(100)
    .refine((subjects) => unique(subjects.map(({ id }) => id))),
});
export type ClassChangeRequest = z.infer<typeof classChangeRequestSchema>;

/** Answer of POST /staff/courses/:id/class-change. */
export const classChangedSchema = z.object({ version, outlineVersion });
export type ClassChanged = z.infer<typeof classChangedSchema>;
