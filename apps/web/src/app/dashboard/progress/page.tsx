import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { getTranslations } from "next-intl/server";
import { SproutIcon, ThumbsUpIcon, TrendingUpIcon } from "lucide-react";
import { outlineButton } from "@/components/common/buttons";
import { EmptyNote, EmptyState } from "@/components/common/empty-state";
import { CourseSwitcher } from "@/components/portal/course-switcher";
import { ChapterProgressList, type ChapterLevel, type ChapterRow } from "@/components/progress/chapter-progress";
import { ScoreTrend } from "@/components/progress/score-trend";
import { progressSettings, routes, siteConfig } from "@/config/site";
import { getCurrentLocale } from "@/lib/current-locale";
import { formatNumber, formatPercent } from "@/lib/format";
import { localize } from "@/lib/localized";
import { requireDemoStudent } from "@/lib/mock-data/auth";
import { getMockCourses } from "@/lib/mock-data/courses";
import { getMockProgress } from "@/lib/mock-data/progress";
import { formatDayMonth } from "@/lib/schedule-format";
import type { ChapterProgress, CourseProgress } from "@/lib/types";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Progress");
  return { title: `${t("pageTitle")} | ${siteConfig.name}` };
}

// Portal-এর page-এর ভেতরের navigation-ও cookie-নির্ভর আর blocking (D-142)
export const instant = false;

const levelOf = (percent: number | null): ChapterLevel =>
  percent === null ? "none" : percent < progressSettings.weakBelow ? "weak" : percent >= progressSettings.strongFrom ? "strong" : "medium";

// D-18 আমার অগ্রগতি (D-241): কোর্স ধরে — সবচেয়ে ভালো আর দুর্বল অধ্যায়, লাইভ পরীক্ষার নম্বরের গ্রাফ (সবার গড়সহ), তারপর সব
// অধ্যায়। দুর্বল অধ্যায়ে "এই অধ্যায়টা আবার দেখো" আর "প্র্যাকটিস করো"। সব server-এ; client শুধু কোর্সের dropdown।
export default async function ProgressPage() {
  if (!progressSettings.enabled) notFound();
  await requireDemoStudent();
  // পরীক্ষার তারিখ আজ থেকে গোনা (D-96)
  await connection();
  const locale = await getCurrentLocale();
  const t = await getTranslations("Progress");
  const n = (value: number) => formatNumber(value, locale);
  const courses = await getMockProgress();

  if (courses.length === 0) {
    return (
      <div className="flex flex-col gap-3 lg:gap-[18px]">
        <h1 className="text-[22px] font-bold lg:text-[30px]">{t("pageTitle")}</h1>
        <EmptyState
          icon={<TrendingUpIcon aria-hidden="true" />}
          action={
            <Link href={routes.exams} className={outlineButton}>
              {t("goToExams")}
            </Link>
          }
        >
          {t("empty")}
        </EmptyState>
      </div>
    );
  }

  const names = new Map(getMockCourses().map((course) => [course.slug, localize(course.title, locale)]));
  const chapterName = (chapter: ChapterProgress) => t("chapter", { numberText: n(chapter.number), title: localize(chapter.title, locale) });

  const toRow = (courseSlug: string, subjectId: string, chapter: ChapterProgress): ChapterRow => {
    const level = levelOf(chapter.percent);
    const query = new URLSearchParams({
      course: courseSlug,
      subject: subjectId,
      chapters: `${subjectId}-${chapter.number}`,
      topics: "",
      levels: "easy,medium,hard",
      questions: `mcq:${progressSettings.practiceCount}`,
    });
    return {
      number: chapter.number,
      name: chapterName(chapter),
      percent: chapter.percent,
      percentText: chapter.percent === null ? null : formatPercent(chapter.percent, locale),
      level,
      levelText: t(`level.${level}`),
      basis: chapter.testCount > 0 ? t("basis", { countText: n(chapter.testCount) }) : null,
      watch:
        level === "weak" && progressSettings.showWatchAgain && chapter.firstLectureId
          ? { href: routes.lecture(courseSlug, chapter.firstLectureId), label: t("watchAgain") }
          : null,
      practice:
        level === "weak" && progressSettings.showPractice ? { href: routes.newPractice(query.toString()), label: t("practice") } : null,
    };
  };

  const panel = ({ courseSlug, subjects, trend }: CourseProgress) => {
    const tested = subjects
      .flatMap((subject) => subject.chapters.map((chapter) => ({ subject, chapter, percent: chapter.percent ?? -1 })))
      .filter((item) => item.percent >= 0)
      .sort((a, b) => b.percent - a.percent);
    const best = tested[0];
    const weakest = tested[tested.length - 1];
    const highlights = [
      { key: "best" as const, icon: ThumbsUpIcon, item: best },
      // একটাই অধ্যায়, বা সবচেয়ে কমটাও ভালো হলে "আরো পড়া দরকার" নেই
      ...(weakest !== best && weakest.percent < progressSettings.strongFrom
        ? [{ key: "weakest" as const, icon: SproutIcon, item: weakest }]
        : []),
    ];

    return (
      <div className="flex flex-col gap-5 lg:gap-7">
        {progressSettings.showHighlights && (
          <ul className="grid gap-2.5 md:grid-cols-2 md:gap-4">
            {highlights.map(({ key, icon: Icon, item }) => (
              <li key={key} className="flex items-center gap-3.5 rounded-[10px] border bg-card p-3.5 only:md:col-span-2 md:p-5">
                <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
                  <Icon aria-hidden="true" className="size-[22px]" />
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="text-[13px] text-muted-foreground md:text-sm">{t(`highlight.${key}`)}</span>
                  <b className="text-base leading-snug md:text-lg">{chapterName(item.chapter)}</b>
                  {subjects.length > 1 && <span className="text-[13px] text-muted-foreground">{localize(item.subject.name, locale)}</span>}
                </span>
                <span className="text-[26px] font-bold md:text-[32px]">{formatPercent(item.percent, locale)}</span>
              </li>
            ))}
          </ul>
        )}

        {progressSettings.showTrend && (
          <section aria-labelledby={`trend-${courseSlug}`} className="flex flex-col gap-3 rounded-[10px] border bg-card p-3.5 md:p-5">
            <h2 id={`trend-${courseSlug}`} className="text-[17px] font-bold lg:text-[21px]">
              {t("trend.title")}
            </h2>
            {trend.length >= 2 ? (
              <ScoreTrend
                showAverage={progressSettings.showClassAverage}
                labels={{
                  chart: t("trend.label"),
                  mine: t("trend.mine"),
                  average: t("trend.average"),
                  ticks: [formatPercent(0, locale), formatPercent(50, locale), formatPercent(100, locale)],
                }}
                // বেশি হলে phone-এ গাদাগাদি, তাই শেষ ৫টা
                points={trend.slice(-5).map((exam) => ({
                  id: exam.examId,
                  href: routes.marksheet(exam.examId),
                  percent: exam.percent,
                  averagePercent: exam.classAveragePercent,
                  title: localize(exam.title, locale),
                  date: formatDayMonth(exam.examDate, locale),
                  percentText: formatPercent(exam.percent, locale),
                  averageText: formatPercent(exam.classAveragePercent, locale),
                }))}
              />
            ) : (
              <EmptyNote>{t("trend.tooFew")}</EmptyNote>
            )}
          </section>
        )}

        {subjects.map((subject) => (
          <section key={subject.id} aria-labelledby={`chapters-${subject.id}`} className="flex flex-col gap-2.5 lg:gap-3">
            <h2 id={`chapters-${subject.id}`} className="text-[17px] font-bold lg:text-[21px]">
              {subjects.length > 1 ? t("chaptersOf", { subject: localize(subject.name, locale) }) : t("chapters")}
            </h2>
            <ChapterProgressList rows={subject.chapters.map((chapter) => toRow(courseSlug, subject.id, chapter))} progressLabel={t("average")} />
          </section>
        ))}
      </div>
    );
  };

  return (
    <CourseSwitcher
      title={t("pageTitle")}
      groupLabel={t("chooseCourse")}
      picker="select"
      courses={courses.map((course) => ({
        slug: course.courseSlug,
        name: names.get(course.courseSlug) ?? course.courseSlug,
        panel: panel(course),
      }))}
    />
  );
}
