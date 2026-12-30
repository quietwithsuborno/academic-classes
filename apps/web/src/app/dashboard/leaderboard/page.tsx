import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { getLocale, getTranslations } from "next-intl/server";
import { TrophyIcon } from "lucide-react";
import { LeaderboardView, type LeaderboardBoard, type LeaderboardViewData } from "@/components/leaderboard/leaderboard-panel";
import { leaderboardSettings, routes, siteConfig } from "@/config/site";
import { defaultLocale, isLocale, type Locale } from "@/i18n/config";
import { formatNumber, formatPercent } from "@/lib/format";
import { localize } from "@/lib/localized";
import { requireDemoStudent } from "@/lib/mock-data/auth";
import { getMockCourses } from "@/lib/mock-data/courses";
import { getMockLeaderboards } from "@/lib/mock-data/leaderboard";
import { shortName } from "@/lib/person-name";
import { formatDayMonth } from "@/lib/schedule-format";
import type { CourseLeaderboard, ExamLeaderboard, LeaderboardEntry } from "@/lib/types";
import { EmptyState } from "@/components/common/empty-state";
import { outlineButton } from "@/components/common/buttons";

type Props = { searchParams: Promise<{ exam?: string | string[] }> };

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Leaderboard");
  return { title: `${t("pageTitle")} | ${siteConfig.name}` };
}

// Portal-এর page-এর ভেতরের navigation-ও cookie-নির্ভর আর blocking (D-142)
export const instant = false;

// URL-এর `?exam=` পড়া অংশ Suspense-এর ভেতরে (cacheComponents, D-78)
export default function LeaderboardPage({ searchParams }: Props) {
  return (
    <Suspense
      fallback={<div aria-busy="true" className="h-[480px] animate-pulse rounded-[10px] border bg-card motion-reduce:animate-none" />}
    >
      <LeaderboardContent searchParams={searchParams} />
    </Suspense>
  );
}

// D-07 লিডারবোর্ড (spec 12, wireframe 01–04): কোর্সের dropdown, "পুরো কোর্স / পরীক্ষা অনুযায়ী" আর পরীক্ষা বাছো —
// তিনটাই শিরোনামের সারিতে ডানে (D-213; আগে কোর্সের chip), "তোমার অবস্থান", মেধাক্রম।
// `?exam=<id>` (রেজাল্ট page-এর মেধাক্রম) এলে সেই কোর্স ও পরীক্ষা বাছাই করে খোলে (LB-B03)। সব লেখা এখানে, server-এ।
async function LeaderboardContent({ searchParams }: Props) {
  await requireDemoStudent();
  // পরীক্ষার তারিখ আজ থেকে গোনা (D-96)
  await connection();
  const { exam: examParam } = await searchParams;
  const rawLocale = await getLocale();
  const locale: Locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const t = await getTranslations("Leaderboard");
  const n = (value: number) => formatNumber(value, locale);

  const boards = await getMockLeaderboards();

  // কোনো লাইভ কোর্স নেই
  if (boards.length === 0) {
    return (
      <div className="flex flex-col gap-3 lg:gap-[18px]">
        <h1 className="text-[22px] font-bold lg:text-[30px]">{t("pageTitle")}</h1>
        <EmptyState
          icon={<TrophyIcon aria-hidden="true" />}
          action={
            <Link href={routes.exams} className={outlineButton}>
              {t("goToExams")}
            </Link>
          }
        >
          {t("noCourses")}
        </EmptyState>
      </div>
    );
  }

  const courseNames = new Map(getMockCourses().map((course) => [course.slug, localize(course.title, locale)]));
  const selectedBoard = boards.find((board) => board.exams.some((exam) => exam.examId === examParam));
  const selectedExamId = selectedBoard && typeof examParam === "string" ? examParam : undefined;

  const baseRow = (entry: LeaderboardEntry, studentId: string) => ({
    id: entry.studentId,
    rankText: n(entry.rank),
    isTop: entry.rank <= 3,
    name: entry.studentId === studentId ? t("you", { name: entry.name }) : leaderboardSettings.showFullNames ? entry.name : shortName(entry.name),
    initial: Array.from(entry.name)[0] ?? "",
    isMe: entry.studentId === studentId,
  });

  const position = (entry: LeaderboardEntry, total: number, stats: { label: string; value: string }[], nextText: string | null = null) => ({
    rankText: t("rank", { rankText: n(entry.rank) }),
    amongText: t("among", { totalText: n(total) }),
    nextText,
    stats,
  });
  // পরের ধাপ (D-239): ঠিক উপরের নম্বর যার, তার সমান হতে আর কত; সমান নম্বরে একই মেধাক্রম (LB-B04)। শেষ হওয়া পরীক্ষায় নম্বর আর
  // বাড়ে না, তাই শুধু "পুরো কোর্স"-এ
  const nextStep = (entries: LeaderboardEntry[], mine: LeaderboardEntry) => {
    const above = entries.filter((entry) => entry.score > mine.score).at(-1);
    if (!leaderboardSettings.showNextStep) return null;
    return above ? t("nextStep", { rankText: n(above.rank), marksText: n(above.score - mine.score) }) : t("onTop");
  };

  const courseView = ({ entries, studentId, publishedExamCount }: CourseLeaderboard): LeaderboardViewData => {
    const mine = entries.find((entry) => entry.studentId === studentId);
    return {
      position: mine
        ? position(mine, entries.length, [
            { label: t("stats.total"), value: n(mine.score) },
            { label: t("stats.taken"), value: t("stats.takenValue", { taken: n(mine.examsTaken ?? 0), total: n(publishedExamCount) }) },
            { label: t("stats.average"), value: formatPercent(mine.averagePercent ?? 0, locale) },
          ], nextStep(entries, mine))
        : { message: t("notYet") },
      columns: [t("columns.rank"), t("columns.name"), t("columns.taken"), t("columns.total"), t("columns.average")],
      rows: entries.map((entry) => {
        const taken = n(entry.examsTaken ?? 0);
        const average = formatPercent(entry.averagePercent ?? 0, locale);
        return {
          ...baseRow(entry, studentId),
          cells: [taken, n(entry.score), average],
          sub: t("courseSub", { takenText: taken, average }),
          value: n(entry.score),
        };
      }),
    };
  };

  const examView = (exam: ExamLeaderboard, studentId: string): LeaderboardViewData => {
    const mine = exam.entries.find((entry) => entry.studentId === studentId);
    const score = (entry: LeaderboardEntry) => t("outOf", { score: n(entry.score), total: n(exam.totalMarks) });
    return {
      position: mine
        ? position(mine, exam.entries.length, [
            { label: t("stats.score"), value: score(mine) },
            { label: t("stats.minutes"), value: t("stats.minutesValue", { minutesText: n(mine.minutes ?? 0) }) },
            { label: t("stats.highest"), value: n(exam.highestScore) },
          ])
        : { message: t("absent") },
      columns: [t("columns.rank"), t("columns.name"), t("columns.score"), t("columns.minutes")],
      rows: exam.entries.map((entry) => {
        const minutesText = n(entry.minutes ?? 0);
        return {
          ...baseRow(entry, studentId),
          cells: [score(entry), t("minutesShort", { minutesText })],
          sub: t("examSub", { minutesText }),
          value: score(entry),
        };
      }),
    };
  };

  const items: LeaderboardBoard[] = boards.map((board) => ({
    slug: board.courseSlug,
    name: courseNames.get(board.courseSlug) ?? board.courseSlug,
    course: courseView(board),
    exams: board.exams.map((exam) => ({
      id: exam.examId,
      label: t("examOption", { exam: localize(exam.title, locale), date: formatDayMonth(exam.examDate, locale) }),
      view: examView(exam, board.studentId),
    })),
  }));

  return (
    <LeaderboardView
      // অন্য `?exam=` এলে বাছাই নতুন করে
      key={selectedExamId ?? "all"}
      boards={items}
      initialSlug={selectedBoard?.courseSlug}
      initialExamId={selectedExamId}
      labels={{
        title: t("pageTitle"),
        courseLabel: t("course"),
        basis: t("basis"),
        course: t("wholeCourse"),
        exam: t("byExam"),
        chooseExam: t("chooseExam"),
        position: t("position"),
        findMe: t("findMe"),
        empty: t("empty"),
        podium: leaderboardSettings.showPodium ? t("podium") : null,
        table: t("table"),
        more: t("more"),
      }}
    />
  );
}
