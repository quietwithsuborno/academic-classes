import type { Metadata } from "next";
import { connection } from "next/server";
import { getLocale, getTranslations } from "next-intl/server";
import { EnrolledCourseList, type EnrolledCourseCard } from "@/components/my-courses/enrolled-course-list";
import { MoreCourses } from "@/components/my-courses/more-courses";
import { MyCoursesTabs } from "@/components/my-courses/my-courses-tabs";
import { dashboardSettings, routes, siteConfig } from "@/config/site";
import { defaultLocale, isLocale, type Locale } from "@/i18n/config";
import { courseListHref } from "@/lib/course-filters";
import { formatNumber, formatPercent, formatPrice } from "@/lib/format";
import { localize } from "@/lib/localized";
import { requireStudent } from "@/lib/mock-data/auth";
import { getMockCourseDetail } from "@/lib/mock-data/course-details";
import { getMockCourses } from "@/lib/mock-data/courses";
import { getMockEnrolledCourses } from "@/lib/mock-data/enrolled-courses";
import { getMockProfile } from "@/lib/mock-data/profile";
import { formatMonthYear } from "@/lib/schedule-format";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("MyCourses");
  return { title: `${t("pageTitle")} | ${siteConfig.name}` };
}

// Portal-এর page-এর ভেতরের navigation-ও cookie-নির্ভর আর blocking (D-142)
export const instant = false;

// D-02 আমার কোর্স (spec 7, wireframe 01–04): শিরোনাম (desktop-এ নিচে মোট সংখ্যা), "চলমান"/"পুরোনো" tab,
// student-এর কোর্সের card, নিচে হালকা "এই শ্রেণির আরো কোর্স"। Student ছাড়া কেউ আসে না, তাই তালিকা কখনো
// পুরো খালি না (D-B17, MC-B06)।
export default async function MyCoursesPage() {
  await requireStudent();
  // "শেষ কবে খোলা"-র mock সময় এখনকার সময় থেকে (D-96)
  await connection();
  const rawLocale = await getLocale();
  const locale: Locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const t = await getTranslations("MyCourses");

  const [enrolled, profile] = await Promise.all([getMockEnrolledCourses(), getMockProfile()]);
  const allCourses = getMockCourses();
  const courses = new Map(allCourses.map((course) => [course.slug, course]));

  const cards: EnrolledCourseCard[] = enrolled.flatMap((item): EnrolledCourseCard[] => {
    const course = courses.get(item.courseSlug);
    if (!course) return [];
    // নামের আগে ধরন (developer, D-199): ফ্রি, নইলে লাইভ বা রেকর্ডেড
    const kind = course.price === 0 ? "free" : getMockCourseDetail(course.slug)?.detail.deliveryType === "live" ? "live" : "recorded";
    const base = {
      slug: course.slug,
      name: localize(course.title, locale),
      kind: { label: t(`kind.${kind}`), live: kind === "live" },
      imageUrl: course.imageUrl,
      progressPercent: item.progressPercent,
      percentText: formatPercent(item.progressPercent, locale),
      href: routes.courseLearn(course.slug),
    };
    return item.status === "active"
      ? [{ ...base, status: "active" as const, detailsHref: routes.courseSubjects(course.slug) }]
      : [
          {
            ...base,
            status: "old" as const,
            endedText: t("endedOn", { date: item.endedAt ? formatMonthYear(item.endedAt, locale) : "" }),
            canWatch: item.canWatch,
          },
        ];
  });
  const active = cards.filter((card) => card.status === "active");
  const old = cards.filter((card) => card.status === "old");

  // "এই শ্রেণির আরো কোর্স": student-এর শ্রেণি (A-04-এর তথ্য; না থাকলে সবচেয়ে সম্প্রতি খোলা কোর্সের শ্রেণি),
  // যেগুলোতে ভর্তি নেই (MC-B08)। Backend এলে `/me/courses/suggested`।
  const enrolledSlugs = new Set(enrolled.map((item) => item.courseSlug));
  const gradeSlug = profile?.profile.gradeSlug ?? courses.get(enrolled[0]?.courseSlug ?? "")?.gradeSlug ?? null;
  const moreCourses = gradeSlug
    ? allCourses
        .filter((course) => course.gradeSlug === gradeSlug && !enrolledSlugs.has(course.slug))
        .slice(0, dashboardSettings.moreCoursesLimit)
        .map((course) => ({
          slug: course.slug,
          href: routes.courseDetail(course.slug),
          name: localize(course.title, locale),
          imageUrl: course.imageUrl,
          priceText: course.price === 0 ? t("free") : formatPrice(course.price, locale),
        }))
    : [];

  const labels = {
    progress: t("progress"),
    start: t("start"),
    continue: t("continue"),
    details: t("details"),
    watchLectures: t("watchLectures"),
    watchExpired: t("watchExpired"),
  };

  return (
    <div className="flex flex-col gap-2 md:gap-5">
      {/* "আমার কোর্স" শিরোনাম বাদ, তার জায়গায় মোট কোর্সের লাইনটাই শিরোনামের মাপে, সব screen-এ (developer, D-201) */}
      <h1 className="text-[22px] font-bold lg:text-[30px]">
        {t("total", { count: cards.length, countText: formatNumber(cards.length, locale) })}
      </h1>
      <MyCoursesTabs
        label={t("tabsLabel")}
        tabs={[
          {
            id: "active",
            label: t("active"),
            countText: formatNumber(active.length, locale),
            panel: <EnrolledCourseList courses={active} labels={{ ...labels, empty: t("emptyActive") }} />,
          },
          {
            id: "old",
            label: t("old"),
            countText: formatNumber(old.length, locale),
            panel: <EnrolledCourseList courses={old} labels={{ ...labels, empty: t("emptyOld") }} />,
          },
        ]}
      />
      <MoreCourses
        title={t("moreTitle")}
        courses={moreCourses}
        viewLabel={t("view")}
        seeAll={{
          href: gradeSlug ? courseListHref(gradeSlug, "all") : routes.courses,
          label: t("seeAll"),
          shortLabel: t("seeAllShort"),
        }}
      />
    </div>
  );
}
