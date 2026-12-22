import type { ReactNode } from "react";
import { getTranslations } from "next-intl/server";
import { PencilLineIcon } from "lucide-react";
import { CqQuestions } from "@/components/exam-take/cq-script";
import { FocusHeader } from "@/components/common/focus-header";
import { outlineButton } from "@/components/common/buttons";
import { examTakeSettings, practiceResultSettings, routes } from "@/config/site";
import type { Locale } from "@/i18n/config";
import { formatNumber } from "@/lib/format";
import { localize } from "@/lib/localized";
import {
  getMockAnswerKey,
  getMockCqSampleAnswers,
  getMockExamCqQuestions,
  getMockExamQuestions,
  getMockShortQuestions,
} from "@/lib/mock-data/exam-questions";
import type { PracticeSet } from "@/lib/mock-data/practice";
import type { LocalizedText } from "@/lib/types";
import { cn } from "@/lib/utils";

// D-08 নিজে প্র্যাকটিস, সৃজনশীল বা মেশানো (XM-B15): প্রশ্ন আর "নমুনা উত্তর দেখো"; student খাতায় লিখে নিজে মেলায়।
// জমা ও নম্বর নেই (শিক্ষকের কাছে যায় না)। দেখানো/লুকানো `<details>` দিয়ে — JavaScript ছাড়াই, server component।
// বোর্ড কাঠামোয় MCQ-ও থাকলে সেগুলোও এখানে, প্রতিটিতে "উত্তর দেখো"।

/** "নমুনা উত্তর দেখো" ⇄ "উত্তর লুকাও" */
function Reveal({ show, hide, children }: { show: string; hide: string; children: ReactNode }) {
  return (
    <details className="group flex flex-col gap-3">
      <summary
        className={cn(
          outlineButton,
          "w-full cursor-pointer list-none sm:w-auto sm:self-start [&::-webkit-details-marker]:hidden"
        )}
      >
        <span className="group-open:hidden">{show}</span>
        <span className="hidden group-open:inline">{hide}</span>
      </summary>
      <div className="mt-3 rounded-lg border-[1.5px] border-primary/40 bg-accent px-3.5 py-3 text-[15px]">{children}</div>
    </details>
  );
}

export async function SelfPracticePaper({ set, line, locale }: { set: PracticeSet; line: string; locale: Locale }) {
  const t = await getTranslations("ExamTake");
  const tExams = await getTranslations("Exams");
  const n = (value: number) => formatNumber(value, locale);
  const text = (value: LocalizedText) => localize(value, locale);
  const settings = practiceResultSettings;
  const partLetters = t("attempt.cq.partLetters").split(",");
  const optionLetters = t("attempt.optionLetters").split(",");
  const onlyCreative = set.kinds.every((item) => item.kind === "creative");
  const answerTitle = <b className="mb-1 block">{t("practice.answerTitle")}</b>;

  // ধরন ধরে অংশ, D-04-এ বাছা ক্রমে
  const sections = set.kinds.map(({ kind, count }, kindIndex) => {
    const heading = tExams("practice.kindCount", { kind: tExams(`form.kind.${kind}`), count: n(count) });

    if (kind === "creative") {
      const ref = { examId: `${set.key}-cq`, subjectId: set.subjectId, setup: { ...set.mcq.setup, format: "cq" as const, mcqCount: 0, cqCount: count } };
      const questions = getMockExamCqQuestions(ref);
      const answers = getMockCqSampleAnswers(ref);
      return {
        kind,
        heading,
        body: (
          <CqQuestions
            questions={questions.map((question, index) => ({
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
            extra={
              settings.showSampleAnswers
                ? Object.fromEntries(
                    questions.map((question, index) => [
                      question.id,
                      <Reveal key={question.id} show={t("practice.showAnswer")} hide={t("practice.hideAnswer")}>
                        {answerTitle}
                        <ul className="flex flex-col gap-1.5">
                          {(answers[index] ?? []).map((answer, partIndex) => (
                            <li key={partIndex} className="flex gap-2">
                              <b className="shrink-0">{partLetters[partIndex]}</b>
                              {text(answer)}
                            </li>
                          ))}
                        </ul>
                      </Reveal>,
                    ])
                  )
                : undefined
            }
          />
        ),
      };
    }

    if (kind === "mcq") {
      const questions = getMockExamQuestions(set.mcq);
      const key = getMockAnswerKey(set.mcq);
      return {
        kind,
        heading,
        body: (
          <ol className="flex flex-col gap-3 md:gap-4">
            {questions.map((question, index) => {
              const correct = key[question.id] ?? 0;
              return (
                <li key={question.id} className="flex flex-col gap-3 rounded-[10px] border bg-card p-4 md:p-5">
                  <div className="flex items-start gap-3">
                    <span className="flex h-8 min-w-8 shrink-0 items-center justify-center rounded-full bg-muted px-1 text-[15px] font-bold">
                      {n(index + 1)}
                    </span>
                    <p className="flex-1 pt-0.5 text-base font-medium md:text-[17px]">{text(question.text)}</p>
                  </div>
                  <ul className="grid gap-2 md:grid-cols-2">
                    {question.options.map((option, optionIndex) => (
                      <li key={optionIndex} className="flex min-h-11 items-center gap-3 rounded-[10px] border px-3.5 py-1.5 text-base">
                        <span aria-hidden="true" className="flex size-7 shrink-0 items-center justify-center rounded-full border-[1.5px] border-muted-foreground/70 text-sm font-semibold">
                          {optionLetters[optionIndex]}
                        </span>
                        {text(option)}
                      </li>
                    ))}
                  </ul>
                  {settings.showSampleAnswers && (
                    <Reveal show={t("practice.showMcqAnswer")} hide={t("practice.hideAnswer")}>
                      {t("practice.mcqAnswer", { letter: optionLetters[correct] ?? "", text: text(question.options[correct]) })}
                    </Reveal>
                  )}
                </li>
              );
            })}
          </ol>
        ),
      };
    }

    // সংক্ষিপ্ত, জ্ঞানমূলক, অনুধাবনমূলক, গাণিতিক: ছোট প্রশ্নের তালিকা
    const questions = getMockShortQuestions(set.subjectId, count, kindIndex * 2);
    return {
      kind,
      heading,
      body: (
        <ol className="flex flex-col gap-3">
          {questions.map((question, index) => (
            <li key={index} className="flex flex-col gap-3 rounded-[10px] border bg-card p-4 md:p-5">
              <div className="flex items-start gap-3">
                <span className="flex h-8 min-w-8 shrink-0 items-center justify-center rounded-full bg-muted px-1 text-[15px] font-bold">
                  {n(index + 1)}
                </span>
                <p className="flex-1 pt-0.5 text-base font-medium md:text-[17px]">{text(question.text)}</p>
              </div>
              {settings.showSampleAnswers && (
                <Reveal show={t("practice.showAnswer")} hide={t("practice.hideAnswer")}>
                  {answerTitle}
                  {text(question.answer)}
                </Reveal>
              )}
            </li>
          ))}
        </ol>
      ),
    };
  });

  return (
    <div className="flex min-h-dvh flex-col">
      <FocusHeader
        title={onlyCreative ? t("practice.selfCqTitle") : t("practice.selfTitle")}
        subtitle={line}
        backHref={routes.practiceExams}
        backLabel={t("practice.backToPractice")}
      />
      <main className="mx-auto flex w-full max-w-[860px] flex-1 flex-col gap-4 px-4 py-3.5 md:gap-5 md:p-6">
        {settings.showNotice && (
          <p className="flex items-center gap-2 rounded-[10px] bg-muted px-3.5 py-2.5 text-sm text-muted-foreground">
            <PencilLineIcon aria-hidden="true" className="size-[18px] shrink-0" />
            {t("practice.selfNotice")}
          </p>
        )}
        {sections.length === 1
          ? sections[0].body
          : sections.map((section) => (
              <section key={section.kind} aria-label={section.heading} className="flex flex-col gap-3">
                <h2 className="text-[19px] font-bold md:text-[22px]">{section.heading}</h2>
                {section.body}
              </section>
            ))}
      </main>
    </div>
  );
}
