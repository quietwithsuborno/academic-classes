import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { getTranslations } from "next-intl/server";
import { NotebookPenIcon } from "lucide-react";
import { filledButton, outlineButton } from "@/components/common/buttons";
import { EmptyState } from "@/components/common/empty-state";
import { MistakeBook } from "@/components/mistakes/mistake-book";
import type { MistakeItem } from "@/components/mistakes/mistake-card";
import { ReportButton } from "@/components/question-report/report-button";
import { getReportLabels } from "@/components/question-report/report-labels";
import { mistakesSettings, questionReportSettings, routes, siteConfig } from "@/config/site";
import { getCurrentLocale } from "@/lib/current-locale";
import { formatNumber } from "@/lib/format";
import { localize } from "@/lib/localized";
import { requireDemoStudent } from "@/lib/mock-data/auth";
import { getMockCourseSubjects } from "@/lib/mock-data/course-subjects";
import { getMockMistakes, getMockReportedQuestions } from "@/lib/mock-data/mistakes";

type Props = { searchParams: Promise<{ exam?: string | string[] }> };

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Mistakes");
  return { title: `${t("pageTitle")} | ${siteConfig.name}` };
}

// Portal-এর page-এর ভেতরের navigation-ও cookie-নির্ভর আর blocking (D-142)
export const instant = false;

// URL-এর `?exam=` (মার্কশিটের "ভুল ২টা আবার করো") পড়া অংশ Suspense-এর ভেতরে (cacheComponents, D-78)
export default function MistakesPage({ searchParams }: Props) {
  if (!mistakesSettings.enabled) notFound();
  return (
    <Suspense
      fallback={<div aria-busy="true" className="h-[480px] animate-pulse rounded-[10px] border bg-card motion-reduce:animate-none" />}
    >
      <MistakesContent searchParams={searchParams} />
    </Suspense>
  );
}

// D-19 ভুলের খাতা (D-242): সব পরীক্ষা ও প্র্যাকটিসের ভুল MCQ এক জায়গায়; আবার করে ঠিক হলে তালিকা থেকে সরে।
async function MistakesContent({ searchParams }: Props) {
  await requireDemoStudent();
  // প্র্যাকটিস আর পরীক্ষার mock সময় এখনকার থেকে (D-96)
  await connection();
  const { exam } = await searchParams;
  const locale = await getCurrentLocale();
  const [t, te, all, reported, reportLabels] = await Promise.all([
    getTranslations("Mistakes"),
    getTranslations("ExamTake"),
    getMockMistakes(),
    getMockReportedQuestions(),
    getReportLabels(),
  ]);
  const examId = typeof exam === "string" ? exam : null;
  const mistakes = examId ? all.filter((item) => item.sources.some((source) => source.id === examId)) : all;
  const examTitle = mistakes[0]?.sources.find((source) => source.id === examId)?.title;
  const n = (value: number) => formatNumber(value, locale);

  const sourceText = ({ kind, title }: (typeof all)[number]["sources"][number]) => {
    if (!title) return t("fromSelfPractice");
    const name = localize(title, locale);
    return kind === "exam" ? name : t("fromPractice", { lecture: name });
  };
  const items: MistakeItem[] = mistakes.map((item, index) => ({
    id: item.id,
    subjectId: item.subjectId,
    text: localize(item.text, locale),
    figure: item.figure && localize(item.figure, locale),
    options: item.options.map((option) => localize(option, locale)),
    myAnswer: item.myAnswer,
    source: mistakesSettings.showSource ? item.sources.map(sourceText).join(", ") : null,
    report: questionReportSettings.enabled ? (
      <ReportButton
        questionId={item.id}
        questionName={te("attempt.cq.title", { number: n(index + 1) })}
        reported={reported.has(item.id)}
        maxLength={questionReportSettings.noteMaxLength}
        labels={reportLabels}
      />
    ) : null,
  }));
  const subjects = [...new Map(mistakes.map((item) => [item.subjectId, item.courseSlug]))].map(([id, courseSlug]) => {
    const name = getMockCourseSubjects(courseSlug).find((subject) => subject.id === id)?.name;
    return { id, label: name ? localize(name, locale) : id };
  });

  return (
    <div className="flex flex-col gap-3 lg:gap-4">
      <div className="flex flex-col gap-1">
        <h1 className="text-[22px] font-bold lg:text-[30px]">{t("pageTitle")}</h1>
        <p className="text-[15px] text-muted-foreground">{t("intro")}</p>
      </div>
      {examId && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          {examTitle && <p className="text-[15px] font-semibold">{t("onlyExam", { exam: localize(examTitle, locale) })}</p>}
          <Link href={routes.mistakes} className={outlineButton}>
            {t("showAll")}
          </Link>
        </div>
      )}
      <MistakeBook
        // পরীক্ষার link আর পুরো খাতার মধ্যে গেলে নতুন তালিকা
        key={examId ?? "all"}
        initial={{
          items,
          subjects: mistakesSettings.showSubjectFilter ? subjects : [],
          numbers: Array.from({ length: items.length + 1 }, (_, index) => n(index)),
        }}
        allowReveal={mistakesSettings.allowReveal}
        empty={
          <EmptyState
            icon={<NotebookPenIcon aria-hidden="true" />}
            title={t("emptyTitle")}
            action={
              <Link href={routes.practiceExams} className={filledButton}>
                {t("goToPractice")}
              </Link>
            }
          >
            {t("empty")}
          </EmptyState>
        }
        labels={{
          letters: te("attempt.optionLetters").split(","),
          options: t("options"),
          before: t.raw("before"),
          wrong: t("wrong"),
          correct: t("correct"),
          shown: t("shown"),
          gone: t("gone"),
          failed: t("failed"),
          explanation: te("solution.explanation"),
          reveal: t("reveal"),
          retry: t("retry"),
          dismiss: t("dismiss"),
          filter: t("filter"),
          all: t("all"),
          left: t.raw("left"),
        }}
      />
    </div>
  );
}
