import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { getLocale, getTranslations } from "next-intl/server";
import type { LiveExamItem, PracticeItem, SelfPracticeItem, TakenExamItem } from "@/components/exams/exam-data";
import { ExamsView, type ExamTab } from "@/components/exams/exams-view";
import { routes, siteConfig } from "@/config/site";
import { defaultLocale, isLocale, type Locale } from "@/i18n/config";
import { formatNumber } from "@/lib/format";
import { localize } from "@/lib/localized";
import { requireDemoStudent } from "@/lib/mock-data/auth";
import { getMockQuestionBank } from "@/lib/mock-data/course-subjects";
import { getMockLiveExams, getMockPracticeExams, getMockSelfPractices } from "@/lib/mock-data/exams";
import { getMockFilterCourses } from "@/lib/mock-data/filter-courses";
import { getMockMarksheet, getMockResults } from "@/lib/mock-data/results";
import { getMockStudentRoutines } from "@/lib/mock-data/routine";
import {
  currentTime,
  dayKey,
  daysFromToday,
  formatClock,
  formatClockRange,
  formatDateTime,
  formatDayMonth,
  formatWeekdayDate,
} from "@/lib/schedule-format";
import type { Difficulty, ExamSetup, LiveExam, LiveExamResult, PracticeExam, QuestionKind, SelfPractice } from "@/lib/types";

type Props = { searchParams: Promise<{ tab?: string | string[]; course?: string | string[]; subject?: string | string[] }> };

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Exams");
  return { title: `${t("pageTitle")} | ${siteConfig.name}` };
}

// Portal-এর page-এর ভেতরের navigation-ও cookie-নির্ভর আর blocking (D-142)
export const instant = false;

// URL-এর `?tab=`, `?course=` পড়া অংশ Suspense-এর ভেতরে (cacheComponents, D-78)
export default function ExamsPage({ searchParams }: Props) {
  return (
    <Suspense
      fallback={<div aria-busy="true" className="h-[480px] animate-pulse rounded-[10px] border bg-card motion-reduce:animate-none" />}
    >
      <ExamsContent searchParams={searchParams} />
    </Suspense>
  );
}

// D-04 পরীক্ষা (spec 9, 8 Dec 2026): কোর্স ও বিষয়ের filter, তারপর প্র্যাকটিস / লাইভ / আসন্ন tab। সব লেখা এখানে, server-এ।
async function ExamsContent({ searchParams }: Props) {
  await requireDemoStudent();
  // পরীক্ষার সময় এখনকার থেকে (D-96)
  await connection();
  const params = await searchParams;
  const rawLocale = await getLocale();
  const locale: Locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const t = await getTranslations("Exams");
  const n = (value: number) => formatNumber(value, locale);
  const now = currentTime();

  const [courses, exams, practiceExams, selfPractices, routines, resultsByCourse] = await Promise.all([
    getMockFilterCourses(locale),
    getMockLiveExams(),
    getMockPracticeExams(),
    getMockSelfPractices(),
    getMockStudentRoutines(),
    getMockResults(),
  ]);
  const bank = getMockQuestionBank(courses.map((course) => course.slug));
  const subjectNames = new Map(bank.map((subject) => [subject.id, subject.name]));

  // ---------- শুরুর tab আর কোর্স (EX-B01) ----------
  const isRunning = (exam: LiveExam) => Date.parse(exam.startsAt) <= now;
  const running = exams.filter(isRunning);
  const tab: ExamTab =
    params.tab === "practice" || params.tab === "live" || params.tab === "upcoming" || params.tab === "taken"
      ? params.tab
      : running.length > 0
        ? "live"
        : "practice";
  // Link-এ কোর্স না থাকলে: যে কোর্সে ওই tab-এ কিছু আছে
  const firstWithContent = {
    live: (running.find((exam) => !exam.submission) ?? running[0])?.courseSlug,
    practice: practiceExams.find((exam) => exam.bestScore === null)?.courseSlug,
    upcoming: exams.find((exam) => !isRunning(exam))?.courseSlug,
    taken:
      running.find((exam) => exam.submission)?.courseSlug ??
      resultsByCourse.find((course) => course.results.some((result) => result.status !== "absent"))?.summary.courseSlug,
  }[tab];
  const initialCourse =
    courses.find((course) => course.slug === params.course)?.slug ?? firstWithContent ?? courses[0]?.slug ?? "";

  // ---------- লাইভ ও আসন্ন ----------
  const facts = (setup: ExamSetup) => [
    setup.format === "mcq"
      ? t("facts.mcq", { count: n(setup.mcqCount) })
      : setup.format === "cq"
        ? t("facts.cq", { count: n(setup.cqCount) })
        : t("facts.mcqCq", { mcq: n(setup.mcqCount), cq: n(setup.cqCount) }),
    t("facts.marks", { marks: n(setup.totalMarks) }),
    t("facts.minutes", { minutes: n(setup.durationMinutes) }),
    ...(setup.mcqCount > 0
      ? [setup.negativePerWrong > 0 ? t("facts.negative", { mark: n(setup.negativePerWrong) }) : t("facts.noNegative")]
      : []),
  ];
  const toLiveItem = (exam: LiveExam): LiveExamItem => {
    const days = daysFromToday(exam.startsAt);
    const date = formatWeekdayDate(exam.startsAt, locale);
    const { submission } = exam;
    return {
      id: exam.examId,
      courseSlug: exam.courseSlug,
      subjectId: exam.subjectId,
      startsAt: Date.parse(exam.startsAt),
      endsAt: Date.parse(exam.endsAt),
      dayKey: dayKey(exam.startsAt),
      dayHeading: days === 0 ? t("today", { date }) : days === 1 ? t("tomorrow", { date }) : date,
      title: localize(exam.title, locale),
      formatLabel: t(`format.${exam.setup.format}`),
      windowText: formatClockRange(exam.startsAt, exam.endsAt, locale),
      facts: facts(exam.setup),
      href: routes.takeExam(exam.examId),
      submitted: submission && {
        text: t("live.submittedAt", { time: formatClock(submission.submittedAt, locale) }),
        mcqScore:
          submission.mcqScore &&
          t("live.got", { score: n(submission.mcqScore.score), total: n(submission.mcqScore.total) }),
        cqNote:
          submission.cqResultInDays &&
          t("live.cqNote", { min: n(submission.cqResultInDays.min), max: n(submission.cqResultInDays.max) }),
        resultHref: submission.cqResultInDays ? null : routes.results,
      },
    };
  };

  // ---------- দেওয়া পরীক্ষা (D-205) ----------
  // জমা দেওয়া চলমান লাইভ পরীক্ষা (লাইভ tab থেকে এখানে) + রেজাল্টের যেগুলোতে অংশ নিয়েছে; নতুনটা আগে।
  // খাতার button: রেজাল্টের আগে নিজের জমা দেওয়া খাতা, প্রকাশের পর শিক্ষকের দাগানো খাতা; শুধু MCQ হলে নেই।
  const subjectName = (id: string) => {
    const name = subjectNames.get(id);
    return name ? localize(name, locale) : "";
  };
  const submittedScript = (examId: string) => ({ href: routes.submittedScript(examId), label: t("taken.submittedScript"), marked: false });
  const fromRunning = running.flatMap((exam): (TakenExamItem & { at: string })[] => {
    const { submission } = exam;
    if (!submission) return [];
    return [
      {
        id: exam.examId,
        courseSlug: exam.courseSlug,
        subjectId: exam.subjectId,
        at: submission.submittedAt,
        when: formatDateTime(submission.submittedAt, locale),
        subject: subjectName(exam.subjectId),
        title: localize(exam.title, locale),
        score: submission.mcqScore && t("taken.mcqScore", { score: n(submission.mcqScore.score), total: n(submission.mcqScore.total) }),
        // খাতা না দিলে (০ পাতা) দেখার কিছু নেই — button না, লেখা "খাতা দাওনি"
        note: submission.cqPages === 0 ? t("taken.noScript") : submission.cqResultInDays ? t("taken.reviewing") : null,
        script: exam.setup.cqCount > 0 && submission.cqPages !== 0 ? submittedScript(exam.examId) : null,
      },
    ];
  });
  const fromResult = async (result: LiveExamResult): Promise<(TakenExamItem & { at: string })[]> => {
    if (result.status === "absent") return [];
    const hasCq = result.format !== "mcq";
    const base = {
      id: result.examId,
      courseSlug: result.courseSlug,
      subjectId: result.subjectId,
      at: result.examDate,
      when: formatDateTime(result.examDate, locale),
      subject: subjectName(result.subjectId),
      title: localize(result.title, locale),
    };
    if (result.status === "reviewing") {
      return [
        {
          ...base,
          score: result.mcqScore && t("taken.mcqScore", { score: n(result.mcqScore.score), total: n(result.mcqScore.total) }),
          note: t("taken.reviewing"),
          script: hasCq ? submittedScript(result.examId) : null,
        },
      ];
    }
    const marked = hasCq && (await getMockMarksheet(result.examId))?.cq?.hasAnnotatedScript;
    return [
      {
        ...base,
        score: `${n(result.score)}/${n(result.totalMarks)}`,
        note: null,
        script: marked ? { href: routes.answerScript(result.examId), label: t("taken.markedScript"), marked: true } : null,
      },
    ];
  };
  const runningIds = new Set(fromRunning.map((item) => item.id));
  const fromResults = (
    await Promise.all(resultsByCourse.flatMap((course) => course.results).map(fromResult))
  ).flat();
  const takenExams: TakenExamItem[] = [...fromRunning, ...fromResults.filter((item) => !runningIds.has(item.id))].sort(
    (a, b) => b.at.localeCompare(a.at)
  );

  // ---------- প্র্যাকটিস ----------
  const toPracticeItem = (exam: PracticeExam): PracticeItem => {
    const chapter = t("practice.chapter", { number: n(exam.chapterNumber) });
    const lecture = t("practice.lecture", { number: n(exam.lectureNumber), title: localize(exam.lectureTitle, locale) });
    const count = n(exam.questionCount);
    return {
      id: exam.id,
      courseSlug: exam.courseSlug,
      subjectId: exam.subjectId,
      href: routes.takePractice(exam.id),
      chapterKey: `${exam.courseSlug}-${exam.chapterNumber}`,
      chapterHeading: `${chapter}: ${localize(exam.chapterTitle, locale)}`,
      lectureText: lecture,
      pendingTitle: `${chapter} · ${lecture}`,
      pendingMeta: t("practice.pendingMeta", { count }),
      meta: t("practice.meta", { count }),
      bestText: exam.bestScore === null ? null : t("outOf", { score: n(exam.bestScore), total: count }),
    };
  };
  const toSelfItem = (item: SelfPractice): SelfPracticeItem => {
    const subjectName = subjectNames.get(item.subjectId);
    const chapters = t("practice.chapter", { number: item.chapterNumbers.map(n).join(", ") });
    const levels = item.difficulties.map((level) => t(`form.level.${level}`)).join(", ");
    const what =
      item.questions === "board"
        ? chapters
        : item.questions
            .map(({ kind, count }) => t("practice.kindCount", { kind: t(`form.kind.${kind}`), count: n(count) }))
            .join(", ");
    return {
      id: item.id,
      courseSlug: item.courseSlug,
      subjectId: item.subjectId,
      href: routes.takePractice(item.id),
      title: `${subjectName ? localize(subjectName, locale) : ""} · ${item.questions === "board" ? t("form.board") : chapters}`,
      meta: `${what} · ${levels}`,
      date: formatDayMonth(item.takenAt, locale),
      scoreText: item.score && t("outOf", { score: n(item.score.score), total: n(item.score.total) }),
    };
  };

  const kindLabels: Record<QuestionKind, string> = {
    creative: t("form.kind.creative"),
    mcq: t("form.kind.mcq"),
    short: t("form.kind.short"),
    knowledge: t("form.kind.knowledge"),
    comprehension: t("form.kind.comprehension"),
    math: t("form.kind.math"),
  };
  const levelLabels: Record<Difficulty, string> = {
    easy: t("form.level.easy"),
    medium: t("form.level.medium"),
    hard: t("form.level.hard"),
  };

  return (
    <ExamsView
      // অন্য link থেকে এলে (`?tab=`, `?course=`, `?subject=`) বাছাই নতুন করে
      key={`${params.tab ?? ""}/${params.course ?? ""}/${params.subject ?? ""}`}
      locale={locale}
      serverNow={now}
      courses={courses}
      initialCourse={initialCourse}
      // D-09-এর "এই বিষয়ের পরীক্ষা" (D-198): সেই কোর্সের বিষয় হলে বাছাই করা
      initialSubject={
        courses.find((course) => course.slug === initialCourse)?.subjects.find((subject) => subject.id === params.subject)?.id
      }
      initialTab={tab}
      liveExams={exams.map(toLiveItem)}
      takenExams={takenExams}
      practiceExams={practiceExams.map(toPracticeItem)}
      selfPractices={selfPractices.map(toSelfItem)}
      bank={bank.map((subject) => ({
        id: subject.id,
        name: localize(subject.name, locale),
        courseSlug: subject.courseSlug,
        boardCounts: subject.boardCounts,
        chapters: subject.chapters.map((chapter) => {
          const short = t("practice.chapter", { number: n(chapter.number) });
          return {
            id: chapter.id,
            short,
            label: `${short}: ${localize(chapter.title, locale)}`,
            topics: chapter.topics.map((topic) => ({ id: topic.id, label: localize(topic.title, locale) })),
          };
        }),
      }))}
      routinePdf={Object.fromEntries(routines.map((routine) => [routine.courseSlug, routine.pdfUrl]))}
      labels={{
        title: t("pageTitle"),
        tabs: t("tabs"),
        tab: { practice: t("tab.practice"), live: t("tab.live"), upcoming: t("tab.upcoming"), taken: t("tab.taken") },
        filter: { course: t("filter.course"), subject: t("filter.subject"), allSubjects: t("filter.allSubjects") },
        routine: t("routine"),
        noLive: t("noLive"),
        seeUpcoming: t("seeUpcoming"),
        noUpcoming: t("noUpcoming"),
        live: {
          live: t("live.tag"),
          minutesLeft: t.raw("live.minutesLeft"),
          hoursLeft: t.raw("live.hoursLeft"),
          take: t("live.take"),
          submitted: t("live.submitted"),
          mcqResult: t("live.mcqResult"),
          seeResult: t("live.seeResult"),
        },
        upcoming: { more: t("more") },
        noTaken: t("noTaken"),
        taken: { table: t("taken.table"), columns: t.raw("taken.columns") },
        practice: {
          pending: t("practice.pending"),
          start: t("practice.start"),
          done: t("practice.done"),
          doneHint: t("practice.doneHint"),
          best: t("practice.best"),
          again: t("practice.again"),
          self: t("practice.self"),
          got: t("practice.got"),
          more: t("more"),
          empty: t("practice.empty"),
          form: {
            title: t("form.title"),
            subject: t("filter.subject"),
            chapter: t("form.chapter"),
            topic: t("form.topic"),
            difficulty: t("form.difficulty"),
            multiple: t("form.multiple"),
            choose: t("form.choose"),
            chapterFirst: t("form.chapterFirst"),
            kinds: t("form.kinds"),
            kindsHint: t("form.kindsHint"),
            countPlaceholder: t("form.countPlaceholder"),
            countLabel: t.raw("form.countLabel"),
            board: t("form.board"),
            boardHint: t("form.boardHint"),
            total: t.raw("form.total"),
            start: t("form.start"),
            suggestion: t.raw("form.suggestion"),
            suggestionLabel: t.raw("form.suggestionLabel"),
            increase: t("form.increase"),
            decrease: t("form.decrease"),
            select: {
              selectAll: t("form.select.selectAll"),
              clear: t("form.select.clear"),
              selectedCount: t.raw("form.select.selectedCount"),
            },
            kind: kindLabels,
            level: levelLabels,
          },
        },
      }}
    />
  );
}
