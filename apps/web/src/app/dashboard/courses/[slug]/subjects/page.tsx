import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { ProgressBar } from "@/components/common/progress-bar";
import { CourseBanner } from "@/components/course-learn/course-header";
import { LoadFailed } from "@/components/common/load-failed";
import { loadCourse } from "@/components/course-learn/load-course";
import { routes, siteConfig } from "@/config/site";
import { defaultLocale, isLocale } from "@/i18n/config";
import { progressOf } from "@/lib/course-learning";
import { formatNumber, formatPercent } from "@/lib/format";
import { localize } from "@/lib/localized";
import { getStudyTitle } from "@/lib/study";
import { cn } from "@/lib/utils";
import { cardHover } from "@/components/common/card";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const t = await getTranslations("CourseLearn");
  const rawLocale = await getLocale();
  const title = await getStudyTitle(slug);
  const name = title ? localize(title, isLocale(rawLocale) ? rawLocale : defaultLocale) : t("pageTitle");
  return { title: `${t("subjects")}: ${name} | ${siteConfig.name}` };
}

// Portal-এর page-এর ভেতরের navigation-ও cookie-নির্ভর আর blocking (D-142)
export const instant = false;

// URL পড়া অংশ Suspense-এর ভেতরে (cacheComponents, D-78)
export default function CourseSubjectsPage(props: Props) {
  return (
    <Suspense
      fallback={<div aria-busy="true" className="h-[480px] animate-pulse rounded-[10px] border bg-card motion-reduce:animate-none" />}
    >
      <CourseSubjectsContent {...props} />
    </Suspense>
  );
}

// D-11 বিষয়ের page (spec 15): শুধু বিষয়ের card (উপরের কোর্সের নাম-অগ্রগতির box বাদ, developer, D-200); card চাপলে D-09, ওই বিষয় নিয়ে (SD-B04)।
// Card-এর ছবি এখনো ঠিক হয়নি, তাই রং আর নাম (D-160)।
async function CourseSubjectsContent({ params }: Props) {
  const data = await loadCourse(params);
  if (!data) return <LoadFailed />;
  const { course, learning, locale } = data;
  const t = await getTranslations("CourseLearn");
  const n = (value: number) => formatNumber(value, locale);

  return (
    <div className="flex flex-col gap-3.5 lg:gap-[18px]">
      <CourseBanner data={data} />
      <h1 className="sr-only">{localize(course.title, locale)}</h1>
      <section aria-labelledby="subjects-title" className="flex flex-col gap-3 lg:gap-4">
        <div className="flex items-baseline gap-1.5">
          <h2 id="subjects-title" className="text-lg font-bold lg:text-xl">
            {t("subjects")}
          </h2>
          <span className="text-muted-foreground">· {t("info.count", { count: n(learning.subjects.length) })}</span>
        </div>
        <ul className="grid grid-cols-2 gap-2.5 md:grid-cols-3 md:gap-4 xl:grid-cols-4">
          {learning.subjects.map((subject) => {
            const name = localize(subject.name, locale);
            const { completed, total, percent } = progressOf(subject.chapters.flatMap((chapter) => chapter.lectures));
            const isLast = subject.id === learning.lastSubjectId;
            return (
              <li key={subject.id}>
                <Link
                  href={routes.courseLearn(course.slug, subject.id)}
                  className={cn(
                    "relative flex h-full flex-col overflow-hidden rounded-[10px] border bg-card focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
                    cardHover,
                    // মোটা দাগ ring দিয়ে, যাতে card-এর মাপ না বদলায়
                    isLast && "border-primary shadow-[0_4px_14px_rgb(0_0_0/0.12)] ring-1 ring-primary"
                  )}
                >
                  <h3 className="flex aspect-video items-center justify-center bg-linear-to-br from-primary/20 to-primary/5 px-2 text-center text-[17px] leading-snug font-bold lg:text-[21px]">
                    {name}
                  </h3>
                  {isLast && (
                    <span className="absolute top-2 left-2 rounded bg-primary px-2 py-0.5 text-xs font-bold text-primary-foreground">
                      {t("lastHere")}
                    </span>
                  )}
                  <span className="flex flex-col gap-1.5 p-2.5 lg:p-3.5">
                    {learning.tracksProgress && (
                      <span className="flex items-center gap-2">
                        <ProgressBar value={percent} label={t("progressOf", { name })} className="h-1.5 flex-1" />
                        <span className="text-sm font-bold">{formatPercent(percent, locale)}</span>
                      </span>
                    )}
                    <span className="text-[13px] text-muted-foreground">
                      {!learning.tracksProgress
                        ? t("lectureCount", { count: n(total) })
                        : t(learning.layout === 4 ? "done.class" : "done.lecture", { completed: n(completed), total: n(total) })}
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
