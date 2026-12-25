import { Suspense } from "react";
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { buildCourseCards, getGradeNames } from "@/components/course/course-card-data";
import { LoadFailed } from "@/components/common/load-failed";
import { CourseList } from "@/components/course-list/course-list";
import { BannerSlider } from "@/components/home/banner-slider";
import { FloatingActions } from "@/components/layout/floating-actions";
import { COURSE_LIST_PAGE_SIZE, siteConfig } from "@/config/site";
import { defaultLocale, isLocale } from "@/i18n/config";
import { getBanners, getCourses, getDisplay, getGrades } from "@/lib/public-site";
import { cn } from "@/lib/utils";

/** পুরো page-ই API-র ৬০ সেকেন্ডের cache থেকে, তাই ফাঁকা কাঠামো না দেখিয়ে তৈরি page-এর জন্য এক মুহূর্ত অপেক্ষা */
export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("CourseList");
  return { title: `${t("pageTitle")} | ${siteConfig.name}` };
}

// P-02 Course list (Spec 4; wireframe P-02 desktop ও mobile)।
// উপরে শুধু banner slider (16:7, শিরোনাম চোখে দেখা যায় না, screen reader-এর জন্য h1),
// তারপর শ্রেণির chip, সব/ফ্রি/পেইড + সংখ্যা, course card-এর তালিকা।
export default async function CourseListPage() {
  const rawLocale = await getLocale();
  const locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const t = await getTranslations("CourseList");
  const tc = await getTranslations("Courses");
  const th = await getTranslations("Hero");

  const [banners, loadedGrades, loadedCourses, { courseList }] = await Promise.all([
    getBanners("courseList", locale),
    getGrades(),
    getCourses(),
    getDisplay(),
  ]);
  const grades = loadedGrades ?? [];
  const gradeNames = getGradeNames(grades, locale);
  const courses = await buildCourseCards(loadedCourses ?? [], gradeNames, locale);

  return (
    <>
      <main>
        {/* ---------- উপরের অংশ: শুধু banner (spec 4.3 #2, Client 17 Nov) ---------- */}
        <section aria-labelledby="course-list-title" className="bg-muted">
          <div className={cn("mx-auto max-w-page", banners.length > 0 && "px-4 pt-4 pb-5 lg:px-6 lg:py-6")}>
            <h1 id="course-list-title" className="sr-only">
              {t("pageTitle")}
            </h1>
            {/* Desktop-এ সর্বোচ্চ ৮৪০px চওড়া, মাঝখানে (D-69): পুরো ১১৫২px-এ ১৬:৭ banner ~৫০৪px
                উঁচু হয়ে প্রথম screen প্রায় ঢেকে দিত; এখন ~৩৭০px, filter প্রথম screen-এই দেখা যায়।
                ১৫৩৬px+ screen-এ ৯৬০px (~৪২০px উঁচু, D-194) — বড় মনিটর উঁচুও, তাই filter তখনও প্রথম screen-এ */}
            <div className="lg:mx-auto lg:max-w-[840px] 2xl:max-w-[960px]">
              <BannerSlider
                banners={banners}
                aspect="wide"
                sizes="(min-width: 1536px) 960px, (min-width: 1024px) 840px, 100vw"
                labels={{
                  region: t("bannerRegion"),
                  prev: th("prevBanner"),
                  next: th("nextBanner"),
                }}
              />
            </div>
          </div>
        </section>

        {/* ---------- Filter আর তালিকা ---------- */}
        <section
          aria-label={t("listLabel")}
          className="mx-auto max-w-page px-4 pt-5 pb-8 lg:px-6 lg:pt-7 lg:pb-14"
        >
          {/* CourseList URL পড়ে (useSearchParams); Next.js চায় এমন component Suspense-এর ভেতরে থাকুক।
              এই page প্রতি request-এ render হয় (D-09), তাই server-এর HTML-এ তালিকা পুরোটাই আসে। */}
          {loadedCourses === null ? (
            <LoadFailed />
          ) : (
            <Suspense>
              <CourseList
                courses={courses}
                pageSize={COURSE_LIST_PAGE_SIZE}
                showCount={courseList.showResultCount}
                showShare={courseList.showShareButton}
                grades={grades.map((grade) => ({ slug: grade.slug, name: gradeNames[grade.slug] }))}
                labels={{
                  gradeGroup: t("gradeGroup"),
                  allGrades: t("allGrades"),
                  priceGroup: tc("filterGroup"),
                  tabs: { all: tc("tabs.all"), free: tc("tabs.free"), paid: tc("tabs.paid") },
                  details: tc("details"),
                  empty: t("empty"),
                  reset: t("reset"),
                  loadMore: t("loadMore"),
                  share: t("share"),
                  copied: t("copied"),
                  count: Array.from({ length: courses.length + 1 }, (_, count) =>
                    t("count", { count })
                  ),
                }}
              />
            </Suspense>
          )}
        </section>
      </main>
      {/* ভাসমান WhatsApp + mobile-এর ৩ button: home-এর মতো, তবে প্রথমবার scroll করলেই (L-B08, D-71) */}
      <FloatingActions />
    </>
  );
}
