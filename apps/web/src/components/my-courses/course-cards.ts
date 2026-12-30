import { getTranslations } from "next-intl/server";
import { dashboardSettings, routes } from "@/config/site";
import type { Locale } from "@/i18n/config";
import { formatPercent, formatPrice } from "@/lib/format";
import { localize } from "@/lib/localized";
import { getCourses } from "@/lib/public-site";
import { formatMonthYear } from "@/lib/schedule-format";
import type { StudiedCourse } from "@/lib/study";
import type { EnrolledCourseCard } from "./enrolled-course-list";
import type { MoreCourseItem } from "./more-courses";

/** শিক্ষার্থীর কোর্সের card আর তার লেখা; "আমার কোর্স" আর Dashboard দুই জায়গায় */
export async function buildCourseCards(courses: StudiedCourse[], locale: Locale) {
  const t = await getTranslations("MyCourses");
  const cards = courses.map((course): EnrolledCourseCard => {
    const base = {
      slug: course.slug,
      name: localize(course.title, locale),
      kind: course.kind && { label: t(`kind.${course.kind}`), live: course.kind === "live" },
      imageUrl: course.imageUrl,
      progress:
        course.progressPercent === null
          ? null
          : { percent: course.progressPercent, text: formatPercent(course.progressPercent, locale) },
      href: routes.courseLearn(course.slug),
    };
    return course.status === "active"
      ? { ...base, status: "active", detailsHref: routes.courseSubjects(course.slug) }
      : {
          ...base,
          status: "old",
          endedText: course.endedAt && t("endedOn", { date: formatMonthYear(course.endedAt, locale) }),
          canWatch: course.canWatch,
        };
  });
  return {
    cards,
    labels: {
      progress: t("progress"),
      start: t("start"),
      continue: t("continue"),
      details: t("details"),
      watchLectures: t("watchLectures"),
      watchExpired: t("watchExpired"),
    },
  };
}

/** "এই শ্রেণির আরো কোর্স": যেগুলোতে ভর্তি নেই (MC-B08) */
export async function buildMoreCourses(mine: StudiedCourse[], gradeSlug: string | null, locale: Locale): Promise<MoreCourseItem[]> {
  if (!gradeSlug) return [];
  const t = await getTranslations("MyCourses");
  const mineSlugs = new Set(mine.map((course) => course.slug));
  return ((await getCourses()) ?? [])
    .filter((course) => course.gradeSlug === gradeSlug && !mineSlugs.has(course.slug))
    .slice(0, dashboardSettings.moreCoursesLimit)
    .map((course) => ({
      slug: course.slug,
      href: routes.courseDetail(course.slug),
      name: localize(course.title, locale),
      imageUrl: course.imageUrl,
      priceText: course.price === 0 ? t("free") : formatPrice(course.price, locale),
    }));
}
