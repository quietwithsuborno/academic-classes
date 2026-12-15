"use client";

import { useCallback, useId, useState, useTransition, type ReactNode } from "react";
import { LoaderCircleIcon } from "lucide-react";
import { filledButton, focusRing, outlineButton } from "@/components/common/buttons";
import type { Locale } from "@/i18n/config";
import { formatNumber } from "@/lib/format";
import { mockSendLectureComment } from "@/lib/mock-data/lecture-watch-actions";
import { cn } from "@/lib/utils";

export type CommentFormLabels = {
  input: string;
  placeholder: string;
  send: string;
  sending: string;
  sent: string;
  failed: string;
  cancel: string;
};

/** মন্তব্য বা উত্তর লেখার ঘর। না গেলে লেখা থেকে যায়, আবার "পাঠাও" চাপা যায়। */
export function CommentForm({
  lectureId,
  parentId,
  maxLength,
  locale,
  labels,
  onDone,
}: {
  lectureId: string;
  parentId: string | null;
  maxLength: number;
  locale: Locale;
  labels: CommentFormLabels;
  /** শুধু উত্তরে: পাঠানো বা বাতিলের পরে ঘর বন্ধ */
  onDone?: () => void;
}) {
  const [text, setText] = useState("");
  const [result, setResult] = useState<"sent" | "failed" | null>(null);
  const [isPending, startTransition] = useTransition();
  const countId = useId();
  const length = [...text].length;

  // ধীর internet-এ page চালু হওয়ার আগেই কেউ লিখে ফেললে React সেই লেখা জানে না, "পাঠাও" বন্ধ থেকে যেত।
  // তাই ঘরটা চালু হওয়ার সময় ভেতরে যা আছে সেটা পড়ে নেওয়া।
  const readEarlyText = useCallback(
    (field: HTMLTextAreaElement | null) => {
      if (field?.value) setText([...field.value].slice(0, maxLength).join(""));
    },
    [maxLength]
  );

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (text.trim() === "" || isPending) return;
    setResult(null);
    startTransition(async () => {
      // Internet না থাকলে action নিজেই error দেয়
      const status = await mockSendLectureComment(lectureId, parentId, text).then(
        (response) => response.status,
        () => "failed" as const
      );
      if (status !== "sent") {
        setResult("failed");
        return;
      }
      setText("");
      setResult("sent");
      onDone?.();
    });
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-2">
      <textarea
        ref={readEarlyText}
        aria-label={labels.input}
        aria-describedby={text ? countId : undefined}
        placeholder={labels.placeholder}
        rows={2}
        autoFocus={parentId !== null}
        value={text}
        readOnly={isPending}
        onChange={(event) => {
          setText([...event.target.value].slice(0, maxLength).join(""));
          setResult(null);
        }}
        // ১৬px: এর কমে iPhone লেখার সময় page নিজে zoom করে
        className="min-h-16 w-full resize-y rounded-lg border border-input bg-background px-3 py-2.5 text-base placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-primary lg:text-[15px]"
      />
      <div className="flex items-center justify-end gap-2">
        <div className="mr-auto min-w-0 text-[13px]">
          {result === "failed" ? (
            <p role="alert" className="text-destructive">
              {labels.failed}
            </p>
          ) : (
            text && (
              <p id={countId} className="text-muted-foreground tabular-nums">
                {formatNumber(length, locale)}/{formatNumber(maxLength, locale)}
              </p>
            )
          )}
          <p role="status" className="sr-only">
            {result === "sent" ? labels.sent : ""}
          </p>
        </div>
        {onDone && (
          <button type="button" onClick={onDone} disabled={isPending} className={outlineButton}>
            {labels.cancel}
          </button>
        )}
        <button type="submit" disabled={text.trim() === ""} aria-disabled={isPending} className={filledButton}>
          {isPending && <LoaderCircleIcon aria-hidden="true" className="size-4 animate-spin motion-reduce:animate-none" />}
          {isPending ? labels.sending : labels.send}
        </button>
      </div>
    </form>
  );
}

/** "উত্তর দাও": চাপলে মন্তব্যের নিচে লেখার ঘর; পাঠালে বা বাতিলে আবার button */
export function ReplyBox({ label, ...form }: { label: ReactNode } & Omit<React.ComponentProps<typeof CommentForm>, "onDone">) {
  const [open, setOpen] = useState(false);
  // ঘর বন্ধ হলে focus হারায় না, button-এ ফেরে
  const [returnFocus, setReturnFocus] = useState(false);
  if (open) {
    return (
      <div className="mt-1.5">
        <CommentForm
          {...form}
          onDone={() => {
            setReturnFocus(true);
            setOpen(false);
          }}
        />
      </div>
    );
  }
  return (
    <button
      type="button"
      autoFocus={returnFocus}
      onClick={() => setOpen(true)}
      className={cn(
        "-ml-2 min-h-11 cursor-pointer self-start rounded-lg px-2 text-[13px] font-bold transition-colors hover:text-primary lg:pointer-fine:min-h-9",
        focusRing
      )}
    >
      {label}
    </button>
  );
}
