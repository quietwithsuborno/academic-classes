"use client";

import { useState, useTransition } from "react";
import { CheckIcon, FlagIcon, LoaderCircleIcon } from "lucide-react";
import { Dialog } from "radix-ui";
import { disabledButton, filledButton, outlineButton } from "@/components/common/buttons";
import { mockReportQuestion } from "@/lib/mock-data/study-actions";
import type { QuestionReportReason } from "@/lib/types";
import { cn } from "@/lib/utils";

export type ReportLabels = {
  button: string;
  reported: string;
  title: string;
  reasonLabel: string;
  reasons: Record<QuestionReportReason, string>;
  note: string;
  placeholder: string;
  cancel: string;
  send: string;
  sending: string;
  failed: string;
  sentTitle: string;
  sentText: string;
  ok: string;
};

const reasonOrder: QuestionReportReason[] = ["answer", "question", "explanation", "other"];

/**
 * প্রশ্নে ভুল থাকলে শিক্ষককে জানানো (FR-QB-19, D-237): button → কী ভুল (একটা বাছাই) + চাইলে লেখা → "ধন্যবাদ"। একবার
 * জানালে button ধূসর "জানিয়েছ"। পাঠানো না গেলে বাছাই আর লেখা থেকে যায়।
 */
export function ReportButton({
  questionId,
  questionName,
  reported,
  maxLength,
  labels,
}: {
  questionId: string;
  /** "প্রশ্ন ৩" — dialog-এ কোন প্রশ্ন */
  questionName: string;
  reported: boolean;
  maxLength: number;
  labels: ReportLabels;
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<QuestionReportReason | null>(null);
  const [note, setNote] = useState("");
  const [status, setStatus] = useState<"idle" | "failed" | "sent">("idle");
  const [isPending, startTransition] = useTransition();
  const done = reported || status === "sent";

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!reason || isPending) return;
    setStatus("idle");
    startTransition(async () => {
      const sent = await mockReportQuestion(questionId, reason, note.trim()).then(
        ({ ok }) => ok,
        () => false
      );
      setStatus(sent ? "sent" : "failed");
    });
  };

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      {done && !open ? (
        <span className={cn(disabledButton, "self-start")}>
          <CheckIcon aria-hidden="true" className="size-4" />
          {labels.reported}
        </span>
      ) : (
        <Dialog.Trigger aria-label={`${labels.button}: ${questionName}`} className={cn(outlineButton, "self-start")}>
          <FlagIcon aria-hidden="true" className="size-4" />
          {labels.button}
        </Dialog.Trigger>
      )}
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[70] bg-black/50" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed top-1/2 left-1/2 z-[70] flex max-h-[calc(100dvh-48px)] w-[calc(100%-32px)] max-w-[480px] -translate-1/2 flex-col gap-3.5 overflow-y-auto rounded-2xl border bg-background p-5 outline-none data-[state=open]:animate-in data-[state=open]:fade-in-0 motion-reduce:animate-none! md:p-[26px]"
        >
          {status === "sent" ? (
            <>
              <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-success/12 text-success">
                <CheckIcon aria-hidden="true" className="size-6" />
              </span>
              <Dialog.Title className="text-xl font-bold lg:text-[22px]">{labels.sentTitle}</Dialog.Title>
              <p className="text-[15px]">{labels.sentText}</p>
              <Dialog.Close autoFocus className={filledButton}>
                {labels.ok}
              </Dialog.Close>
            </>
          ) : (
            <form onSubmit={submit} className="flex flex-col gap-3.5">
              <div>
                <Dialog.Title className="text-xl font-bold lg:text-[22px]">{labels.title}</Dialog.Title>
                <p className="text-sm text-muted-foreground">{questionName}</p>
              </div>
              <fieldset className="flex flex-col gap-2">
                <legend className="sr-only">{labels.reasonLabel}</legend>
                {reasonOrder.map((key) => (
                  <label
                    key={key}
                    className={cn(
                      "flex min-h-11 cursor-pointer items-center gap-3 rounded-[10px] border-[1.5px] px-3.5 py-1.5 text-[15px] transition-colors hover:border-primary has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-primary motion-reduce:transition-none",
                      reason === key && "border-primary bg-accent font-semibold text-accent-foreground"
                    )}
                  >
                    <input
                      type="radio"
                      name="reason"
                      value={key}
                      checked={reason === key}
                      onChange={() => setReason(key)}
                      className="size-[18px] shrink-0 accent-primary outline-none"
                    />
                    {labels.reasons[key]}
                  </label>
                ))}
              </fieldset>
              <label className="flex flex-col gap-1">
                <span className="text-[13px] font-semibold">{labels.note}</span>
                <textarea
                  rows={2}
                  value={note}
                  placeholder={labels.placeholder}
                  onChange={(event) => setNote([...event.target.value].slice(0, maxLength).join(""))}
                  className="min-h-16 w-full resize-y rounded-lg border border-input bg-background px-3 py-2.5 text-base placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-primary lg:text-[15px]"
                />
              </label>
              {status === "failed" && (
                <p role="alert" className="text-sm text-destructive">
                  {labels.failed}
                </p>
              )}
              <div className="flex gap-2">
                <Dialog.Close className={cn(outlineButton, "flex-1")}>{labels.cancel}</Dialog.Close>
                <button type="submit" disabled={!reason} aria-disabled={isPending} className={cn(filledButton, "flex-1")}>
                  {isPending && <LoaderCircleIcon aria-hidden="true" className="size-4 animate-spin motion-reduce:animate-none" />}
                  {isPending ? labels.sending : labels.send}
                </button>
              </div>
            </form>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
