import { z } from "zod";
import { courseDisplaySchema, institutions } from "./catalog.ts";
import { displaySchema } from "./display.ts";
import { fileSchema } from "./files.ts";
import { layoutSchema } from "./learning.ts";
import { localizedTextSchema, slugSchema } from "./text.ts";

// What the public site shows. Anyone can read these answers, so nothing here may come from a draft
// or name a member of staff, and no lecture says which video it is.

const imageSchema = fileSchema.omit({ id: true });

/** An address in a request. It may be an old one of the same course. */
export const slugParamsSchema = z.object({ slug: slugSchema });
export type SlugParams = z.infer<typeof slugParamsSchema>;

// ---------- Classes and courses ----------

/** Answer of GET /grades, in the Admin's order. */
export const publicGradesSchema = z.object({
  grades: z.array(
    z.object({
      id: z.uuid(),
      slug: z.string(),
      name: localizedTextSchema,
      description: localizedTextSchema,
      icon: imageSchema.nullable(),
      institution: z.enum(institutions),
      hasGroups: z.boolean(),
    }),
  ),
});
export type PublicGrades = z.infer<typeof publicGradesSchema>;

const publicCourseSchema = z.object({
  id: z.uuid(),
  slug: z.string(),
  title: localizedTextSchema,
  /** Here too, because the class itself may be hidden. */
  grade: z.object({ slug: z.string(), name: localizedTextSchema }),
  /** Only to show. Buying reads the price again. */
  priceTaka: z.int(),
  image: imageSchema,
  /** In the Admin's order. A hidden mentor is not in GET /mentors. */
  mentorIds: z.array(z.uuid()),
});

/** Answer of GET /courses: every course on the site, in the Admin's order and then newest first. */
export const publicCoursesSchema = z.object({ courses: z.array(publicCourseSchema) });
export type PublicCourses = z.infer<typeof publicCoursesSchema>;

/** Answer of GET /courses/:slug. "slug" is the address of today, also when an old one was asked for. */
export const publicCourseDetailsSchema = z.object({
  ...publicCourseSchema.shape,
  description: localizedTextSchema,
  overviewVideoId: z.string().nullable(),
  features: z.array(localizedTextSchema),
  faqs: z.array(z.object({ question: localizedTextSchema, answer: localizedTextSchema })),
  /** What this course shows differently from the rest of the site. */
  display: courseDisplaySchema,
});
export type PublicCourseDetails = z.infer<typeof publicCourseDetailsSchema>;

/** Answer of GET /courses/:slug/syllabus. */
export const publicSyllabusSchema = z.object({
  layout: layoutSchema,
  subjects: z.array(
    z.object({
      id: z.uuid(),
      name: localizedTextSchema,
      chapters: z.array(
        z.object({
          id: z.uuid(),
          title: localizedTextSchema,
          lectures: z.array(
            z.object({
              id: z.uuid(),
              title: localizedTextSchema,
              /** Can be watched after logging in: GET /lectures/:id/video. */
              isFree: z.boolean(),
              /** Layout 3: when it opens. */
              opensAt: z.iso.datetime().nullable(),
              /** How many videos it has. 0: none yet. */
              parts: z.int(),
              /** Of all its videos together. Empty when one of them is not known. */
              durationSeconds: z.int().nullable(),
              topics: z.array(localizedTextSchema),
            }),
          ),
        }),
      ),
    }),
  ),
});
export type PublicSyllabus = z.infer<typeof publicSyllabusSchema>;

/** Answer of GET /course-totals, for the cards of the courses on the site. */
export const courseTotalsSchema = z.object({
  courses: z.array(z.object({ courseId: z.uuid(), layout: layoutSchema, lectures: z.int() })),
});
export type CourseTotals = z.infer<typeof courseTotalsSchema>;

export const lectureVideoParamsSchema = z.object({ id: z.uuid() });
export type LectureVideoParams = z.infer<typeof lectureVideoParamsSchema>;

/** Answer of GET /lectures/:id/video: YouTube ids, to be played one after the other. */
export const lectureVideoSchema = z.object({ videoIds: z.array(z.string()).min(1) });
export type LectureVideo = z.infer<typeof lectureVideoSchema>;

// ---------- Mentors ----------

const publicMentorSchema = z.object({
  id: z.uuid(),
  slug: z.string(),
  name: localizedTextSchema,
  subject: z.object({ slug: z.string(), name: localizedTextSchema }),
  university: localizedTextSchema,
  photo: imageSchema,
});

/** Answer of GET /mentors, in the Admin's order. */
export const publicMentorsSchema = z.object({ mentors: z.array(publicMentorSchema) });
export type PublicMentors = z.infer<typeof publicMentorsSchema>;

/** Answer of GET /mentors/:slug. */
export const publicMentorDetailsSchema = z.object({
  ...publicMentorSchema.shape,
  bio: localizedTextSchema.nullable(),
  /** The year. The page counts from it. */
  teachingSince: z.int().nullable(),
  introVideoId: z.string().nullable(),
  facebookUrl: z.string().nullable(),
  youtubeUrl: z.string().nullable(),
  education: z.array(localizedTextSchema),
  experience: z.array(localizedTextSchema),
});
export type PublicMentorDetails = z.infer<typeof publicMentorDetailsSchema>;

// ---------- The rest of the site ----------

/** The words at the top of the home page. */
export const heroSchema = z.object({
  eyebrow: localizedTextSchema.nullable(),
  title: localizedTextSchema,
  /** The part of the title in the brand colour, exactly as it is written there. */
  highlight: localizedTextSchema.nullable(),
  subtitle: localizedTextSchema.nullable(),
});
export type Hero = z.infer<typeof heroSchema>;

/** How to reach the people behind the site. Whatever is empty is not shown. */
export const siteContactSchema = z.object({
  whatsapp: z.string().nullable(),
  phone: z.string().nullable(),
  email: z.string().nullable(),
  address: localizedTextSchema.nullable(),
  officeHours: localizedTextSchema.nullable(),
  tradeLicenseNumber: z.string().nullable(),
});
export const socialLinksSchema = z.object({
  facebookPage: z.string().nullable(),
  facebookGroup: z.string().nullable(),
  youtube: z.string().nullable(),
});
export const externalLinksSchema = z.object({ booksAndStationery: z.string().nullable() });

/** Answer of GET /site. */
export const publicSiteSchema = z.object({
  /** Empty until someone writes it: the page then uses its own words. */
  hero: heroSchema.nullable(),
  banners: z.array(
    z.object({
      id: z.uuid(),
      placement: z.enum(["home", "courseList"]),
      image: imageSchema,
      /** With a course the words and the link are those of the course. Not on the site: no banner. */
      courseId: z.uuid().nullable(),
      alt: z.string().nullable(),
      href: z.string().nullable(),
    }),
  ),
  faqs: z.array(
    z.object({ id: z.uuid(), question: localizedTextSchema, answer: localizedTextSchema }),
  ),
  contact: siteContactSchema,
  socialLinks: socialLinksSchema,
  externalLinks: externalLinksSchema,
  /** Everything a page can show or leave out, with the defaults filled in. */
  display: displaySchema,
});
export type PublicSite = z.infer<typeof publicSiteSchema>;

export const policyKeys = ["privacy", "refund", "terms"] as const;
export const policyKeySchema = z.enum(policyKeys);
export const policyParamsSchema = z.object({ key: policyKeySchema });
export type PolicyParams = z.infer<typeof policyParamsSchema>;

export const policyContentSchema = z.object({
  /** "In short", one line each. */
  summary: z.array(localizedTextSchema),
  sections: z.array(
    z.object({
      /** The part of the address behind the "#". */
      id: z.string(),
      title: localizedTextSchema,
      points: z.array(
        localizedTextSchema.extend({ linkTo: policyKeySchema.optional() }),
      ),
    }),
  ),
});
export type PolicyContent = z.infer<typeof policyContentSchema>;

/** Answer of GET /policies/:key. One that is not published yet is not found. */
export const publicPolicySchema = z.object({
  updatedAt: z.iso.datetime(),
  ...policyContentSchema.shape,
});
export type PublicPolicy = z.infer<typeof publicPolicySchema>;
