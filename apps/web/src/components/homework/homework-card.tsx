import type { ReactNode } from "react";
import Link from "next/link";
import { CheckIcon, ClockIcon, FileTextIcon, UploadIcon } from "lucide-react";
import { disabledButton, filledButton, outlineButton } from "@/components/common/buttons";
import { fillText } from "@/lib/fill-text";
import { formatNumber } from "@/lib/format";
import type { Locale } from "@/lib/types";
import { cn } from "@/lib/utils";
import type { HomeworkItem } from "./homework-data";

export type CardLabels = {
  days: string;
  hours: string;
  minutes: string;
  due: string;
  question: string;
  submit: string;
  reviewed: string;
  reviewing: string;
  missed: string;
  timeOver: string;
  script: string;
  seeFiles: string;
  comment: string;
};

const HOUR = 3_600_000;

function timeLeft(ms: number, labels: CardLabels, locale: Locale) {
  const fill = (template: string, count: number) => fillText(template, { count: formatNumber(count, locale) });
  if (ms >= 24 * HOUR) return fill(labels.days, Math.floor(ms / (24 * HOUR)));
  if (ms >= HOUR) return fill(labels.hours, Math.floor(ms / HOUR));
  return fill(labels.minutes, Math.max(1, Math.ceil(ms / 60_000)));
}

function Shell({
  item,
  top,
  note,
  side,
  footer,
  urgent,
  faded,
}: {
  item: HomeworkItem;
  top: ReactNode;
  note: ReactNode;
  side: ReactNode;
  footer?: ReactNode;
  urgent?: boolean;
  faded?: boolean;
}) {
  return (
    <article className={cn("rounded-[10px] border bg-card p-4", urgent && "border-2 border-primary")}>
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:gap-5">
        <div className={cn("flex min-w-0 flex-1 flex-col items-start gap-2", faded && "opacity-70")}>
          {top}
          <h2 className="text-[17px] leading-snug font-bold">{item.title}</h2>
          <p className="flex flex-wrap gap-1.5 text-sm font-semibold">
            <span className="rounded-md border border-transparent bg-muted px-2.5 py-1">{item.subjectName}</span>
            <span className="rounded-md border px-2.5 py-1">{item.courseName}</span>
          </p>
          <p className="text-sm text-muted-foreground">{note}</p>
        </div>
        {side}
      </div>
      {footer}
    </article>
  );
}

// বাকি হোমওয়ার্ক (HW-B03): ২৪ ঘণ্টার কম থাকলে মোটা border আর ভরাট সময়
export function PendingCard({
  item,
  now,
  labels,
  locale,
  onQuestion,
  onSubmit,
}: {
  item: HomeworkItem;
  now: number;
  labels: CardLabels;
  locale: Locale;
  onQuestion: () => void;
  onSubmit: () => void;
}) {
  const left = item.dueAt - now;
  const urgent = left < 24 * HOUR;
  return (
    <Shell
      item={item}
      urgent={urgent}
      top={
        <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          <span
            className={cn(
              "flex items-center gap-1.5 rounded-full px-2.5 py-0.5 font-semibold",
              urgent ? "bg-primary text-primary-foreground" : "bg-muted text-foreground"
            )}
          >
            <ClockIcon aria-hidden="true" className="size-3.5" />
            {timeLeft(left, labels, locale)}
          </span>
          {item.marksText}
        </p>
      }
      note={
        <>
          {labels.due} <b className="text-foreground">{item.dueText}</b>
        </>
      }
      side={
        <div className="flex flex-col gap-2 md:shrink-0 lg:flex-row lg:gap-2.5">
          <button type="button" onClick={onQuestion} aria-label={`${labels.question}: ${item.title}`} className={outlineButton}>
            <FileTextIcon aria-hidden="true" className="size-[18px]" />
            {labels.question}
          </button>
          <button type="button" onClick={onSubmit} aria-label={`${labels.submit}: ${item.title}`} className={filledButton}>
            <UploadIcon aria-hidden="true" className="size-[18px]" />
            {labels.submit}
          </button>
        </div>
      }
    />
  );
}

// জমা দেওয়া (HW-B05): দেখা হয়েছে / দেখা হচ্ছে / জমা দাওনি
export function SubmittedCard({
  item,
  labels,
  onFiles,
}: {
  item: HomeworkItem;
  labels: CardLabels;
  onFiles: () => void;
}) {
  const { submission } = item;
  const review = submission?.review;
  const status = review ? labels.reviewed : submission ? labels.reviewing : labels.missed;
  return (
    <Shell
      item={item}
      faded={!submission}
      top={
        <span
          className={cn(
            "flex items-center gap-1 rounded px-2 py-0.5 text-xs",
            review ? "bg-primary font-bold text-primary-foreground" : "bg-muted text-foreground"
          )}
        >
          {review && <CheckIcon aria-hidden="true" className="size-3.5" />}
          {status}
        </span>
      }
      note={submission ? submission.text : item.missedText}
      side={
        <div className="flex flex-col gap-2 md:w-[220px] md:shrink-0 lg:w-[260px]">
          {review && (
            <p>
              <span className="sr-only">{review.scoreLabel}</span>
              <span aria-hidden="true" className="text-[28px] leading-tight font-bold">
                {review.score}
                <span className="text-base text-muted-foreground">/{review.total}</span>
              </span>
            </p>
          )}
          {review?.scriptHref && (
            <Link href={review.scriptHref} aria-label={`${labels.script}: ${item.title}`} className={filledButton}>
              {labels.script}
            </Link>
          )}
          {submission && !review && (
            <button type="button" onClick={onFiles} aria-label={`${labels.seeFiles}: ${item.title}`} className={outlineButton}>
              {labels.seeFiles}
            </button>
          )}
          {!submission && <span className={disabledButton}>{labels.timeOver}</span>}
        </div>
      }
      footer={
        review?.comment && (
          <p className="mt-3 rounded-lg bg-muted px-3 py-2.5 text-sm">
            <b>{labels.comment}</b> “{review.comment}”
          </p>
        )
      }
    />
  );
}
