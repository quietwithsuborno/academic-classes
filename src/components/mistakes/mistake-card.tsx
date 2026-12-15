"use client";

import { useState, useTransition, type ReactNode } from "react";
import { CheckIcon, XIcon } from "lucide-react";
import { filledButton, focusRing, outlineButton } from "@/components/common/buttons";
import { fillText } from "@/lib/fill-text";
import { mockRetryMistake } from "@/lib/mock-data/study-actions";
import { cn } from "@/lib/utils";

export type MistakeItem = {
  id: string;
  subjectId: string;
  text: string;
  figure: string | null;
  options: string[];
  myAnswer: number;
  /** "অধ্যায় ১–২ MCQ পরীক্ষা, …"; admin বন্ধ রাখলে null */
  source: string | null;
  /** "প্রশ্নে ভুল জানাও" (server-এ তৈরি) */
  report: ReactNode;
};

export type MistakeCardLabels = {
  letters: string[];
  options: string;
  /** "আগের বার {letter} দিয়েছিলে" */
  before: string;
  wrong: string;
  correct: string;
  shown: string;
  gone: string;
  failed: string;
  explanation: string;
  reveal: string;
  retry: string;
  dismiss: string;
};

type State =
  | { kind: "asking"; tried: number[]; message: "wrong" | "failed" | null }
  /** correct = খাতা থেকে সরে গেছে; shown = "উত্তর দেখো", খাতায় থেকে গেছে */
  | { kind: "correct" | "shown"; answer: number; explanation: string | null }
  | { kind: "gone" };

/**
 * ভুলের খাতার একটা প্রশ্ন (D-19): option চাপলেই server মিলিয়ে দেখে। ভুল হলে সেটা দাগিয়ে আবার চেষ্টা; ঠিক হলে সবুজ,
 * ব্যাখ্যা আর "ঠিক আছে" চাপলে card চলে যায়। সঠিক উত্তর আগে থেকে browser-এ আসে না।
 */
export function MistakeCard({
  item,
  number,
  allowReveal,
  labels,
  onCorrect,
  onDismiss,
}: {
  item: MistakeItem;
  number: string;
  allowReveal: boolean;
  labels: MistakeCardLabels;
  onCorrect: () => void;
  onDismiss: () => void;
}) {
  const [state, setState] = useState<State>({ kind: "asking", tried: [], message: null });
  const [isPending, startTransition] = useTransition();
  const asking = state.kind === "asking";
  const tried = state.kind === "asking" ? state.tried : [];
  const answer = state.kind === "correct" || state.kind === "shown" ? state.answer : null;

  const send = (option: number | null) => {
    if (isPending || !asking) return;
    startTransition(async () => {
      const result = await mockRetryMistake(item.id, option).catch(() => null);
      if (result === null) setState({ kind: "asking", tried, message: "failed" });
      else if (result.status === "correct" || result.status === "shown") {
        setState({ kind: result.status, answer: result.answer, explanation: result.explanation });
        if (result.status === "correct") onCorrect();
      } else if (result.status === "gone") setState({ kind: "gone" });
      else setState({ kind: "asking", tried: option === null ? tried : [...tried, option], message: "wrong" });
    });
  };

  const message =
    state.kind === "asking"
      ? state.message && { text: labels[state.message], tone: "text-destructive" }
      : { text: labels[state.kind], tone: state.kind === "correct" ? "text-success" : "text-foreground" };

  return (
    <section
      aria-labelledby={`m-${item.id}`}
      aria-busy={isPending}
      className={cn("flex flex-col gap-3 rounded-[10px] border bg-card p-4 md:p-5", state.kind === "correct" && "border-success")}
    >
      {item.source && <p className="text-[13px] text-muted-foreground">{item.source}</p>}
      <div className="flex items-start gap-3">
        <span className="flex h-8 min-w-8 shrink-0 items-center justify-center rounded-full bg-muted px-1 text-[15px] font-bold">{number}</span>
        <h2 id={`m-${item.id}`} className="flex-1 pt-0.5 text-base font-medium md:text-[17px]">
          {item.text}
        </h2>
      </div>
      {item.figure && (
        <div className="flex h-[150px] items-center justify-center rounded-lg border-[1.5px] border-dashed bg-muted/40 px-4 text-center text-sm text-muted-foreground">
          {item.figure}
        </div>
      )}
      <div role="group" aria-label={labels.options} className="grid gap-2.5 md:grid-cols-2">
        {item.options.map((option, index) => {
          const isRight = index === answer;
          const isTried = tried.includes(index);
          return (
            <button
              key={index}
              type="button"
              // চাপার পরে focus যেন না হারায়, তাই `disabled` না
              aria-disabled={!asking || isTried || isPending}
              onClick={() => {
                if (!isTried) send(index);
              }}
              className={cn(
                "flex min-h-12 items-center gap-3 rounded-[10px] border-[1.5px] px-3.5 py-1.5 text-left text-base transition-colors motion-reduce:transition-none",
                focusRing,
                asking && !isTried && "cursor-pointer hover:border-primary",
                isRight && "border-success bg-success/8",
                isTried && "border-destructive bg-destructive/8"
              )}
            >
              <span
                aria-hidden="true"
                className={cn(
                  "flex size-7 shrink-0 items-center justify-center rounded-full border-[1.5px] border-muted-foreground/70 text-sm font-semibold",
                  isRight && "border-success bg-success text-success-foreground",
                  isTried && "border-destructive bg-destructive text-background"
                )}
              >
                {isRight ? <CheckIcon className="size-4" strokeWidth={3} /> : isTried ? <XIcon className="size-4" strokeWidth={3} /> : labels.letters[index]}
              </span>
              <span className="flex-1">{option}</span>
            </button>
          );
        })}
      </div>
      <div role="status" className="flex flex-col gap-2 empty:hidden">
        {message && <p className={cn("text-[15px] font-semibold", message.tone)}>{message.text}</p>}
        {(state.kind === "correct" || state.kind === "shown") && state.explanation && (
          <p className="rounded-lg bg-muted px-3.5 py-3 text-[15px]">
            <b>{labels.explanation}</b> {state.explanation}
          </p>
        )}
      </div>
      {!message && <p className="text-[13px] text-muted-foreground">{fillText(labels.before, { letter: labels.letters[item.myAnswer] ?? "" })}</p>}
      <div className="flex flex-wrap gap-2">
        {asking && allowReveal && (
          <button type="button" aria-disabled={isPending} onClick={() => send(null)} className={outlineButton}>
            {labels.reveal}
          </button>
        )}
        {state.kind === "shown" && (
          <button type="button" onClick={() => setState({ kind: "asking", tried: [], message: null })} className={filledButton}>
            {labels.retry}
          </button>
        )}
        {(state.kind === "correct" || state.kind === "gone") && (
          <button type="button" onClick={onDismiss} className={filledButton}>
            {labels.dismiss}
          </button>
        )}
        {item.report}
      </div>
    </section>
  );
}
