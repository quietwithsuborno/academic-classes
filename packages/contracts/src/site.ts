import { z } from "zod";
import { type Display, displaySchema } from "./display.ts";
import { fileSchema } from "./files.ts";
import { type policyKeys, policyKeySchema } from "./public.ts";
import {
  localizedText,
  localizedTextSchema,
  plainText,
  slugSchema,
  unfinishedText,
} from "./text.ts";
import { youtubeVideoSchema } from "./youtube.ts";

// What the admin panel needs to manage the mentors and the site's own text.
// Requests are strict: a field that does not belong there is refused, not ignored.

/** The number the page last saw. When someone else saved in between, nothing is saved. */
const version = z.int32().min(1);
/** The same for changes that wait. 0 when nothing was ever saved for later. */
const draftVersion = z.int32().min(0);
const allDifferent = (values: unknown[]) => new Set(values).size === values.length;

/** Text that may be unfinished in a draft, and must be finished to be on the site. */
type Text = typeof localizedText | typeof unfinishedText;

/** Another website. Never "javascript:" or something that a browser reads differently. */
const httpsLink = z
  .string()
  .trim()
  .max(500)
  .regex(/^https:\/\/[^\s\\]+$/)
  .refine((link) => URL.canParse(link));

/** All ids in their new order. One that is missing means that the page was old. */
export const orderRequestSchema = z.strictObject({
  ids: z.array(z.uuid()).min(1).max(500).refine(allDifferent),
});
export type OrderRequest = z.infer<typeof orderRequestSchema>;

export const siteItemParamsSchema = z.object({ id: z.uuid() });
export type SiteItemParams = z.infer<typeof siteItemParamsSchema>;

// ---------- Subjects of mentors ----------

/** Answer of GET /staff/mentor-subjects, and of every change to them. */
export const mentorSubjectsSchema = z.object({
  subjects: z.array(
    z.object({
      id: z.uuid(),
      slug: z.string(),
      name: localizedTextSchema,
      /** Hidden mentors count too. A subject can only be deleted when it has none. */
      mentors: z.int(),
    }),
  ),
});
export type MentorSubjects = z.infer<typeof mentorSubjectsSchema>;

/** Body of POST /staff/mentor-subjects. */
export const newMentorSubjectSchema = z.strictObject({ slug: slugSchema, name: localizedText(60) });
export type NewMentorSubject = z.infer<typeof newMentorSubjectSchema>;

// ---------- Mentors ----------

/** Answer of GET /staff/mentors, in the Admin's order. */
export const staffMentorsSchema = z.object({
  mentors: z.array(
    z.object({
      id: z.uuid(),
      name: localizedTextSchema,
      subject: localizedTextSchema,
      photo: fileSchema.nullable(),
      /** Not on the site, also not on the page of a course. */
      isHidden: z.boolean(),
      /** The account of this mentor, if there is one. */
      teacherUserId: z.uuid().nullable(),
    }),
  ),
});
export type StaffMentors = z.infer<typeof staffMentorsSchema>;

const mentorName = 100;
const mentorUniversity = 150;

/** Body of POST /staff/mentors. A new mentor starts hidden. */
export const newMentorSchema = z.strictObject({
  slug: slugSchema,
  name: localizedText(mentorName),
  university: localizedText(mentorUniversity),
  subjectId: z.uuid(),
});
export type NewMentor = z.infer<typeof newMentorSchema>;

const mentorFields = (text: Text) => ({
  name: text(mentorName),
  university: text(mentorUniversity),
  subjectId: z.uuid(),
  photoFileId: z.uuid().nullable(),
  /** A year. The page counts from it. */
  teachingSince: z
    .int()
    .min(1950)
    .max(2100)
    .refine((year) => year <= new Date().getUTCFullYear())
    .nullable(),
  bio: text(3000).nullable(),
  introVideo: youtubeVideoSchema.nullable(),
  facebookUrl: httpsLink.nullable(),
  youtubeUrl: httpsLink.nullable(),
  education: z.array(text(200)).max(20),
  experience: z.array(text(200)).max(20),
  /** Only says who this is. It gives no right to work on a course. */
  teacherUserId: z.uuid().nullable(),
  isHidden: z.boolean(),
});
/** A mentor as it can be on the site. */
export const mentorContentSchema = z.strictObject(mentorFields(localizedText));
export type MentorContent = z.infer<typeof mentorContentSchema>;
/** The same while someone is still writing it. The video is a YouTube link or id. */
export const mentorDraftSchema = z.strictObject(mentorFields(unfinishedText));
export type MentorDraft = z.infer<typeof mentorDraftSchema>;

const mentorAnswer = z.object({ ...mentorDraftSchema.shape, introVideo: z.string().nullable() });

/** Answer of GET /staff/mentors/:id, and of every change to that mentor. */
export const staffMentorSchema = z.object({
  id: z.uuid(),
  slug: z.string(),
  version,
  live: mentorAnswer,
  photo: fileSchema.nullable(),
  /** Saved, but not on the site yet. */
  draft: mentorAnswer.nullable(),
  draftPhoto: fileSchema.nullable(),
  draftVersion,
});
export type StaffMentor = z.infer<typeof staffMentorSchema>;

/** Body of PUT /staff/mentors/:id. Saved as a draft: the site does not change. */
export const mentorDraftRequestSchema = z.strictObject({ draftVersion, value: mentorDraftSchema });
export type MentorDraftRequest = z.infer<typeof mentorDraftRequestSchema>;

/** Body of POST /staff/mentors/:id/apply and /reset: exactly what the page is showing. */
export const mentorVersionsSchema = z.strictObject({ version, draftVersion });
export type MentorVersions = z.infer<typeof mentorVersionsSchema>;

/** Answer of GET /staff/mentor-accounts: the people a mentor can be linked to. */
export const mentorAccountsSchema = z.object({
  teachers: z.array(z.object({ id: z.uuid(), name: z.string().nullable() })),
});
export type MentorAccounts = z.infer<typeof mentorAccountsSchema>;

// ---------- The site's own text, by tab ----------

/** A page of this site, or another website. "//name" and "/\name" would be another website too. */
const bannerLink = z.union([
  z
    .string()
    .trim()
    .max(500)
    .regex(/^\/(?![/\\])[^\s\\]*$/),
  httpsLink,
]);

const homeFields = (text: Text, alt: z.ZodType<string>) => ({
  /** In order. An image can be in one banner only. */
  banners: z
    .array(
      z
        .strictObject({
          placement: z.enum(["home", "courseList"]),
          fileId: z.uuid(),
          /** The words and the link are then those of the course. */
          courseId: z.uuid().nullable(),
          alt: alt.nullable(),
          href: bannerLink.nullable(),
          /** The banner is on the site until the end of this day in Dhaka. */
          lastDay: z.iso.date().nullable(),
          isHidden: z.boolean(),
        })
        .refine(({ courseId, alt, href }) => !courseId || (alt === null && href === null)),
    )
    .max(20)
    .refine((banners) => allDifferent(banners.map(({ fileId }) => fileId))),
  /** Empty: the page uses its own words. */
  hero: z
    .strictObject({
      eyebrow: text(80).nullable(),
      title: text(150),
      /** Has to be a part of the title. */
      highlight: text(150).nullable(),
      subtitle: text(300).nullable(),
    })
    .nullable(),
});
export const homeContentSchema = z.strictObject(homeFields(localizedText, plainText(1, 200)));
export const homeDraftSchema = z.strictObject(homeFields(unfinishedText, plainText(0, 200)));

const faqFields = (text: Text) => ({
  faqs: z.array(z.strictObject({ question: text(300), answer: text(2000) })).max(50),
});
export const faqsContentSchema = z.strictObject(faqFields(localizedText));
/** One without any text at all is left out when it goes to the site. */
export const faqsDraftSchema = z.strictObject(faqFields(unfinishedText));

const policyFields = (text: Text) => ({
  isPublished: z.boolean(),
  /** "In short", one line each. */
  summary: z.array(text(500)).max(20),
  sections: z
    .array(
      z.strictObject({
        /** The part of the address behind the "#". Left out for a new section: the API makes one. */
        id: slugSchema.optional(),
        title: text(200),
        points: z.array(text(2000).extend({ linkTo: policyKeySchema.optional() })).max(50),
      }),
    )
    .max(50)
    .refine((sections) => allDifferent(sections.flatMap(({ id }) => id ?? []))),
});
const eachPolicy = <T extends z.ZodType>(policy: T) =>
  z.strictObject({ privacy: policy, refund: policy, terms: policy } satisfies Record<
    (typeof policyKeys)[number],
    T
  >);
export const policiesContentSchema = eachPolicy(z.strictObject(policyFields(localizedText)));
/** A section without any text at all is left out when it goes to the site. */
export const policiesDraftSchema = eachPolicy(z.strictObject(policyFields(unfinishedText)));

const digits = (text: string) =>
  text
    .replace(/[০-৯]/g, (digit) => String(digit.charCodeAt(0) - 0x09e6))
    .replace(/[\s().-]/g, "");
const number = (pattern: RegExp) =>
  z
    .string()
    .trim()
    .max(40)
    .transform(digits)
    .pipe(z.string().regex(pattern));

const contactFields = (text: Text) => ({
  /** Whatever is empty here is not on the site. */
  contact: z.strictObject({
    /** A mobile number of Bangladesh: 01XXXXXXXXX, also when it was written with 88 in front. */
    whatsapp: number(/^(\+?88)?01[3-9]\d{8}$/)
      .transform((value) => value.slice(-11))
      .pipe(z.string())
      .nullable(),
    /** Any number people can call, so a short one or one abroad too. */
    phone: number(/^\+?\d{3,15}$/).nullable(),
    email: z.string().trim().max(200).pipe(z.email()).nullable(),
    address: text(300).nullable(),
    officeHours: text(200).nullable(),
    tradeLicenseNumber: plainText(1, 100).nullable(),
  }),
  socialLinks: z.strictObject({
    facebookPage: httpsLink.nullable(),
    facebookGroup: httpsLink.nullable(),
    youtube: httpsLink.nullable(),
  }),
  externalLinks: z.strictObject({ booksAndStationery: httpsLink.nullable() }),
});
export const contactContentSchema = z.strictObject(contactFields(localizedText));
export const contactDraftSchema = z.strictObject(contactFields(unfinishedText));

/** The tabs under "Site text". Each has its own changes that wait. */
export const siteTabs = ["home", "faqs", "policies", "contact", "display"] as const;
export type SiteTab = (typeof siteTabs)[number];

export type SiteDrafts = {
  home: z.infer<typeof homeDraftSchema>;
  faqs: z.infer<typeof faqsDraftSchema>;
  policies: z.infer<typeof policiesDraftSchema>;
  contact: z.infer<typeof contactDraftSchema>;
  display: Display;
};
export const siteDraftSchemas: { [Tab in SiteTab]: z.ZodType<SiteDrafts[Tab]> } = {
  home: homeDraftSchema,
  faqs: faqsDraftSchema,
  policies: policiesDraftSchema,
  contact: contactDraftSchema,
  display: displaySchema,
};

/**
 * Answer of GET /staff/site-drafts/:tab, and of every change to that tab. What is on the site
 * changes only together with the draft, so one version guards both.
 */
export const siteDraftSchema = <T>(value: z.ZodType<T>) =>
  z.object({
    version: draftVersion,
    live: value,
    /** Saved, but not on the site yet. */
    draft: value.nullable(),
    /** The images that "live" and "draft" name. */
    images: z.array(fileSchema),
  });
export type SiteDraft<T> = {
  version: number;
  live: T;
  draft: T | null;
  images: z.infer<typeof fileSchema>[];
};

/** Body of PUT /staff/site-drafts/:tab. Saved as a draft: the site does not change. */
export const siteDraftRequestSchema = <T>(value: z.ZodType<T>) =>
  z.strictObject({ version: draftVersion, value });
export type SiteDraftRequest<T> = { version: number; value: T };

/** Body of POST /staff/site-drafts/:tab/apply and /reset: exactly what the page is showing. */
export const siteDraftVersionSchema = z.strictObject({ version: draftVersion });
export type SiteDraftVersion = z.infer<typeof siteDraftVersionSchema>;
