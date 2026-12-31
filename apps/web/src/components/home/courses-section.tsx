import { getLocale, getTranslations } from "next-intl/server";
import { buildCourseCards, getGradeNames } from "@/components/course/course-card-data";
import { HOME_COURSE_LIMIT } from "@/config/site";
import { defaultLocale, isLocale } from "@/i18n/config";
import { getCourses, getGrades } from "@/lib/public-site";
import { LoadFailed } from "@/components/common/load-failed";
import { CourseBrowser } from "./course-browser";
import { ViewAllCoursesLink } from "./view-all-courses-link";

// "কোর্সসমূহ" (Spec 2.3, B-08; wireframe 01, 02, 05)।
// Server-এ: data আনা, চালু ভাষায় সব লেখা তৈরি (D-32; card-এর লেখা `buildCourseCards`, D-64)।
// Client-এ (CourseBrowser): সব/ফ্রি/পেইড আর শ্রেণির filter।
export async function CoursesSection() {
  const rawLocale = await getLocale();
  const locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const t = await getTranslations("Courses");

  const [loadedGrades, loadedCourses] = await Promise.all([getGrades(), getCourses()]);
  const grades = loadedGrades ?? [];
  const gradeNames = getGradeNames(grades, locale);
  const courses = await buildCourseCards(loadedCourses ?? [], gradeNames, locale);

  return (
    <section
      aria-labelledby="courses"
      className="reveal mx-auto max-w-page px-4 py-9 lg:px-6 lg:py-14"
    >
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-3 lg:mb-4">
        {/* id="courses": শ্রেণি card এখানে নামায়; scroll-mt দিয়ে sticky header-এর নিচে থামে (B-08) */}
        {/* tabIndex={-1}: শ্রেণি card চাপার পর keyboard focus এখানে আনা যায় (D-34) */}
        <h2
          id="courses"
          tabIndex={-1}
          className="scroll-mt-24 text-[26px] leading-tight font-bold outline-none lg:text-[36px]"
        >
          {t("title")}
        </h2>
        {/* Desktop-এর "সব কোর্স দেখুন →": client component, কারণ বাছাই (context) পড়ে link বানায় */}
        <ViewAllCoursesLink label={t("viewAll")} />
      </div>

      {loadedCourses === null ? (
        <LoadFailed />
      ) : (
        <CourseBrowser
          courses={courses}
          gradeNames={gradeNames}
          limit={HOME_COURSE_LIMIT}
          labels={{
            filterGroup: t("filterGroup"),
            tabs: { all: t("tabs.all"), free: t("tabs.free"), paid: t("tabs.paid") },
            details: t("details"),
            empty: t("empty"),
            showAllGrades: t("showAllGrades"),
            viewAll: t("viewAll"),
            resultCount: Array.from({ length: courses.length + 1 }, (_, count) =>
              t("resultCount", { count })
            ),
            clearGrade: Object.fromEntries(
              grades.map((grade) => [grade.slug, t("clearGrade", { grade: gradeNames[grade.slug] })])
            ),
          }}
        />
      )}
    </section>
  );
}
