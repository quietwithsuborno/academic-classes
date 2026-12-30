import type { Metadata } from "next";
import { connection } from "next/server";
import { getLocale, getTranslations } from "next-intl/server";
import { LoadFailed } from "@/components/common/load-failed";
import { buildCourseCards, buildMoreCourses } from "@/components/my-courses/course-cards";
import { EnrolledCourseList } from "@/components/my-courses/enrolled-course-list";
import { MoreCourses } from "@/components/my-courses/more-courses";
import { MyCoursesTabs } from "@/components/my-courses/my-courses-tabs";
import { routes, siteConfig } from "@/config/site";
import { defaultLocale, isLocale, type Locale } from "@/i18n/config";
import { requireStudent } from "@/lib/auth";
import { courseListHref } from "@/lib/course-filters";
import { formatNumber } from "@/lib/format";
import { getStudentGrade, getStudiedCourses } from "@/lib/study";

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

  const courses = await getStudiedCourses();
  if (courses.state !== "ok") return <LoadFailed />;
  const gradeSlug = await getStudentGrade(courses.data);
  const [{ cards, labels }, moreCourses] = await Promise.all([
    buildCourseCards(courses.data, locale),
    buildMoreCourses(courses.data, gradeSlug, locale),
  ]);
  const active = cards.filter((card) => card.status === "active");
  const old = cards.filter((card) => card.status === "old");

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
