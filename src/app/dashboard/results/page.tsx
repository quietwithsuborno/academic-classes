import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { getLocale, getTranslations } from "next-intl/server";
import { ClipboardXIcon } from "lucide-react";
import type { FilterCourse } from "@/components/portal/course-subject-filter";
import { readSubjectFilter } from "@/components/portal/subject-filter";
import type { ResultRowData } from "@/components/results/result-list";
import { ResultsView, type ResultItem } from "@/components/results/results-view";
import { routes, siteConfig } from "@/config/site";
import { defaultLocale, isLocale, type Locale } from "@/i18n/config";
import { formatNumber, formatPercent } from "@/lib/format";
import { localize } from "@/lib/localized";
import { requireStudent } from "@/lib/mock-data/auth";
import { getMockCourseSubjects } from "@/lib/mock-data/course-subjects";
import { getMockCourses } from "@/lib/mock-data/courses";
import { getMockResults } from "@/lib/mock-data/results";
import { formatDayMonth } from "@/lib/schedule-format";
import type { LiveExamResult } from "@/lib/types";

type Props = { searchParams: Promise<{ course?: string | string[]; subject?: string | string[] }> };

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Results");
  return { title: `${t("pageTitle")} | ${siteConfig.name}` };
}

// Portal-এর page-এর ভেতরের navigation-ও cookie-নির্ভর আর blocking (D-142)
export const instant = false;

// URL-এর `?course=` (D-09-এর "এই কোর্সের" link) পড়া অংশ Suspense-এর ভেতরে (cacheComponents, D-78)
export default function ResultsPage({ searchParams }: Props) {
  return (
    <Suspense
      fallback={<div aria-busy="true" className="h-[480px] animate-pulse rounded-xl border bg-card motion-reduce:animate-none" />}
    >
      <ResultsContent searchParams={searchParams} />
    </Suspense>
  );
}

// D-06 রেজাল্ট (spec 11, wireframe 01/03): শুধু লাইভ পরীক্ষা (RS-B02), কোর্স আর বিষয়ের dropdown শিরোনামের ডানে
// (D-210; আগে কোর্সের chip আর বিষয়ের "✕" chip), উপরে ৩টি সারাংশ,
// নিচে রেজাল্টের তালিকা নতুনটা আগে। প্রকাশিত / খাতা দেখা চলছে / অংশ নাওনি — অবস্থা ধরে নম্বর, মেধাক্রম আর button
// (RS-B03); সব লেখা এখানে, server-এ।
async function ResultsContent({ searchParams }: Props) {
  await requireStudent();
  const params = await searchParams;
  const courseParam = String(params.course ?? "");
  // পরীক্ষার তারিখ আজ থেকে গোনা (D-96)
  await connection();
  const rawLocale = await getLocale();
  const locale: Locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const t = await getTranslations("Results");
  // D-09-এর "এই বিষয়ের রেজাল্ট" (D-198): সেই কোর্সে শুধু এই বিষয়ের পরীক্ষা; দিয়েছ/গড়ও এই বিষয়ের, লিডারবোর্ড কোর্সের
  const subjectFilter = readSubjectFilter(params.course, params.subject, locale);
  const n = (value: number) => formatNumber(value, locale);

  const courses = await getMockResults();
  const courseNames = new Map(getMockCourses().map((course) => [course.slug, localize(course.title, locale)]));

  // কোনো লাইভ কোর্স নেই
  if (courses.length === 0) {
    return (
      <div className="flex flex-col gap-3 lg:gap-[18px]">
        <h1 className="text-[22px] font-bold lg:text-[28px]">{t("pageTitle")}</h1>
        <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed px-4 py-10 text-center">
          <ClipboardXIcon aria-hidden="true" className="size-8 text-muted-foreground" />
          <p className="text-muted-foreground">{t("noCourses")}</p>
          <Link
            href={routes.exams}
            className="flex min-h-11 items-center rounded-lg border-[1.5px] border-primary px-4 text-sm font-semibold text-primary transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            {t("goToExams")}
          </Link>
        </div>
      </div>
    );
  }

  const toRow = (result: LiveExamResult): ResultRowData => {
    const base = {
      id: result.examId,
      date: formatDayMonth(result.examDate, locale),
      title: localize(result.title, locale),
      formatLabel: t(`format.${result.format}`),
      mcqScore: null,
      secondary: { label: t("solution"), href: routes.solution(result.examId) },
    };
    if (result.status === "published") {
      const rank = n(result.rank);
      const participants = n(result.participants);
      return {
        ...base,
        badge: result.isNew ? { label: t("status.new"), tone: "new" } : null,
        score: {
          main: t("outOf", { score: n(result.score), total: n(result.totalMarks) }),
          percent: formatPercent(Math.round((result.score / result.totalMarks) * 100), locale),
        },
        note: null,
        rank: {
          text: t("outOf", { score: rank, total: participants }),
          href: routes.examLeaderboard(result.examId),
          label: t("rankLink", { rank, participants }),
        },
        primary: { label: t("marksheet"), href: routes.marksheet(result.examId), tone: "filled" },
      };
    }
    if (result.status === "reviewing") {
      return {
        ...base,
        badge: { label: t("status.reviewing"), tone: "reviewing" },
        score: null,
        // MCQ-এর নম্বর সাথে সাথে, CQ-এর রেজাল্ট খাতা দেখার পরে (D-159)
        mcqScore:
          result.mcqScore && t("mcqScore", { score: n(result.mcqScore.score), total: n(result.mcqScore.total) }),
        note: t(result.mcqScore ? "cqResultIn" : "resultIn", {
          minText: n(result.resultInDays.min),
          maxText: n(result.resultInDays.max),
        }),
        rank: null,
        // মার্কশিট আর মেধাক্রম পুরো রেজাল্ট প্রকাশের পরে
        primary: { label: t("marksheetLater"), href: null, tone: "filled" },
      };
    }
    return {
      ...base,
      badge: { label: t("status.absent"), tone: "absent" },
      score: null,
      note: null,
      rank: null,
      // অংশ না নেওয়া পরীক্ষা প্র্যাকটিস হিসেবে (UI-67, অস্থায়ী)
      primary: { label: t("practice"), href: routes.practiceExams, tone: "outline" },
    };
  };

  const items: ResultItem[] = courses.flatMap(({ results }) =>
    results.map((result) => ({
      courseSlug: result.courseSlug,
      subjectId: result.subjectId,
      status: result.status,
      percent: result.status === "published" ? (result.score / result.totalMarks) * 100 : null,
      row: toRow(result),
    }))
  );
  const filterCourses: FilterCourse[] = courses.map(({ summary }) => ({
    slug: summary.courseSlug,
    name: courseNames.get(summary.courseSlug) ?? summary.courseSlug,
    subjects: getMockCourseSubjects(summary.courseSlug).map((subject) => ({
      id: subject.id,
      name: localize(subject.name, locale),
    })),
  }));
  const leaderboard = Object.fromEntries(
    courses.map(({ summary }) => [
      summary.courseSlug,
      {
        value: summary.leaderboardRank === null ? "—" : t("summary.rank", { rankText: n(summary.leaderboardRank) }),
        href: routes.leaderboard,
      },
    ])
  );
  const initialCourse = filterCourses.some((course) => course.slug === courseParam) ? courseParam : filterCourses[0].slug;
  const initialSubject = subjectFilter?.courseSlug === initialCourse ? subjectFilter.subjectId : "";

  return (
    <ResultsView
      // D-09-এর "এই কোর্সের/বিষয়ের" link থেকে এলে বাছাই নতুন করে
      key={`${initialCourse}/${initialSubject}`}
      courses={filterCourses}
      leaderboard={leaderboard}
      items={items}
      initialCourse={initialCourse}
      initialSubject={initialSubject}
      locale={locale}
      labels={{
        title: t("pageTitle"),
        filter: { course: t("filter.course"), subject: t("filter.subject"), allSubjects: t("filter.allSubjects") },
        summary: {
          attempted: t("summary.attempted"),
          average: t("summary.average"),
          leaderboard: t("summary.leaderboard"),
        },
        empty: t("empty"),
        table: t.raw("tableLabel"),
        list: {
          columns: {
            date: t("columns.date"),
            exam: t("columns.exam"),
            score: t("columns.score"),
            rank: t("columns.rank"),
            action: t("columns.action"),
          },
          rankLabel: t("rankLabel"),
          dash: "—",
          dashLabel: t("noValue"),
        },
      }}
    />
  );
}
