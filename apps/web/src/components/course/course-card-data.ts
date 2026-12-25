import { getTranslations } from "next-intl/server";
import { routes } from "@/config/site";
import type { Locale } from "@/i18n/config";
import { formatDecimal, formatPrice } from "@/lib/format";
import { localize } from "@/lib/localized";
import { getDisplay } from "@/lib/public-site";
import type { Course, Grade } from "@/lib/types";
import type { CourseCardData } from "./course-card";

// Course card-এর সব লেখা server-এ চালু ভাষায় তৈরি (D-32)।
// Home-এর কোর্সসমূহ আর Course list (P-02) — দুই জায়গায় একই card, তাই একই function (D-64)।
// ঐচ্ছিক তথ্য Admin-এর "যা দেখাবে" থেকে চালু/বন্ধ (D-31, L-B11, D-291)।

/** শ্রেণির slug → চালু ভাষায় নাম ("ssc" → "এসএসসি") */
export function getGradeNames(grades: Grade[], locale: Locale): Record<string, string> {
  return Object.fromEntries(
    grades.map((grade) => [grade.slug, localize(grade.name, locale)])
  );
}

export const getGradeName = (course: Course, gradeNames: Record<string, string>, locale: Locale): string =>
  gradeNames[course.gradeSlug] ?? (course.gradeName ? localize(course.gradeName, locale) : course.gradeSlug);

export async function buildCourseCards(
  courses: Course[],
  gradeNames: Record<string, string>,
  locale: Locale
): Promise<CourseCardData[]> {
  const t = await getTranslations("Courses");
  const td = await getTranslations("CourseDetail.delivery");
  const { courseList } = await getDisplay();

  return courses.map((course) => {
    const isFree = course.price === 0;
    const meta: string[] = [];
    if (courseList.showLectureCount && course.lectureCount > 0) {
      meta.push(t("lectures", { count: course.lectureCount }));
    }
    if (courseList.showRating && course.rating > 0) {
      meta.push(t("rating", { rating: formatDecimal(course.rating, locale) }));
    }
    if (courseList.showEnrolledCount && course.enrolledCount > 0) {
      meta.push(t("enrolled", { count: course.enrolledCount }));
    }

    return {
      id: course.id,
      gradeSlug: course.gradeSlug,
      isFree,
      title: localize(course.title, locale),
      gradeName: courseList.showGradeTag ? getGradeName(course, gradeNames, locale) : null,
      deliveryText: courseList.showDeliveryType && course.deliveryType ? td(course.deliveryType) : null,
      imageUrl: course.imageUrl,
      href: routes.courseDetail(course.slug),
      badgeText: courseList.showPriceBadge ? t(isFree ? "badgeFree" : "badgePaid") : null,
      priceText: isFree ? t("priceFree") : formatPrice(course.price, locale),
      meta,
    };
  });
}
