import { getTranslations } from "next-intl/server";
import { mcqAttemptLabels, topBarLabels } from "@/components/exam-take/attempt-labels";
import { McqAttempt } from "@/components/exam-take/mcq-attempt";
import { PracticeResult } from "@/components/exam-take/practice-result";
import { SelfPracticePaper } from "@/components/exam-take/self-practice-paper";
import { practiceResultSettings, routes } from "@/config/site";
import type { Locale } from "@/i18n/config";
import { formatNumber, getNumberLocale } from "@/lib/format";
import { localize } from "@/lib/localized";
import { getMockExamQuestions } from "@/lib/mock-data/exam-questions";
import { type PracticeSet, type PracticeState, gradePractice, isMcqOnly } from "@/lib/mock-data/practice";

// D-08 প্র্যাকটিসের দুই route-এর একই কাজ (`practice/[practiceId]` আর `practice/new`):
// জমা দেওয়া থাকলে ফল, শুধু MCQ হলে প্রশ্ন (timer ছাড়া), অন্য ধরন থাকলে নিজে মেলানোর page।

type Props = {
  set: PracticeSet;
  state: PracticeState;
  locale: Locale;
  /** `practice/new` থেকে: আগের জমা থাকলেও নতুন বার শুরু (ফল নয়) */
  startFresh?: boolean;
};

export async function PracticeView({ set, state, locale, startFresh = false }: Props) {
  const t = await getTranslations("ExamTake");
  const n = (value: number) => formatNumber(value, locale);
  const line = set.lecture
    ? t("practice.lectureLine", {
        chapter: n(set.lecture.chapterNumber),
        lecture: n(set.lecture.lectureNumber),
        title: localize(set.lecture.title, locale),
      })
    : t("practice.selfLine", {
        subject: localize(set.subjectName, locale),
        chapters: set.chapterNumbers.map(n).join(", "),
        count: n(set.kinds.reduce((sum, item) => sum + item.count, 0)),
      });

  if (!isMcqOnly(set)) return <SelfPracticePaper set={set} line={line} locale={locale} />;

  const back = set.lecture
    ? { href: routes.courseLearn(set.courseSlug, set.subjectId), label: t("practice.backToLecture") }
    : { href: routes.practiceExams, label: t("practice.backToPractice") };

  if (state.result && !startFresh) {
    return (
      <PracticeResult
        practiceKey={set.key}
        line={line}
        result={gradePractice(set, state.result.answers)}
        prevBest={state.result.prevBest}
        back={back}
        locale={locale}
      />
    );
  }

  const attempt = state.result ? state.attempt + 1 : state.attempt;
  const questions = getMockExamQuestions(set.mcq);
  return (
    <McqAttempt
      // নিজে বাছা প্র্যাকটিস প্রথম জমায় বাছাইও পাঠায়, যাতে ফলের ঠিকানা থেকে আবার বানানো যায়
      target={{ kind: "practice", key: set.key, query: set.query, attempt }}
      notice={practiceResultSettings.showNotice ? t("practice.notice") : null}
      numberLocale={getNumberLocale(locale)}
      storageKey={`practice:${set.key}:${attempt}`}
      exitHref={back.href}
      showSaveStatus={false}
      numbers={Array.from({ length: questions.length + 1 }, (_, index) => n(index))}
      cq={null}
      questions={questions.map((question, index) => ({
        id: question.id,
        number: n(index + 1),
        text: localize(question.text, locale),
        options: question.options.map((option) => localize(option, locale)),
        // প্র্যাকটিসে প্রতি প্রশ্নে ১, ভুলে কাটা নেই (UI-80); wireframe-এ প্রশ্নের নম্বর লেখা নেই
        marks: null,
        figure: question.figure ? localize(question.figure, locale) : null,
      }))}
      topBar={{
        endsAtMs: null,
        serverNowMs: 0,
        locale,
        hasCq: false,
        cqWarningSeconds: 0,
        labels: {
          ...(await topBarLabels({ title: set.lecture ? t("practice.title") : t("practice.selfTitle"), subtitle: line, exitText: "" })),
          exit: t("practice.exit"),
        },
      }}
      labels={await mcqAttemptLabels()}
    />
  );
}
