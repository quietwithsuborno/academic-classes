import { z } from "zod";
import type { CourseDisplay } from "./catalog.ts";

// What each page of the site shows. Only what a page can do without has a name here. What it must
// always show, such as the price or the button to buy, has none, so it cannot be switched off.

/** By page, with what the site shows until an Admin changes it. */
export const displayDefaults = {
  everyPage: {
    showMentorsLink: true,
    showBooksLink: true,
    showEbooksLink: true,
    showWhatsappButton: true,
    /** The three buttons at the bottom of a phone. */
    showBottomBar: true,
    showFooterIntro: true,
    showLanguageSwitch: true,
    showThemeSwitch: true,
  },
  home: {
    showBanners: true,
    /** The words above and below the title. */
    showHeroTexts: true,
    showGradeDescriptions: true,
    showStudentCount: true,
    showCourseCount: true,
    showMentorCount: true,
    showLectureCount: true,
    showMentors: true,
    showReviews: true,
    showReviewPhotos: true,
    showFaqs: true,
  },
  /** The list of courses, and the card of a course wherever there is one. */
  courseList: {
    showGradeTag: true,
    showPriceBadge: true,
    showLectureCount: true,
    showRating: true,
    showEnrolledCount: true,
    /** Recorded or live. */
    showDeliveryType: false,
    showBanners: true,
    showResultCount: true,
    showShareButton: true,
  },
  /** The page of one course. A course can differ from this: see courseDisplaySchema. */
  course: {
    showGradeTag: true,
    showPriceBadge: true,
    showRating: true,
    showEnrolledCount: true,
    showFeatures: true,
    showLectureCount: true,
    showLectureMinutes: true,
    showLectureTopics: true,
    showMentors: true,
    showRoutine: true,
    showRoutinePdf: true,
    showFaqs: true,
    /** The video about how to buy. */
    showBuyingVideo: true,
    showMoreCourses: true,
  } satisfies Required<CourseDisplay> & Record<string, boolean>,
  mentor: {
    showUniversity: true,
    showYearsOfTeaching: true,
    showCourseCount: true,
    showBio: true,
    showIntroVideo: true,
    showEducation: true,
    showExperience: true,
    showSocialLinks: true,
    showCourses: true,
    showMoreMentors: true,
    showSubjectFilter: true,
  },
  contact: {
    showForm: true,
    showMap: true,
    showOfficeHours: true,
  },
};
export type Display = typeof displayDefaults;

type Page = keyof Display;

/** A name that is left out has its default. */
function schemaOf(objectOf: typeof z.object | typeof z.strictObject) {
  const pages = Object.entries(displayDefaults).map(([page, names]) => {
    const fields = Object.entries(names).map(([name, shown]) => [name, z.boolean().default(shown)]);
    return [page, objectOf(Object.fromEntries(fields)).prefault({})];
  });
  return objectOf(Object.fromEntries(pages)) as unknown as z.ZodType<Display>;
}
/** Refuses a name it does not know, so nobody believes that they switched something off. */
export const displaySchema = schemaOf(z.strictObject);
/** For what was saved before: a name that is gone since then must not break the site. */
export const savedDisplaySchema = schemaOf(z.object);

/** Only what is different, so that a better default later reaches everything nobody changed. */
export function displayDifferences(display: Display): Partial<Record<Page, object>> {
  const pages = Object.entries(displayDefaults).map(([page, defaults]) => {
    const names = Object.entries(display[page as Page]);
    return [page, Object.fromEntries(names.filter(([name, shown]) => shown !== defaults[name as never]))];
  });
  return Object.fromEntries(pages.filter(([, names]) => Object.keys(names as object).length > 0));
}
