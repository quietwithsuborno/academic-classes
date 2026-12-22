import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { getTranslations } from "next-intl/server";
import { cqLabels, mcqAttemptLabels, topBarLabels } from "@/components/exam-take/attempt-labels";
import { ExamStart } from "@/components/exam-take/exam-start";
import { ExamSubmitted } from "@/components/exam-take/exam-submitted";
import { McqAttempt } from "@/components/exam-take/mcq-attempt";
import { examTakeSettings, openQuestionConfig, routes, siteConfig } from "@/config/site";
import { getCurrentLocale } from "@/lib/current-locale";
import { formatNumber, getNumberLocale } from "@/lib/format";
import { localize } from "@/lib/localized";
import { requireStudent } from "@/lib/mock-data/auth";
import { getMockExamToTake, getMockLiveExam, nowIso } from "@/lib/mock-data/exam-attempt";
import { getMockExamCqQuestions, getMockExamQuestions } from "@/lib/mock-data/exam-questions";
import { formatClock } from "@/lib/schedule-format";

type Props = { params: Promise<{ examId: string }> };

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("ExamTake");
  return { title: `${t("metaTitle")} | ${siteConfig.name}` };
}

// Login, শুরু করার cookie আর এখনকার সময় দেখে (D-142)
export const instant = false;

// D-08 পরীক্ষা দেওয়া (D-04-এর "পরীক্ষা দাও")। Window-এর বাইরে বা জমা দেওয়া হয়ে গেলে পরীক্ষা page-এ (XM-B02)।
// শুরু না করলে "শুরুর আগে", শুরু করলে পরীক্ষা: MCQ (XM-2), timer/internet/বের হওয়া (XM-3), জমা (XM-4), CQ ও খাতা (XM-5);
// জমা দিলে জমার পরের page।
export default async function TakeExamPage({ params }: Props) {
  await requireStudent();
  await connection();
  const { examId } = await params;
  const live = await getMockLiveExam(examId);
  if (live?.submission) return <ExamSubmitted exam={live} submission={live.submission} locale={await getCurrentLocale()} />;
  const toTake = await getMockExamToTake(examId);
  if (!toTake) redirect(routes.liveExams);

  if (!toTake.attempt) return <ExamStart toTake={toTake} now={nowIso()} />;

  const t = await getTranslations("ExamTake");
  const tExams = await getTranslations("Exams");
  const locale = await getCurrentLocale();
  const { exam, attempt } = toTake;
  const n = (value: number) => formatNumber(value, locale);
  const questions = getMockExamQuestions(exam);
  const cqQuestions = getMockExamCqQuestions(exam);
  const partLetters = t("attempt.cq.partLetters").split(",");
  const numberCount = Math.max(questions.length, openQuestionConfig.examScriptMaxPages) + 1;

  return (
    <McqAttempt
      target={{ kind: "exam", examId: exam.examId }}
      numberLocale={getNumberLocale(locale)}
      storageKey={`exam:${exam.examId}:${attempt.startedAt}`}
      exitHref={routes.liveExams}
      showSaveStatus={examTakeSettings.showSaveStatus}
      numbers={Array.from({ length: numberCount }, (_, index) => n(index))}
      cq={
        cqQuestions.length > 0
          ? {
              questions: cqQuestions.map((question, index) => ({
                id: question.id,
                title: t("attempt.cq.title", { number: n(index + 1) }),
                marks: examTakeSettings.showQuestionMarks
                  ? t("attempt.cq.marks", { marks: question.parts.reduce((sum, part) => sum + part.marks, 0) })
                  : null,
                stem: localize(question.stem, locale),
                parts: question.parts.map((part, partIndex) => ({
                  letter: partLetters[partIndex] ?? "",
                  text: localize(part.text, locale),
                  marks: examTakeSettings.showQuestionMarks ? n(part.marks) : null,
                })),
              })),
              maxNumber: { pages: n(openQuestionConfig.examScriptMaxPages), mb: n(openQuestionConfig.examScriptMaxFileMb) },
              labels: await cqLabels(),
            }
          : null
      }
      questions={questions.map((question, index) => ({
        id: question.id,
        number: n(index + 1),
        text: localize(question.text, locale),
        options: question.options.map((option) => localize(option, locale)),
        marks: examTakeSettings.showQuestionMarks ? t("attempt.marks", { marks: question.marks }) : null,
        figure: question.figure ? localize(question.figure, locale) : null,
      }))}
      topBar={{
        endsAtMs: Date.parse(attempt.endsAt),
        serverNowMs: Date.parse(nowIso()),
        locale,
        hasCq: exam.setup.cqCount > 0,
        cqWarningSeconds: openQuestionConfig.examCqPhotoWarningMinutes * 60,
        labels: await topBarLabels({
          title: localize(exam.title, locale),
          subtitle:
            exam.setup.format === "mcq-cq"
              ? t("attempt.subtitleMcqCq", { mcq: n(questions.length), cq: n(cqQuestions.length) })
              : t("attempt.subtitle", {
                  format: tExams(`format.${exam.setup.format}`),
                  count: n(exam.setup.format === "cq" ? cqQuestions.length : questions.length),
                }),
          exitText: t("attempt.exitText", { time: formatClock(attempt.endsAt, locale) }),
        }),
      }}
      labels={await mcqAttemptLabels()}
    />
  );
}
