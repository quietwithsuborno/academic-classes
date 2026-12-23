import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { getLocale, getTranslations } from "next-intl/server";
import { ArrowLeftIcon, CircleCheckIcon, PrinterIcon } from "lucide-react";
import { filledButton, filledButtonLg, focusRing, outlineButton, outlineButtonLg } from "@/components/common/buttons";
import { QbPaperBuilder, type QbPaperBuilderLabels } from "@/components/qb-papers/qb-paper-builder";
import { formatQbDuration, type QbDurationLabels } from "@/components/qb-papers/qb-paper-format";
import type { QbPaperPreviewLabels } from "@/components/qb-papers/qb-paper-preview";
import { QbPaperPublish, type QbPaperPublishLabels } from "@/components/qb-papers/qb-paper-publish";
import { QbPaperRulesForm, type QbPaperRulesLabels } from "@/components/qb-papers/qb-paper-rules";
import { getQbRichLabels } from "@/components/qb-write/qb-rich-labels";
import { qbPaperSettings, routes } from "@/config/site";
import { defaultLocale, isLocale, type Locale } from "@/i18n/config";
import { formatNumber } from "@/lib/format";
import { QB_BOARDS } from "@/lib/mock-data/question-bank-list";
import { QB_EXAM_BATCHES, getMockQbPaperEntry, getMockQbPaperPool, mockQbMyExamQuestionIds } from "@/lib/mock-data/question-bank-papers";
import { getMockQbCatalogForStaff, qbSubjectAllowed, requireStaff } from "@/lib/mock-data/staff";
import { qbDhakaIso, qbPaperMinutes } from "@/lib/qb-paper";
import { currentTime, dayKey, formatClock, formatDayMonth } from "@/lib/schedule-format";
import type { QbDifficulty, QbOnlineExam, QbPaper, QbPaperRules, QbQuestionType } from "@/lib/types";
import { cn } from "@/lib/utils";

export const instant = false; // কে login করা তা API থেকে জানা পর্যন্ত page অপেক্ষা করে (D-142)

// Q-07 প্রশ্নপত্র (spec §৯, wireframe Q07-Rules / Paper / Pin / Publish / Published)।
// এক page, তিন রূপ (URL-এ): নিয়ম (`?step=rules`, প্রশ্নপত্র না থাকলে এটাই), প্রশ্নপত্র (সাধারণ),
// প্রকাশ হয়েছে (`?done=published`)। প্রকাশের পাতার "প্রিন্টও করুন" = `?print=1` (প্রশ্নপত্র খুলেই প্রিন্ট)।
// সব হিসাব `lib/qb-paper`-এ; কাজ server action-এ (mock cookie); লেখা এখানে server-এ বানিয়ে props-এ।
export async function generateMetadata() {
  const t = await getTranslations("QbPapers");
  const tq = await getTranslations("QuestionBank");
  return { title: `${t("title")} | ${tq("title")} | Academic Classes` };
}

export default function QbPapersPage({ searchParams }: PageProps<"/staff/question-bank/papers">) {
  return (
    <Suspense>
      <QbPapersContent searchParams={searchParams} />
    </Suspense>
  );
}

async function QbPapersContent({ searchParams }: { searchParams: PageProps<"/staff/question-bank/papers">["searchParams"] }) {
  const user = await requireStaff("papers");
  await connection();
  const rawLocale = await getLocale();
  const locale: Locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const t = await getTranslations("QbPapers");
  const tm = await getTranslations("QbDashboard.mine");
  const tl = await getTranslations("QbList");
  const params = await searchParams;
  const step = typeof params.step === "string" ? params.step : "";
  const done = params.done === "published";
  const autoPrint = params.print === "1";
  const s = qbPaperSettings;

  const [catalog, everything, entry] = await Promise.all([getMockQbCatalogForStaff(), getMockQbPaperPool(), getMockQbPaperEntry(user)]);
  // Teacher শুধু নিজের course-এর বিষয় থেকে প্রশ্নপত্র বানান (client, 21 Dec)
  const pool = everything.filter((question) => qbSubjectAllowed(user, question.subjectId));
  const mine = mockQbMyExamQuestionIds(entry);
  const paper = entry.paper;
  const n = (value: number) => formatNumber(value, locale);
  const digits = Array.from({ length: 10 }, (_, digit) => formatNumber(digit, locale)).join("");
  const types = Object.fromEntries(
    (["mcq", "short", "knowledge", "comprehension", "cq", "multi", "shared", "math", "trueFalse"] as QbQuestionType[]).map((type) => [type, tm(`types.${type}`)])
  );
  const difficulty = { easy: tl("difficulty.easy"), medium: tl("difficulty.medium"), hard: tl("difficulty.hard") } satisfies Record<QbDifficulty, string>;
  const duration: QbDurationLabels = { hoursMinutes: t.raw("duration.hoursMinutes") as string, hours: t.raw("duration.hours") as string, minutes: t.raw("duration.minutes") as string };
  const h1 = <h1 className="text-[22px] font-bold lg:text-[30px]">{t("buildTitle")}</h1>;

  // ---------- নিয়ম ----------
  if (!paper || step === "rules") {
    const firstSubject = catalog.subjects.find((item) => item.classId === "hsc") ?? catalog.subjects[0];
    const initial: QbPaperRules = paper?.rules ?? {
      classId: firstSubject.classId,
      subjectId: firstSubject.id,
      chapterIds: firstSubject.chapters.map((chapter) => chapter.id),
      topicIds: [],
      types: s.defaultTypes.map((rule) => ({ ...rule })),
      mix: { ...s.defaultMix },
      boardFirst: true,
      eachTopic: true,
      skipMine: true,
    };
    const raw = (key: string) => t.raw(`rules.${key}`) as string;
    const labels: QbPaperRulesLabels = {
      ...(Object.fromEntries(
        ["from", "className", "subject", "chapters", "chaptersHint", "topics", "topicsHint", "allTopics", "kinds", "addType", "count", "marks", "answer", "removeType", "more", "boardFirst", "eachTopic", "skipMine", "moreHint", "summary", "totalQuestions", "fullMarks", "marksPart", "time", "inBank", "bankPart", "enough", "short", "noChapter", "title", "titlePlaceholder", "defaultTitle", "build", "building", "error", "pieces"].map((key) => [key, raw(key)])
      ) as Omit<QbPaperRulesLabels, "types" | "duration" | "mix">),
      types,
      duration,
      mix: {
        title: t("mix.title"),
        easy: t("mix.easy"),
        medium: t("mix.medium"),
        hard: t("mix.hard"),
        firstThumb: t("mix.firstThumb"),
        secondThumb: t("mix.secondThumb"),
        part: t.raw("mix.part") as string,
      },
    };
    return (
      <>
        {paper && (
          <Link href={routes.qbPapers} className={cn("mb-2 inline-flex min-h-11 items-center gap-1.5 rounded-md text-[15px] font-semibold text-primary hover:underline", focusRing)}>
            <ArrowLeftIcon aria-hidden="true" className="size-[18px]" />
            {t("backToPaper")}
          </Link>
        )}
        {h1}
        <p className="mt-1 text-[15px] text-muted-foreground">{t("rulesSub")}</p>
        <QbPaperRulesForm
          labels={labels}
          catalog={{
            classes: catalog.classes,
            subjects: catalog.subjects.map((item) => ({ id: item.id, classId: item.classId, name: item.name, chapters: item.chapters })),
          }}
          pool={pool}
          mine={mine}
          initial={initial}
          initialTitle={paper?.title ?? ""}
          addableTypes={s.addableTypes}
          minutes={s.minutes}
          showMix={s.showDifficultyMix}
          showBankCount={s.showBankCount}
          showTopics={s.showTopicNote}
          digits={digits}
          doneHref={routes.qbPapers}
        />
      </>
    );
  }

  const subject = catalog.subjects.find((item) => item.id === paper.rules.subjectId);
  const minutes = qbPaperMinutes(paper.rules.types, s.minutes);
  const when = (exam: QbOnlineExam) => ({ date: formatDayMonth(qbDhakaIso(exam.date), locale), time: formatClock(qbDhakaIso(exam.date, exam.start), locale) });
  const batchOf = (id: string) => QB_EXAM_BATCHES.find((batch) => batch.id === id) ?? QB_EXAM_BATCHES[0];

  // ---------- প্রকাশ হয়েছে ----------
  if (done && paper.exam?.status === "published") {
    const exam = paper.exam;
    const batch = batchOf(exam.batchId);
    return (
      <section aria-labelledby="qp-published" className="mx-auto mt-4 flex max-w-[560px] flex-col items-center gap-3 rounded-[10px] border bg-card px-5 py-8 text-center lg:mt-10 lg:px-10">
        <CircleCheckIcon aria-hidden="true" className="size-14 text-success" />
        <h1 id="qp-published" className="text-[22px] font-bold lg:text-[30px]">
          {t("published.title")}
        </h1>
        <p className="text-[15px] text-muted-foreground">{t("published.body", { ...when(exam), batch: batch.name, n: n(batch.students) })}</p>
        <div className="mt-2 flex flex-wrap justify-center gap-2">
          <Link href={`${routes.qbPapers}?print=1`} className={outlineButtonLg}>
            <PrinterIcon aria-hidden="true" className="size-[18px]" />
            {t("published.print")}
          </Link>
          <Link href={routes.qbPapers} className={filledButtonLg}>
            {t("published.view")}
          </Link>
        </div>
      </section>
    );
  }

  // ---------- প্রশ্নপত্র ----------
  const rich = await getQbRichLabels(digits);
  const letters = [tm("opt.0"), tm("opt.1"), tm("opt.2"), tm("opt.3")];
  const paperRaw = (key: string) => t.raw(`paper.${key}`) as string;
  const builderLabels: QbPaperBuilderLabels = {
    ...(Object.fromEntries(
      ["sectionTitle", "sectionTitleAnswer", "sectionsLabel", "dragHint", "repick", "handle", "replace", "replaceLabel", "removeLabel", "replaced", "showMore", "showLess", "emptySection", "preview", "prevPage", "nextPage", "pageOf", "setLabel", "nibirHint", "answerKey", "sets", "nibirReply", "nibirNone", "nibirReplyOther", "nibirEmpty", "nibirName", "keep", "revert", "boardTag"].map((key) => [key, paperRaw(key)])
    ) as Omit<QbPaperBuilderLabels, "toasts" | "difficulty">),
    toasts: {
      replaced: t("paper.toasts.replaced"),
      removed: t("paper.toasts.removed"),
      repicked: t("paper.toasts.repicked"),
      repickShort: t.raw("paper.toasts.repickShort") as string,
      none: t("paper.toasts.none"),
      saveError: t("paper.toasts.saveError"),
      kept: t("paper.toasts.kept"),
      reverted: t("paper.toasts.reverted"),
    },
    difficulty,
  };
  const previewRaw = (key: string) => t.raw(`preview.${key}`) as string;
  const previewLabels: QbPaperPreviewLabels = {
    ...(Object.fromEntries(["institution", "time", "fullMarks", "name", "roll", "set", "sectionHead", "answerAny", "answerKey", "pageFoot"].map((key) => [key, previewRaw(key)])) as Omit<
      QbPaperPreviewLabels,
      "letters" | "setLetters" | "figure" | "types"
    >),
    letters,
    setLetters: t.raw("preview.setLetters") as string[],
    figure: rich.figure.button,
    types,
  };
  const publishRaw = (key: string) => t.raw(`publish.${key}`) as string;
  const publishLabels: QbPaperPublishLabels = {
    ...(Object.fromEntries(
      ["open", "title", "close", "name", "batch", "batchOption", "date", "pickDate", "prevMonth", "nextMonth", "today", "start", "duration", "late", "lateOption", "result", "negative", "shuffle", "scriptUpload", "snapshot", "cancel", "draft", "publish", "saving", "drafted", "error"].map((key) => [key, publishRaw(key)])
    ) as Omit<QbPaperPublishLabels, "weekdays" | "results" | "duration_">),
    weekdays: t.raw("publish.weekdays") as string[],
    results: { instant: t("publish.results.instant"), afterEnd: t("publish.results.afterEnd"), manual: t("publish.results.manual") },
    duration_: duration,
  };
  const today = dayKey(currentTime());
  const exam: QbOnlineExam = paper.exam ?? {
    status: "draft",
    name: paper.title,
    batchId: QB_EXAM_BATCHES[0].id,
    date: today,
    start: s.examStartDefault,
    duration: minutes,
    late: s.examLateDefault,
    result: "afterEnd",
    negative: s.showNegativeMarking,
    shuffle: s.showShuffle,
    scriptUpload: s.showScriptUpload && paper.sections.some((section) => section.type === "cq"),
  };
  const examNote = paper.exam && (
    <p className="mt-2 inline-flex items-start gap-1.5 rounded-[10px] bg-muted px-3 py-1.5 text-sm">
      {paper.exam.status === "published" && <CircleCheckIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-success" />}
      {paper.exam.status === "published"
        ? t("paper.examPublished", { ...when(paper.exam), batch: batchOf(paper.exam.batchId).name })
        : t("paper.examDraft", when(paper.exam))}
    </p>
  );
  const chapterNames = Object.fromEntries(catalog.subjects.flatMap((item) => item.chapters.map((chapter) => [chapter.id, chapter.name])));
  const usedIds = new Set(paper.sections.flatMap((section) => section.ids));

  return (
    <QbPaperBuilder
      paper={paper satisfies QbPaper}
      pool={pool.filter((question) => question.subjectId === paper.rules.subjectId || usedIds.has(question.id))}
      mine={mine}
      labels={builderLabels}
      preview={previewLabels}
      nibir={rich.nibir}
      chapterNames={chapterNames}
      boardNames={Object.fromEntries(QB_BOARDS.map((board) => [board.id, board.name]))}
      subjectName={subject?.name ?? ""}
      duration={formatQbDuration(minutes, duration, digits)}
      digits={digits}
      settings={{
        rowsShownFirst: s.rowsShownFirst,
        showMeta: s.showQuestionMeta,
        showBoard: s.showBoardTag,
        showAnswerKey: s.showAnswerKey,
        showSets: s.showSets,
        showNibir: s.showNibir,
      }}
      header={{
        print: t("paper.print"),
        word: s.showWord ? t("paper.word") : null,
        pdf: s.showPdf ? t("paper.pdf") : null,
        wordToast: t("paper.wordToast"),
        pdfToast: t("paper.pdfToast"),
      }}
      autoPrint={autoPrint}
      cleanHref={routes.qbPapers}
      heading={h1}
      subline={paperRaw("subline")}
      examNote={examNote}
      lead={
        <Link href={`${routes.qbPapers}?step=rules`} className={outlineButton}>
          {t("paper.changeRules")}
        </Link>
      }
      actions={
        <QbPaperPublish
          labels={publishLabels}
          initial={exam}
          batches={QB_EXAM_BATCHES}
          today={today}
          locale={locale}
          digits={digits}
          settings={{
            durations: s.examDurations,
            lateOptions: s.examLateOptions,
            startFrom: s.examStartFrom,
            startTo: s.examStartTo,
            negativeMark: s.negativeMark,
            showNegative: s.showNegativeMarking,
            showShuffle: s.showShuffle,
            showScript: s.showScriptUpload,
          }}
          publishedHref={`${routes.qbPapers}?done=published`}
          triggerClassName={filledButton}
        />
      }
    />
  );
}
