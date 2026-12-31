import { z } from "zod";
import { fileSchema } from "./files.ts";
import { userStatuses } from "./identity.ts";
import { layoutSchema } from "./learning.ts";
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
/** The same for changes that wait. 0 when nothing was ever saved for later. */
const draftVersion = z.int32().min(0);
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
      /** 1 and 2: recorded. 3: recorded, opens on dates. 4: live. */
      layout: layoutSchema,
      /** Empty: never on the site yet. */
      firstPublishedAt: time.nullable(),
      updatedAt: time,
    }),
  ),
  more: z.boolean(),
});
export type CourseList = z.infer<typeof courseListSchema>;

/** Answer of GET /staff-members/:id/courses: where this Teacher works now. */
export const coursesOfTeacherSchema = z.object({
  courses: z.array(
    z.object({
      id: z.uuid(),
      title: localizedTextSchema,
      grade: gradeNameSchema,
      status: courseStatusSchema,
      assignedAt: time,
    }),
  ),
});
export type CoursesOfTeacher = z.infer<typeof coursesOfTeacherSchema>;

const courseTitle = localizedText(150);

const contentFields = <Video extends z.ZodType>(text: typeof unfinishedText, video: Video) => ({
  description: text(5000).nullable(),
  overviewVideo: video.nullable(),
  features: z.array(localizedText(200)).max(30),
  faqs: z.array(z.strictObject({ question: text(300), answer: text(2000) })).max(30),
});
/** What a Teacher may change too, as it can be on the site. */
export const courseContentSchema = z.strictObject(contentFields(localizedText, youtubeVideoSchema));
export type CourseContent = z.infer<typeof courseContentSchema>;
/** The same while someone is still writing it. The video is a YouTube link or id. */
export const courseContentDraftSchema = z.strictObject(
  contentFields(unfinishedText, youtubeVideoSchema),
);
export type CourseContentDraft = z.infer<typeof courseContentDraftSchema>;

const listingFields = (title: ReturnType<typeof unfinishedText>) => ({
  title,
  slug: slugSchema,
  mentorIds: z.array(z.uuid()).max(30).refine(unique),
  priceTaka: z.int().min(0).max(1_000_000).nullable(),
  display: courseDisplaySchema,
  /** From POST /staff/files, for "courseImage". Only who uploaded an image can put it here. */
  imageFileId: z.uuid().nullable(),
});
/** What only the people who run courses may change, as it can be on the site. */
export const courseListingSchema = z.strictObject(listingFields(courseTitle));
export type CourseListing = z.infer<typeof courseListingSchema>;
export const courseListingDraftSchema = z.strictObject(listingFields(unfinishedText(150)));
export type CourseListingDraft = z.infer<typeof courseListingDraftSchema>;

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
  image: fileSchema.nullable(),
  /**
   * Saved, but not on the site yet. Only for a course that has been on the site: everything above
   * is what the site shows. The listing stays empty for a Teacher.
   */
  drafts: z.object({
    content: z.strictObject(contentFields(unfinishedText, z.string())).nullable(),
    contentVersion: draftVersion,
    listing: courseListingDraftSchema.nullable(),
    /** The image of the waiting listing. */
    image: fileSchema.nullable(),
    listingVersion: draftVersion,
  }),
  /** What is still missing for the site. */
  missing: z.array(z.enum(publishNeeds)),
  firstPublishedAt: time.nullable(),
  createdAt: time,
  updatedAt: time,
});
export type CourseDetails = z.infer<typeof courseDetailsSchema>;

export const courseParamsSchema = z.object({ id: z.uuid() });
export type CourseParams = z.infer<typeof courseParamsSchema>;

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

/**
 * Body of POST /staff/courses/:id/copy. The class, text, image, mentors and syllabus come along.
 * The price, the dates and the Teachers do not.
 */
export const copyCourseRequestSchema = z.strictObject({ title: courseTitle, slug: slugSchema });
export type CopyCourseRequest = z.infer<typeof copyCourseRequestSchema>;

/** Answer of POST /staff/courses/:id/copy. */
export const copiedCourseSchema = z.object({
  ...newCourseSchema.shape,
  /** The course had an image, but it could not be copied. Everything else is there. */
  imageFailed: z.boolean(),
});
export type CopiedCourse = z.infer<typeof copiedCourseSchema>;

/**
 * Body of PUT /staff/courses/:id/content. In a draft it is saved at once and must be complete. In a
 * course that has been on the site it waits until someone puts it there.
 */
export const courseContentRequestSchema = z.strictObject({
  version,
  /** "contentVersion" of the course. */
  draftVersion,
  ...courseContentDraftSchema.shape,
});
export type CourseContentRequest = z.infer<typeof courseContentRequestSchema>;

/** Body of PUT /staff/courses/:id/listing. It works the same way. */
export const courseListingRequestSchema = z.strictObject({
  version,
  /** "listingVersion" of the course. */
  draftVersion,
  ...courseListingDraftSchema.shape,
});
export type CourseListingRequest = z.infer<typeof courseListingRequestSchema>;

/** Answer of both: the numbers for the next save. */
export const courseSavedSchema = z.object({ version, draftVersion });
export type CourseSaved = z.infer<typeof courseSavedSchema>;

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
  /** From POST /staff/files, for "gradeIcon". */
  iconFileId: z.uuid().nullable(),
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
      icon: fileSchema.nullable(),
      /** Saved, but not on the site yet. */
      draft: gradeDraftSchema.nullable(),
      draftIcon: fileSchema.nullable(),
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
