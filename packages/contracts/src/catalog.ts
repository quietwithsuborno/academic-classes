import { z } from "zod";
import { userStatuses } from "./identity.ts";
import {
  localizedText,
  localizedTextSchema,
  plainText,
  slugSchema,
  unfinishedText,
} from "./text.ts";
import { youtubeVideoSchema } from "./youtube.ts";

// What the admin panel needs to manage courses and the classes of the site.
// Requests are strict: a field that does not belong there is refused, not ignored.

const time = z.iso.datetime();
/** The number the page last saw. When someone else saved in between, nothing is saved. */
const version = z.int32().min(1);
const unique = (ids: string[]) => new Set(ids).size === ids.length;

/** Answer of every change. The page sends this number with its next one. */
export const versionSchema = z.object({ version });
export type Version = z.infer<typeof versionSchema>;

/** Body of a change that needs nothing else, such as POST /staff/courses/:id/publish. */
export const versionRequestSchema = z.strictObject({ version });

// ---------- Courses ----------

export const courseStatuses = ["draft", "published", "archived", "discarded"] as const;
export const courseStatusSchema = z.enum(courseStatuses);
export type CourseStatus = z.infer<typeof courseStatusSchema>;

const shown = z.boolean().optional();
/**
 * What this one course shows differently from the rest of the site. What a course page must always
 * show, such as the price, has no name here, so it cannot be switched off.
 */
export const courseDisplaySchema = z.strictObject({
  showGradeTag: shown,
  showPriceBadge: shown,
  showFeatures: shown,
  showLectureCount: shown,
  showRating: shown,
  showEnrolledCount: shown,
  showMentors: shown,
  showFaqs: shown,
});
export type CourseDisplay = z.infer<typeof courseDisplaySchema>;

const gradeNameSchema = z.object({ id: z.uuid(), name: localizedTextSchema });

/** Query of GET /staff/courses. */
export const courseListQuerySchema = z.object({
  /** Left out: everything except the discarded ones. */
  status: courseStatusSchema.optional(),
  grade: z.uuid().optional(),
  /** A part of the name or the address. */
  search: plainText(1, 100).optional(),
  /** The id of the last course already shown, to get the older ones. */
  after: z.uuid().optional(),
});
export type CourseListQuery = z.infer<typeof courseListQuerySchema>;

/** Newest first. A Teacher gets only the courses that person is assigned to. */
export const courseListSchema = z.object({
  courses: z.array(
    z.object({
      id: z.uuid(),
      title: localizedTextSchema,
      slug: z.string().nullable(),
      grade: gradeNameSchema,
      /** Empty: nobody has decided yet. 0: free. */
      priceTaka: z.int().nullable(),
      status: courseStatusSchema,
      updatedAt: time,
    }),
  ),
  more: z.boolean(),
});
export type CourseList = z.infer<typeof courseListSchema>;

/** What a course needs before it can be on the site. */
export const publishNeeds = ["description", "image", "priceTaka"] as const;
export type PublishNeed = (typeof publishNeeds)[number];

/** Answer of GET /staff/courses/:id. */
export const courseDetailsSchema = z.object({
  id: z.uuid(),
  version,
  status: courseStatusSchema,
  /** "manage": the whole course. "teach": the text and the syllabus of an assigned course. */
  access: z.enum(["manage", "teach"]),
  /** Empty only for a discarded course. */
  slug: z.string().nullable(),
  title: localizedTextSchema,
  grade: gradeNameSchema,
  description: localizedTextSchema.nullable(),
  overviewVideoId: z.string().nullable(),
  features: z.array(localizedTextSchema),
  faqs: z.array(z.object({ question: localizedTextSchema, answer: localizedTextSchema })),
  mentorIds: z.array(z.uuid()),
  priceTaka: z.int().nullable(),
  display: courseDisplaySchema,
  /** What is still missing for the site. */
  missing: z.array(z.enum(publishNeeds)),
  firstPublishedAt: time.nullable(),
  createdAt: time,
  updatedAt: time,
});
export type CourseDetails = z.infer<typeof courseDetailsSchema>;

export const courseParamsSchema = z.object({ id: z.uuid() });
export type CourseParams = z.infer<typeof courseParamsSchema>;

const courseTitle = localizedText(150);

/** Body of POST /staff/courses. */
export const newCourseRequestSchema = z.strictObject({
  title: courseTitle,
  slug: slugSchema,
  gradeId: z.uuid(),
});
export type NewCourseRequest = z.infer<typeof newCourseRequestSchema>;

/** Answer of POST /staff/courses. */
export const newCourseSchema = z.object({ id: z.uuid(), version });
export type NewCourse = z.infer<typeof newCourseSchema>;

/** Body of PUT /staff/courses/:id/content: what a Teacher may change too. */
export const courseContentRequestSchema = z.strictObject({
  version,
  description: localizedText(5000).nullable(),
  /** A YouTube link or id. */
  overviewVideo: youtubeVideoSchema.nullable(),
  features: z.array(localizedText(200)).max(30),
  faqs: z
    .array(z.strictObject({ question: localizedText(300), answer: localizedText(2000) }))
    .max(30),
});
export type CourseContentRequest = z.infer<typeof courseContentRequestSchema>;

/** Body of PUT /staff/courses/:id/listing. */
export const courseListingRequestSchema = z.strictObject({
  version,
  title: courseTitle,
  slug: slugSchema,
  mentorIds: z.array(z.uuid()).max(30).refine(unique),
  priceTaka: z.int().min(0).max(1_000_000).nullable(),
  display: courseDisplaySchema,
});
export type CourseListingRequest = z.infer<typeof courseListingRequestSchema>;

/** Body of POST /staff/courses/:id/restore. The old address may belong to another course by now. */
export const restoreCourseRequestSchema = z.strictObject({ version, slug: slugSchema });
export type RestoreCourseRequest = z.infer<typeof restoreCourseRequestSchema>;

// ---------- Who works on a course ----------

/** Answer of GET /staff/courses/:id/teachers. */
export const courseTeachersSchema = z.object({
  teachers: z.array(
    z.object({
      id: z.uuid(),
      name: z.string(),
      email: z.string(),
      avatarUrl: z.string().nullable(),
      status: z.enum(userStatuses),
      assignedAt: time,
    }),
  ),
});
export type CourseTeachers = z.infer<typeof courseTeachersSchema>;

export const courseTeacherParamsSchema = z.object({ id: z.uuid(), userId: z.uuid() });
export type CourseTeacherParams = z.infer<typeof courseTeacherParamsSchema>;

// ---------- Classes, as the site shows them ----------

export const institutions = ["school", "college"] as const;

const gradeFields = {
  institution: z.enum(institutions),
  /** Science, Humanities and so on. */
  hasGroups: z.boolean(),
};
const gradeName = 60;
const gradeDescription = 200;

/** What "put it on the site" needs. */
export const gradeContentSchema = z.strictObject({
  ...gradeFields,
  name: localizedText(gradeName),
  description: localizedText(gradeDescription),
  isHidden: z.boolean(),
});
export type GradeContent = z.infer<typeof gradeContentSchema>;

/** The same while someone is still writing it. */
export const gradeDraftSchema = z.strictObject({
  ...gradeContentSchema.shape,
  name: unfinishedText(gradeName),
  description: unfinishedText(gradeDescription),
});
export type GradeDraft = z.infer<typeof gradeDraftSchema>;

const draftVersion = z.int32().min(0);

/** Answer of GET /staff/grades. */
export const gradeListSchema = z.object({
  grades: z.array(
    z.object({
      ...gradeFields,
      id: z.uuid(),
      version,
      slug: z.string(),
      name: localizedTextSchema,
      description: localizedTextSchema,
      isHidden: z.boolean(),
      qbClassId: z.uuid(),
      /** Saved, but not on the site yet. */
      draft: gradeDraftSchema.nullable(),
      /** 0 when nobody has written a draft yet. */
      draftVersion,
    }),
  ),
});
export type GradeList = z.infer<typeof gradeListSchema>;

/** Body of POST /staff/grades. A new class starts hidden. */
export const newGradeRequestSchema = z.strictObject({
  ...gradeFields,
  slug: slugSchema,
  name: localizedText(gradeName),
  description: localizedText(gradeDescription),
  /** The Question Bank class with its subjects. It cannot be changed later. */
  qbClassId: z.uuid(),
});
export type NewGradeRequest = z.infer<typeof newGradeRequestSchema>;

/** Body of PUT /staff/grades/:id. Saved as a draft: the site does not change. */
export const gradeDraftRequestSchema = z.strictObject({ draftVersion, value: gradeDraftSchema });
export type GradeDraftRequest = z.infer<typeof gradeDraftRequestSchema>;

/** Body of POST /staff/grades/:id/apply and /reset: exactly what the page is showing. */
export const gradeVersionsSchema = z.strictObject({ version, draftVersion });
export type GradeVersions = z.infer<typeof gradeVersionsSchema>;
