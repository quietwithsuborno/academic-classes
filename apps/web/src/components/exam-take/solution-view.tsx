import { getTranslations } from "next-intl/server";
import { CheckIcon, XIcon } from "lucide-react";
import { CqQuestions } from "@/components/exam-take/cq-script";
import { FocusHeader } from "@/components/common/focus-header";
import { SolutionBody, type SolutionStatus } from "@/components/exam-take/solution-body";
import { ReportButton } from "@/components/question-report/report-button";
import { getReportLabels } from "@/components/question-report/report-labels";
import { examTakeSettings, questionReportSettings, solutionSettings } from "@/config/site";
import type { Locale } from "@/i18n/config";
import { formatNumber } from "@/lib/format";
import { localize } from "@/lib/localized";
import { getMockReportedQuestions } from "@/lib/mock-data/mistakes";
import type { Solution } from "@/lib/mock-data/solution";
import type { LocalizedText } from "@/lib/types";
import { cn } from "@/lib/utils";

// D-08 সমাধান (XM-B16, RS-B07): MCQ-তে প্রতিটি প্রশ্নে সঠিক উত্তর (সবুজ ✓), নিজের ভুল উত্তর (লাল ✕), পাওয়া/কাটা নম্বর, ব্যাখ্যা;
// filter সব/সঠিক/ভুল/উত্তর দাওনি। CQ-তে প্রশ্ন ও নমুনা উত্তর। লাইভ পরীক্ষা আর প্র্যাকটিস দুটোরই।
// স্থির: প্রশ্ন, সঠিক উত্তর, নিজের উত্তর। বাকি `solutionSettings`-এ (D-204)।

type Props = {
  solution: Solution;
  /** উপরের বারের নাম (পরীক্ষার নাম বা "প্র্যাকটিস পরীক্ষা") */
  title: string;
  back: { href: string; label: string };
  locale: Locale;
};

export async function SolutionView({ solution, title, back, locale }: Props) {
  const t = await getTranslations("ExamTake");
  const n = (value: number) => formatNumber(value, locale);
  const text = (value: LocalizedText) => localize(value, locale);
  const settings = solutionSettings;
  const letters = t("attempt.optionLetters").split(",");
  const partLetters = t("attempt.cq.partLetters").split(",");
  const { mcq, cq } = solution;
  const [reported, reportLabels] = await Promise.all([getMockReportedQuestions(), getReportLabels()]);
  // প্রশ্নে ভুল থাকলে জানানো (FR-QB-19, D-237)
  const reportButton = (questionId: string, questionNumber: string) =>
    questionReportSettings.enabled ? (
      <ReportButton
        questionId={questionId}
        questionName={t("attempt.cq.title", { number: questionNumber })}
        reported={reported.has(questionId)}
        maxLength={questionReportSettings.noteMaxLength}
        labels={reportLabels}
      />
    ) : null;

  const items =
    mcq?.questions.map((question, index) => {
      const right = mcq.key[question.id] ?? 0;
      const mine = mcq.answers[index] ?? -1;
      const status: SolutionStatus = mine < 0 ? "skipped" : mine === right ? "correct" : "wrong";
      const marks =
        status === "correct"
          ? `+${n(mcq.markPerCorrect)}`
          : status === "wrong"
            ? mcq.negativePerWrong > 0
              ? `−${n(mcq.negativePerWrong)}`
              : null
            : n(0);
      const tagText = [t(`solution.status.${status}`), settings.showMarks && marks].filter(Boolean).join(" · ");
      const node = (
        <section
          aria-labelledby={`s-${question.id}`}
          className="flex flex-col gap-3 rounded-[10px] border bg-card p-4 md:p-5"
        >
          <span
            className={cn(
              "flex items-center gap-1 self-start rounded-full px-2.5 py-1 text-[13px] font-semibold",
              status === "correct" && "bg-success/12 text-success",
              status === "wrong" && "bg-destructive/12 text-destructive",
              status === "skipped" && "bg-muted text-muted-foreground"
            )}
          >
            {status === "correct" && <CheckIcon aria-hidden="true" className="size-3.5" strokeWidth={3} />}
            {status === "wrong" && <XIcon aria-hidden="true" className="size-3.5" strokeWidth={3} />}
            {tagText}
          </span>
          <div className="flex items-start gap-3">
            <span className="flex h-8 min-w-8 shrink-0 items-center justify-center rounded-full bg-muted px-1 text-[15px] font-bold">
              {n(index + 1)}
            </span>
            <p id={`s-${question.id}`} className="flex-1 pt-0.5 text-base font-medium md:text-[17px]">
              {text(question.text)}
            </p>
          </div>
          {question.figure && (
            <div className="flex h-[150px] items-center justify-center rounded-lg border-[1.5px] border-dashed bg-muted/40 px-4 text-center text-sm text-muted-foreground">
              {text(question.figure)}
            </div>
          )}
          <ul className="grid gap-2.5 md:grid-cols-2">
            {question.options.map((option, optionIndex) => {
              const isRight = optionIndex === right;
              const isMine = optionIndex === mine;
              const note = isRight
                ? isMine
                  ? t("solution.rightMine")
                  : t("solution.right")
                : isMine
                  ? t("solution.wrongMine")
                  : null;
              return (
                <li
                  key={optionIndex}
                  className={cn(
                    "flex min-h-12 flex-wrap items-center gap-x-3 gap-y-1 rounded-[10px] border-[1.5px] px-3.5 py-1.5 text-base",
                    isRight && "border-2 border-success bg-success/8",
                    isMine && !isRight && "border-2 border-destructive bg-destructive/8"
                  )}
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      "flex size-7 shrink-0 items-center justify-center rounded-full border-[1.5px] text-sm font-semibold",
                      isRight
                        ? "border-success bg-success text-success-foreground"
                        : isMine
                          ? "border-destructive bg-destructive text-background"
                          : "border-muted-foreground/70"
                    )}
                  >
                    {letters[optionIndex]}
                  </span>
                  <span className="flex-1">{text(option)}</span>
                  {note && (
                    <em
                      className={cn(
                        "flex items-center gap-1 text-[13px] font-semibold not-italic",
                        isRight ? "text-success" : "text-destructive"
                      )}
                    >
                      {isRight ? <CheckIcon aria-hidden="true" className="size-3.5" strokeWidth={3} /> : <XIcon aria-hidden="true" className="size-3.5" strokeWidth={3} />}
                      {note}
                    </em>
                  )}
                </li>
              );
            })}
          </ul>
          {settings.showExplanation && mcq.explanations[question.id] && (
            <p className="rounded-lg bg-muted px-3.5 py-3 text-[15px]">
              <b>{t("solution.explanation")}</b> {text(mcq.explanations[question.id])}
            </p>
          )}
          {reportButton(question.id, n(index + 1))}
        </section>
      );
      return { id: question.id, status, node };
    }) ?? [];

  const count = (status: SolutionStatus) => items.filter((item) => item.status === status).length;

  return (
    <div className="flex min-h-dvh flex-col">
      <FocusHeader title={title} subtitle={back.label} backHref={back.href} backLabel={back.label} />
      <main className="mx-auto flex w-full max-w-[860px] flex-1 flex-col gap-3.5 px-4 py-4 md:gap-4 md:p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h1 className="text-[22px] font-bold lg:text-[30px]">{t("solution.title")}</h1>
          {settings.showScore && mcq?.score && (
            <b className="text-base md:text-lg">{t("solution.score", { score: n(mcq.score.score), total: n(mcq.score.total) })}</b>
          )}
        </div>
        <SolutionBody
          tabs={{ label: t("attempt.tabsLabel"), mcq: t("attempt.tabMcq"), cq: t("attempt.tabCq") }}
          mcq={
            mcq && {
              filterLabel: t("solution.filterLabel"),
              empty: t("solution.empty"),
              items,
              filters: settings.showFilter
                ? [
                    { key: "all", label: t("solution.filter", { label: t("solution.all"), count: n(items.length) }) },
                    { key: "correct", label: t("solution.filter", { label: t("solution.status.correct"), count: n(count("correct")) }) },
                    { key: "wrong", label: t("solution.filter", { label: t("solution.status.wrong"), count: n(count("wrong")) }) },
                    { key: "skipped", label: t("solution.filter", { label: t("solution.status.skipped"), count: n(count("skipped")) }) },
                  ]
                : null,
            }
          }
          cq={
            cq && (
              <CqQuestions
                questions={cq.questions.map((question, index) => ({
                  id: question.id,
                  title: t("attempt.cq.title", { number: n(index + 1) }),
                  marks: examTakeSettings.showQuestionMarks
                    ? t("attempt.cq.marks", { marks: question.parts.reduce((sum, part) => sum + part.marks, 0) })
                    : null,
                  stem: text(question.stem),
                  parts: question.parts.map((part, partIndex) => ({
                    letter: partLetters[partIndex] ?? "",
                    text: text(part.text),
                    marks: examTakeSettings.showQuestionMarks ? n(part.marks) : null,
                  })),
                }))}
                extra={Object.fromEntries(
                  cq.questions.map((question, index) => [
                    question.id,
                    <div key={question.id} className="flex flex-col gap-3">
                    <div className="rounded-lg border-[1.5px] border-success/50 bg-success/8 px-3.5 py-3 text-[15px]">
                      <b className="mb-1 block">{t("practice.answerTitle")}</b>
                      <ul className="flex flex-col gap-1.5">
                        {(cq.answers[index] ?? []).map((answer, partIndex) => (
                          <li key={partIndex} className="flex gap-2">
                            <b className="shrink-0">{partLetters[partIndex]}</b>
                            {text(answer)}
                          </li>
                        ))}
                      </ul>
                    </div>
                    {reportButton(question.id, n(index + 1))}
                    </div>,
                  ])
                )}
              />
            )
          }
        />
      </main>
    </div>
  );
}
