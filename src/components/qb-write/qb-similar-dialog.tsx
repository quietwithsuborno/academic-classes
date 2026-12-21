"use client";

import { Dialog } from "radix-ui";
import { SendIcon, XIcon } from "lucide-react";
import { filledButton, focusRing, outlineButton } from "@/components/common/buttons";
import { NibirFace } from "@/components/question-bank/nibir-face";
import { QB_STATUS_STYLE, qbStatusChip } from "@/components/qb-questions/qb-status";
import type { QbSimilarQuestion } from "@/lib/mock-data/question-bank-write-actions";
import type { QbStatus, StaffRole } from "@/lib/types";
import { cn } from "@/lib/utils";
import { QbRichView } from "./qb-rich-view";

// Q-03 "এমন প্রশ্ন আগে থেকেই আছে" (Q3-6, wireframe Q03-Duplicate, spec §৫)।
// পাঠানোর সময় server প্রশ্নব্যাংকে প্রায় একই লেখা পেলে: পাশাপাশি "আপনি লিখছেন" আর "প্রশ্নব্যাংকে আছে"
// (অবস্থা, প্রশ্ন, উত্তর, কে কবে)। "আলাদা প্রশ্ন, তবুও পাঠান" = আবার পাঠানো, এবার মিল না দেখে;
// "এটা বাদ দিন" = পাঠানো না, লেখা মুছে পরের প্রশ্ন (ধরন আর "কোথায় থাকবে" থাকে)। বন্ধ (×/Esc) = লেখায় ফেরা।

export type QbSimilarLabels = {
  title: string;
  body: string;
  mine: string;
  bank: string;
  /** "উত্তর:" */
  answer: string;
  status: Record<QbStatus, string>;
  roles: Record<StaffRole, string>;
  sendAnyway: string;
  drop: string;
  close: string;
};

export type QbSimilarSide = { text: string; answerLetter: string | null; answer: string };

export function QbSimilarDialog({
  similar,
  mine,
  letters,
  fallback,
  labels,
  pending,
  onSendAnyway,
  onDrop,
  onClose,
}: {
  similar: QbSimilarQuestion | null;
  mine: QbSimilarSide;
  letters: string[];
  fallback: string;
  labels: QbSimilarLabels;
  pending: boolean;
  onSendAnyway: () => void;
  onDrop: () => void;
  onClose: () => void;
}) {
  const answerLine = (letter: string | null, html: string) =>
    letter || html ? (
      <p className="flex flex-wrap items-baseline gap-1 text-sm">
        <span className="font-semibold">{labels.answer}</span>
        {letter && <span className="font-semibold">{letter}.</span>}
        {html && <QbRichView html={html} fallback={fallback} inline />}
      </p>
    ) : null;

  return (
    <Dialog.Root open={similar !== null} onOpenChange={(open) => !open && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-[rgb(40_40_40/0.45)] data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0 motion-reduce:animate-none!" />
        <Dialog.Content className="fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-32px)] w-[calc(100%-32px)] max-w-[760px] -translate-x-1/2 -translate-y-1/2 flex-col gap-4 overflow-y-auto rounded-2xl border bg-card p-5 text-card-foreground shadow-lg data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0 motion-reduce:animate-none! md:p-6">
          {similar && (
            <>
              <div className="flex items-start gap-3">
                <NibirFace className="size-10 shrink-0" />
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <Dialog.Title className="text-lg font-bold">{labels.title}</Dialog.Title>
                  <Dialog.Description className="text-[15px] text-muted-foreground">{labels.body}</Dialog.Description>
                </div>
                <Dialog.Close
                  aria-label={labels.close}
                  className={cn("flex size-11 shrink-0 items-center justify-center rounded-lg hover:bg-muted", focusRing)}
                >
                  <XIcon aria-hidden="true" className="size-5" />
                </Dialog.Close>
              </div>

              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                <section aria-labelledby="qw-similar-mine" className="flex min-w-0 flex-col gap-2 rounded-[10px] border p-4">
                  <h3 id="qw-similar-mine" className="text-sm font-semibold text-muted-foreground">
                    {labels.mine}
                  </h3>
                  <QbRichView html={mine.text} fallback={fallback} className="text-[15px] leading-relaxed" />
                  {answerLine(mine.answerLetter, mine.answer)}
                </section>
                <section aria-labelledby="qw-similar-bank" className="flex min-w-0 flex-col gap-2 rounded-[10px] border border-primary/40 bg-secondary/30 p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 id="qw-similar-bank" className="flex-1 text-sm font-semibold text-muted-foreground">
                      {labels.bank}
                    </h3>
                    <span className={cn(qbStatusChip, QB_STATUS_STYLE[similar.status])}>{labels.status[similar.status]}</span>
                  </div>
                  <QbRichView html={similar.text} fallback={fallback} className="text-[15px] leading-relaxed" />
                  {answerLine(similar.answerIndex === null ? null : (letters[similar.answerIndex] ?? null), similar.answer)}
                  <p className="text-sm text-muted-foreground">
                    {similar.by}, {labels.roles[similar.role]} · {similar.date}
                  </p>
                </section>
              </div>

              <div className="flex flex-wrap justify-end gap-2">
                <button type="button" onClick={onDrop} disabled={pending} className={outlineButton}>
                  {labels.drop}
                </button>
                <button type="button" onClick={onSendAnyway} disabled={pending} className={filledButton}>
                  <SendIcon aria-hidden="true" className="size-[18px]" />
                  {labels.sendAnyway}
                </button>
              </div>
            </>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
