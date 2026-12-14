"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { flushSync } from "react-dom";
import { BookmarkIcon, CameraIcon, InfinityIcon, ListIcon, XIcon } from "lucide-react";
import { AttemptTopBar, type AttemptTopBarLabels } from "@/components/exam-take/attempt-top-bar";
import { CAMERA_INPUT_ID, type CqItem, type CqLabels, CqQuestions, ScriptPanel } from "@/components/exam-take/cq-script";
import { filledButtonLg, outlineButtonLg } from "@/components/common/buttons";
import { focusRing } from "@/components/purchase/purchase-parts";
import { SubmitConfirmDialog, type SubmitDialogLabels, SubmittingDialog } from "@/components/exam-take/submit-dialogs";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import type { Locale } from "@/i18n/config";
import { useOnline, useServerNow } from "@/lib/exam-clock";
import { fillText as fill } from "@/lib/fill-text";
import { mockSubmitExam } from "@/lib/mock-data/exam-attempt-actions";
import { mockSubmitPractice } from "@/lib/mock-data/practice-actions";
import { cn } from "@/lib/utils";
import { type AttemptAnswers, getAnswers, getServerAnswers, subscribeAnswers, updateAnswers } from "./answer-store";

// D-08 MCQ (XM-B03, B04, B08): সব প্রশ্ন এক page-এ। Option চাপলে বাছাই, আবার চাপলে মোছে (নেগেটিভ মার্কের জন্য)।
// "পরে দেখব" চিহ্ন। প্রশ্নের তালিকা desktop-এ ডানে, mobile-এ নিচের "প্রশ্ন x/y" চাপলে নিচ থেকে ওঠে।
// উত্তর সাথে সাথে device-এ (`answer-store`)। লেখা সব server-এ বানানো; সংখ্যা `numbers[i]` = i (চালু ভাষার অঙ্কে)।
// জমা (XM-B10, B11): "জমা দাও" → নিশ্চিত করার box → server-এ জমা; সময় ০ হলে নিজে জমা। Internet না থাকলে সংযোগ এলে জমা।
// প্র্যাকটিস (XM-B14, B15): একই screen, timer আর বের হওয়ার box নেই, উপরে "সময়ের বাধা নেই" লাইন।

export type McqItem = {
  id: string;
  /** ১, ২, … (চালু ভাষার অঙ্কে) */
  number: string;
  text: string;
  options: string[];
  /** "[১] নম্বর"; admin বন্ধ রাখলে null */
  marks: string | null;
  figure: string | null;
};

export type McqAttemptLabels = {
  submit: string;
  flag: string;
  flagged: string;
  listTitle: string;
  /** "{answered}/{total} দিয়েছ" */
  answeredOf: string;
  /** "প্রশ্ন {answered}/{total}" */
  openList: string;
  legendAnswered: string;
  legendLeft: string;
  legendFlagged: string;
  sheetHint: string;
  /** "প্রশ্ন {number}" */
  question: string;
  close: string;
  optionLetters: string[];
  /** "বাকি: প্রশ্ন {list}।" */
  leftList: string;
  /** "এখনো {minutes} মিনিট আছে।" */
  minutesLeft: string;
  /** "{count}টি উত্তর জমা হবে।" */
  willSubmit: string;
  dialogs: SubmitDialogLabels;
  /** MCQ + CQ-র tab (XM-B05) */
  tabsLabel: string;
  tabMcq: string;
  tabCq: string;
  /** "{count} পাতা" */
  tabCqPages: string;
  /** জমার box: "খাতা: {count} পাতা" */
  scriptLine: string;
  noScript: string;
  /** "{count}টি পাতা এখনো ওঠেনি…" */
  pagesFailed: string;
};

/** CQ থাকলে: প্রশ্ন, খাতার লেখা, ফাইলের সীমা */
export type CqPart = { questions: CqItem[]; labels: CqLabels; maxNumber: { pages: string; mb: string } };

/** কোথায় জমা: লাইভ পরীক্ষা, নাকি প্র্যাকটিস (নিজে বাছা হলে প্রথম জমায় বাছাইও যায়) */
export type AttemptTarget = { kind: "exam"; examId: string } | { kind: "practice"; key: string; query: string | null; attempt: number };

type Props = {
  target: AttemptTarget;
  /** প্রশ্নের উপরে ছোট লাইন (প্র্যাকটিস: "সময়ের বাধা নেই…") */
  notice?: string | null;
  /** শুধু CQ হলে MCQ খালি, tab নেই */
  cq: CqPart | null;
  storageKey: string;
  exitHref: string;
  questions: McqItem[];
  numbers: string[];
  showSaveStatus: boolean;
  labels: McqAttemptLabels;
  /** `endsAtMs` null = timer নেই (প্র্যাকটিস) */
  topBar: { endsAtMs: number | null; serverNowMs: number; locale: Locale; hasCq: boolean; cqWarningSeconds: number; labels: AttemptTopBarLabels };
  /** ১ মিনিটের বেশি বাকি থাকলে মিনিটের সংখ্যা (চালু ভাষার অঙ্কে, client-এ Intl) */
  numberLocale: string;
};

function scrollToQuestion(id: string) {
  const target = document.getElementById(`q-${id}`);
  if (!target) return;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  // আগে focus (scroll ছাড়া), তারপর scroll — উল্টো হলে focus smooth scroll থামিয়ে দেয়
  target.focus({ preventScroll: true });
  target.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
}

export function McqAttempt({ target, notice = null, cq, storageKey, exitHref, questions, numbers, showSaveStatus, labels, topBar, numberLocale }: Props) {
  const state = useSyncExternalStore(subscribeAnswers, () => getAnswers(storageKey), getServerAnswers);
  const [listOpen, setListOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [requested, setRequested] = useState(false);
  const hasMcq = questions.length > 0;
  const [tab, setTab] = useState<"mcq" | "cq">(hasMcq ? "mcq" : "cq");
  const showMcq = hasMcq && tab === "mcq";
  const now = useServerNow(topBar.serverNowMs);
  const online = useOnline();
  const secondsLeft = topBar.endsAtMs === null ? null : Math.max(0, Math.round((topBar.endsAtMs - now) / 1000));
  const timeUp = secondsLeft === 0;
  /** জমা চলছে: আর উত্তর বদলানো যায় না */
  const sending = requested || timeUp;
  const auto = timeUp && !requested;
  const answersJson = JSON.stringify(questions.map((question) => state.answers[question.id] ?? -1));
  const uploadedPages = state.pages.filter((page) => page.status === "uploaded").length;
  const failedPages = state.pages.length - uploadedPages;
  const num = (value: number) => numbers[value] ?? String(value);

  // Server-এ জমা; internet না থাকলে অপেক্ষা, না হলে ৫ সেকেন্ড পরপর আবার (জমা একবারই নেয়, তারপর server জমার পরের page দেখায়)
  useEffect(() => {
    if (!sending || !online) return;
    const answers = JSON.parse(answersJson) as number[];
    const send = () =>
      void (
        target.kind === "exam"
          ? mockSubmitExam(target.examId, answers, auto, uploadedPages)
          : mockSubmitPractice(target.key, target.query, target.attempt, answers)
      ).catch(() => undefined);
    const first = window.setTimeout(send, auto ? 800 : 0);
    const retry = window.setInterval(send, 5000);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(retry);
    };
  }, [sending, online, target, answersJson, auto, uploadedPages]);

  const answeredCount = questions.filter((question) => state.answers[question.id] !== undefined).length;
  const leftQuestions = questions.filter((question) => state.answers[question.id] === undefined);
  const flaggedCount = questions.filter((question) => state.flagged.includes(question.id)).length;
  const openConfirm = () => setConfirmOpen(true);
  const counts = { answered: numbers[answeredCount] ?? String(answeredCount), total: numbers[questions.length] ?? String(questions.length) };

  const choose = (questionId: string, option: number) =>
    !sending &&
    updateAnswers(storageKey, (current): AttemptAnswers => {
      const answers = { ...current.answers };
      if (answers[questionId] === option) delete answers[questionId];
      else answers[questionId] = option;
      return { ...current, answers };
    });

  const toggleFlag = (questionId: string) =>
    !sending &&
    updateAnswers(storageKey, (current) => ({
      ...current,
      flagged: current.flagged.includes(questionId)
        ? current.flagged.filter((id) => id !== questionId)
        : [...current.flagged, questionId],
    }));

  const navigator = (idPrefix: string, onPick: (id: string) => void) => (
    <>
      <ul className="grid grid-cols-5 gap-2">
        {questions.map((question) => {
          const answered = state.answers[question.id] !== undefined;
          const flagged = state.flagged.includes(question.id);
          return (
            <li key={question.id}>
              <button
                type="button"
                onClick={() => onPick(question.id)}
                aria-label={fill(labels.question, { number: question.number })}
                aria-describedby={[answered ? `${idPrefix}-answered` : `${idPrefix}-left`, flagged && `${idPrefix}-flagged`].filter(Boolean).join(" ")}
                className={cn(
                  "relative flex h-11 w-full items-center justify-center rounded-lg border-[1.5px] text-[15px] font-semibold transition-colors motion-reduce:transition-none",
                  answered ? "border-primary bg-primary text-primary-foreground" : "border-border hover:border-primary hover:text-primary",
                  focusRing
                )}
              >
                {question.number}
                {flagged && (
                  <span aria-hidden="true" className="absolute -top-1 -right-1 size-[13px] rounded-full border-[3px] border-foreground bg-background" />
                )}
              </button>
            </li>
          );
        })}
      </ul>
      <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-[13px] text-muted-foreground">
        <li id={`${idPrefix}-answered`} className="flex items-center gap-1.5">
          <span aria-hidden="true" className="size-3.5 rounded bg-primary" />
          {labels.legendAnswered}
        </li>
        <li id={`${idPrefix}-left`} className="flex items-center gap-1.5">
          <span aria-hidden="true" className="size-3.5 rounded border-[1.5px] border-border" />
          {labels.legendLeft}
        </li>
        <li id={`${idPrefix}-flagged`} className="flex items-center gap-1.5">
          <span aria-hidden="true" className="size-3 rounded-full border-[3px] border-foreground" />
          {labels.legendFlagged}
        </li>
      </ul>
    </>
  );

  return (
    <div className="flex min-h-dvh flex-col">
      <AttemptTopBar
        secondsLeft={secondsLeft}
        online={online}
        locale={topBar.locale}
        hasCq={topBar.hasCq}
        cqWarningSeconds={topBar.cqWarningSeconds}
        labels={topBar.labels}
        exitHref={exitHref}
        showSaveStatus={showSaveStatus}
        submitButton={
          <button type="button" onClick={openConfirm} disabled={sending} className={cn(filledButtonLg, "hidden md:flex")}>
            {labels.submit}
          </button>
        }
      />

      <main className="mx-auto w-full max-w-[1180px] flex-1 px-4 py-3.5 md:p-6">
        {notice && (
          <p className="mb-3.5 flex items-center gap-2 rounded-[10px] bg-muted px-3.5 py-2.5 text-sm text-muted-foreground md:mb-4">
            <InfinityIcon aria-hidden="true" className="size-[18px] shrink-0" />
            {notice}
          </p>
        )}
        {hasMcq && cq && (
          <div role="tablist" aria-label={labels.tabsLabel} className="-mx-4 mb-3.5 flex border-b px-4 md:mx-0 md:mb-4 md:px-0">
            {(
              [
                ["mcq", labels.tabMcq, `${counts.answered}/${counts.total}`],
                ["cq", labels.tabCq, fill(labels.tabCqPages, { count: num(state.pages.length) })],
              ] as const
            ).map(([key, label, badge]) => (
              <button
                key={key}
                type="button"
                role="tab"
                id={`tab-${key}`}
                aria-selected={tab === key}
                aria-controls={`panel-${key}`}
                onClick={() => setTab(key)}
                className={cn(
                  "-mb-px flex min-h-12 flex-1 items-center justify-center gap-2 border-b-[3px] px-3 text-base transition-colors motion-reduce:transition-none md:flex-none md:px-[18px]",
                  tab === key ? "border-primary font-bold text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
                  focusRing
                )}
              >
                {label}
                <span className="rounded-full bg-muted px-2 py-0.5 text-[13px] font-bold text-foreground">{badge}</span>
              </button>
            ))}
          </div>
        )}

        {!showMcq && cq && (
          <div
            id="panel-cq"
            role={hasMcq ? "tabpanel" : undefined}
            aria-labelledby={hasMcq ? "tab-cq" : undefined}
            className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_440px] lg:gap-6 xl:grid-cols-[minmax(0,1fr)_520px]"
          >
            <CqQuestions questions={cq.questions} />
            <div className="lg:sticky lg:top-[88px]">
              <ScriptPanel
                storageKey={storageKey}
                pages={state.pages}
                online={online}
                disabled={sending}
                numbers={numbers}
                maxNumber={cq.maxNumber}
                labels={cq.labels}
              />
            </div>
          </div>
        )}

        {showMcq && (
        <div
          id="panel-mcq"
          role={cq ? "tabpanel" : undefined}
          aria-labelledby={cq ? "tab-mcq" : undefined}
          className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_300px]"
        >
          <ol className="flex flex-col gap-3 md:gap-4">
            {questions.map((question) => {
              const chosen = state.answers[question.id];
              const flagged = state.flagged.includes(question.id);
              return (
                <li key={question.id}>
                  <section
                    id={`q-${question.id}`}
                    tabIndex={-1}
                    aria-labelledby={`q-${question.id}-text`}
                    className="flex scroll-mt-[76px] flex-col gap-3 rounded-[10px] border bg-card p-4 outline-none md:scroll-mt-[88px] md:p-5"
                  >
                    <div className="flex items-start gap-3">
                      <span className="flex h-8 min-w-8 shrink-0 items-center justify-center rounded-full bg-muted px-1 text-[15px] font-bold">
                        {question.number}
                      </span>
                      <p id={`q-${question.id}-text`} className="flex-1 pt-0.5 text-base font-medium md:text-[17px]">
                        {question.text}
                      </p>
                      {question.marks && <span className="shrink-0 pt-1 text-[13px] whitespace-nowrap text-muted-foreground">{question.marks}</span>}
                    </div>
                    {question.figure && (
                      <div className="flex h-[150px] items-center justify-center rounded-lg border-[1.5px] border-dashed bg-muted/40 px-4 text-center text-sm text-muted-foreground">
                        {question.figure}
                      </div>
                    )}
                    <div role="group" aria-labelledby={`q-${question.id}-text`} className="grid gap-2.5 md:grid-cols-2">
                      {question.options.map((option, index) => {
                        const selected = chosen === index;
                        return (
                          <button
                            key={index}
                            type="button"
                            aria-pressed={selected}
                            onClick={() => choose(question.id, index)}
                            className={cn(
                              "flex min-h-12 items-center gap-3 rounded-[10px] border-[1.5px] px-3.5 py-1.5 text-left text-base transition-colors motion-reduce:transition-none",
                              selected ? "border-2 border-primary bg-accent font-semibold" : "hover:border-primary/60",
                              focusRing
                            )}
                          >
                            <span
                              aria-hidden="true"
                              className={cn(
                                "flex size-7 shrink-0 items-center justify-center rounded-full border-[1.5px] text-sm font-semibold transition-colors motion-reduce:transition-none",
                                selected ? "border-primary bg-primary text-primary-foreground" : "border-muted-foreground/70"
                              )}
                            >
                              {labels.optionLetters[index]}
                            </span>
                            {option}
                          </button>
                        );
                      })}
                    </div>
                    <button
                      type="button"
                      aria-pressed={flagged}
                      onClick={() => toggleFlag(question.id)}
                      className={cn(
                        "-ml-1 flex min-h-11 items-center gap-1.5 self-start rounded-md px-1 text-sm transition-colors motion-reduce:transition-none",
                        flagged ? "font-semibold text-foreground" : "text-muted-foreground hover:text-foreground",
                        focusRing
                      )}
                    >
                      <BookmarkIcon aria-hidden="true" className={cn("size-[18px]", flagged && "fill-current")} />
                      {flagged ? labels.flagged : labels.flag}
                    </button>
                  </section>
                </li>
              );
            })}
          </ol>

          <aside
            aria-labelledby="question-list-title"
            className="sticky top-[88px] hidden flex-col gap-3 rounded-[10px] border bg-card p-5 lg:flex"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 id="question-list-title" className="text-[19px] font-bold">
                {labels.listTitle}
              </h2>
              <b>{fill(labels.answeredOf, counts)}</b>
            </div>
            {navigator("aside-legend", scrollToQuestion)}
          </aside>
        </div>
        )}
      </main>

      {/* Mobile/tablet: নিচে আটকে থাকা বার */}
      <div className="sticky bottom-0 z-20 flex gap-2.5 border-t bg-background px-4 pt-2.5 pb-3.5 lg:hidden">
        {showMcq ? (
          <button type="button" onClick={() => setListOpen(true)} className={cn(outlineButtonLg, "flex-1")}>
            <ListIcon aria-hidden="true" className="size-5" />
            {fill(labels.openList, counts)}
          </button>
        ) : (
          cq && (
            <label
              htmlFor={CAMERA_INPUT_ID}
              className={cn(outlineButtonLg, "flex-1 cursor-pointer", sending && "pointer-events-none opacity-50")}
            >
              <CameraIcon aria-hidden="true" className="size-5" />
              {cq.labels.camera}
            </label>
          )
        )}
        <button type="button" onClick={openConfirm} disabled={sending} className={cn(filledButtonLg, "flex-1")}>
          {labels.submit}
        </button>
      </div>

      <Sheet open={listOpen} onOpenChange={setListOpen}>
        <SheetContent
          side="bottom"
          showCloseButton={false}
          onCloseAutoFocus={(event) => event.preventDefault()}
          className="z-[70] gap-3 rounded-t-2xl px-4 pt-4 pb-5"
        >
          <div className="flex items-center justify-between gap-2">
            <SheetTitle className="text-[17px] font-bold">
              {labels.listTitle} · {fill(labels.answeredOf, counts)}
            </SheetTitle>
            <button
              type="button"
              onClick={() => setListOpen(false)}
              aria-label={labels.close}
              className={cn("-mr-2 flex size-11 items-center justify-center rounded-lg", focusRing)}
            >
              <XIcon aria-hidden="true" className="size-5" />
            </button>
          </div>
          {navigator("sheet-legend", (id) => {
            flushSync(() => setListOpen(false));
            scrollToQuestion(id);
          })}
          <SheetDescription className="text-[13px] text-muted-foreground">{labels.sheetHint}</SheetDescription>
        </SheetContent>
      </Sheet>

      <SubmitConfirmDialog
        open={confirmOpen && !sending}
        onOpenChange={setConfirmOpen}
        onConfirm={() => {
          setConfirmOpen(false);
          setRequested(true);
        }}
        online={online}
        stats={
          hasMcq
            ? { answered: counts.answered, left: num(leftQuestions.length), flagged: num(flaggedCount) }
            : null
        }
        script={
          cq
            ? [
                uploadedPages > 0
                  ? { text: fill(labels.scriptLine, { count: num(uploadedPages) }), warn: false }
                  : { text: labels.noScript, warn: true },
                ...(failedPages > 0 ? [{ text: fill(labels.pagesFailed, { count: num(failedPages) }), warn: true }] : []),
              ]
            : []
        }
        details={[
          leftQuestions.length > 0 && fill(labels.leftList, {
              // অনেক বাকি থাকলে প্রথম ১০টা, তারপর "…"
              list: leftQuestions.slice(0, 10).map((question) => question.number).join(", ") + (leftQuestions.length > 10 ? " …" : ""),
            }),
          secondsLeft !== null &&
            secondsLeft >= 60 &&
            fill(labels.minutesLeft, { minutes: new Intl.NumberFormat(numberLocale).format(Math.floor(secondsLeft / 60)) }),
        ].filter((line): line is string => Boolean(line))}
        labels={labels.dialogs}
      />
      <SubmittingDialog
        open={sending}
        timeUp={timeUp}
        online={online}
        countText={[hasMcq && fill(labels.willSubmit, { count: counts.answered }), cq && fill(labels.scriptLine, { count: num(uploadedPages) })]
          .filter(Boolean)
          .join(" ")}
        labels={labels.dialogs}
      />
    </div>
  );
}
