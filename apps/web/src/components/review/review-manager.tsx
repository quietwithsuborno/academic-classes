"use client";

import { useId, useState, useTransition, type ReactNode } from "react";
import Link from "next/link";
import { Dialog } from "radix-ui";
import { CircleAlertIcon, CircleCheckIcon, LoaderCircleIcon, StarIcon, XIcon } from "lucide-react";
import { mockDeleteReview, mockSaveReview } from "@/lib/mock-data/reviews-actions";
import { cn } from "@/lib/utils";
import { filledButton, focusRing, outlineButton } from "@/components/common/buttons";

export type ReviewLabels = {
  askTitle: string;
  askText: string;
  give: string;
  /** "৪ তারা দাও", ১–৫ */
  starButtons: string[];
  /** "খুব খারাপ" … "খুব ভালো", ১–৫ */
  starWords: string[];
  mineTitle: string;
  edit: string;
  delete: string;
  formTitle: string;
  editTitle: string;
  starsQuestion: string;
  starsRequired: string;
  textLabel: string;
  optional: string;
  textPlaceholder: string;
  anonymous: string;
  anonymousHint: string;
  send: string;
  save: string;
  retry: string;
  failTitle: string;
  failText: string;
  deleteFail: string;
  doneTitle: string;
  doneText: string;
  viewReview: string;
  backToClass: string;
  deleteTitle: string;
  deleteText: string;
  keep: string;
  close: string;
};

export type MyReviewView = { rating: number; text: string; anonymous: boolean };

type Props = {
  courseSlug: string;
  mine: MyReviewView | null;
  /** নিজের রিভিউয়ের card (D-09) — server-এ বানানো; `actions` variant-এ নেই */
  mineCard?: ReactNode;
  /** null = দেওয়া যায়; লেখা = এখনো না ("আর ২টা বাকি") */
  tooEarlyText: string | null;
  /** "card" = D-09-এর "কোর্সটা কেমন লাগছে?"; "actions" = P-03-এ নিজের রিভিউয়ের নিচে শুধু বদলাও/মুছে ফেলো */
  variant: "card" | "actions";
  viewHref: string;
  maxLength: number;
  /** বাংলায় "০/৫০০"-এর অঙ্ক */
  numberLocale: string;
  labels: ReviewLabels;
};


type Mode = "form" | "done" | "delete" | null;

/**
 * D-17 রিভিউ (RV-B01–B08): card বা শুধু বদলাও/মুছে ফেলো, আর popup (mobile-এ নিচ থেকে sheet) — তারা বাধ্যতামূলক,
 * লেখা ঐচ্ছিক (৫০০), নাম লুকানো; পাঠালে "ধন্যবাদ!", না গেলে লেখা থাকে + "আবার পাঠাও"; মোছার আগে একবার জিজ্ঞেস।
 * Server action cookie বদলালে page নিজে আবার আসে, তাই card-এ নতুন রিভিউ সাথে সাথে।
 */
export function ReviewManager({ courseSlug, mine, mineCard, tooEarlyText, variant, viewHref, maxLength, numberLocale, labels }: Props) {
  const [mode, setMode] = useState<Mode>(null);
  const [rating, setRating] = useState(0);
  const [text, setText] = useState("");
  const [anonymous, setAnonymous] = useState(false);
  const [missingStars, setMissingStars] = useState(false);
  const [failed, setFailed] = useState(false);
  const [deleteFailed, setDeleteFailed] = useState(false);
  const [editing, setEditing] = useState(false);
  const [isPending, startTransition] = useTransition();
  const textId = useId();
  const hintId = useId();
  const number = (value: number) => new Intl.NumberFormat(numberLocale).format(value);

  const openForm = (preset: number | null) => {
    setEditing(mine !== null);
    setRating(preset ?? mine?.rating ?? 0);
    setText(mine?.text ?? "");
    setAnonymous(mine?.anonymous ?? false);
    setMissingStars(false);
    setFailed(false);
    setMode("form");
  };

  const submit = () => {
    if (rating === 0) {
      setMissingStars(true);
      return;
    }
    startTransition(async () => {
      const result = await mockSaveReview(courseSlug, { rating, text, anonymous });
      if (result.status === "saved") {
        setFailed(false);
        setMode(editing ? null : "done");
      } else {
        setFailed(true);
      }
    });
  };

  const remove = () => {
    startTransition(async () => {
      const result = await mockDeleteReview(courseSlug);
      if (result.status === "deleted") {
        setDeleteFailed(false);
        setMode(null);
      } else {
        setDeleteFailed(true);
      }
    });
  };

  const disabled = tooEarlyText !== null;
  const length = [...text].length;

  const mineActions = (
    <div className="flex flex-wrap gap-2">
      <button type="button" onClick={() => openForm(null)} className={outlineButton}>
        {labels.edit}
      </button>
      <button
        type="button"
        onClick={() => {
          setDeleteFailed(false);
          setMode("delete");
        }}
        className={cn(outlineButton, "hover:border-destructive hover:text-destructive")}
      >
        {labels.delete}
      </button>
    </div>
  );

  return (
    <>
      {variant === "actions" ? (
        mineActions
      ) : mine ? (
        <section aria-labelledby={`${textId}-mine`} className="flex flex-col gap-3 rounded-[10px] border bg-card p-4">
          <h2 id={`${textId}-mine`} className="sr-only">
            {labels.mineTitle}
          </h2>
          {mineCard}
          {mineActions}
        </section>
      ) : (
        <section aria-labelledby={`${textId}-ask`} className="flex flex-col gap-2.5 rounded-[10px] border bg-card p-4">
          <h2 id={`${textId}-ask`} className="text-base font-bold">
            {labels.askTitle}
          </h2>
          <p className="text-sm text-muted-foreground">{tooEarlyText ?? labels.askText}</p>
          <div className="flex gap-0.5">
            {labels.starButtons.map((label, index) => (
              <button
                key={label}
                type="button"
                aria-label={label}
                disabled={disabled}
                onClick={() => openForm(index + 1)}
                className={cn(
                  "group flex size-11 items-center justify-center rounded-lg transition-colors hover:bg-accent disabled:cursor-not-allowed disabled:opacity-50",
                  focusRing
                )}
              >
                <StarIcon
                  aria-hidden="true"
                  className="size-7 text-amber-400 transition-colors group-enabled:group-hover:fill-amber-400 motion-reduce:transition-none"
                />
              </button>
            ))}
          </div>
          <button type="button" disabled={disabled} onClick={() => openForm(null)} className={cn(filledButton, "w-full")}>
            {labels.give}
          </button>
        </section>
      )}

      <Dialog.Root open={mode !== null} onOpenChange={(open) => !open && !isPending && setMode(null)}>
        <Dialog.Portal>
          {/* portal-এর নিচের tab bar z-[60]; popup তার উপরে */}
          <Dialog.Overlay className="fixed inset-0 z-[70] bg-[rgb(40_40_40/0.45)] backdrop-blur-[4px] data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0 motion-reduce:animate-none!" />
          <Dialog.Content
            aria-describedby={undefined}
            className="fixed inset-x-0 bottom-0 z-[70] flex max-h-[90dvh] flex-col rounded-t-2xl bg-background shadow-lg data-[state=closed]:animate-out data-[state=closed]:slide-out-to-bottom data-[state=open]:animate-in data-[state=open]:slide-in-from-bottom motion-reduce:animate-none! md:inset-x-auto md:top-1/2 md:bottom-auto md:left-1/2 md:w-[480px] md:-translate-x-1/2 md:-translate-y-1/2 md:rounded-2xl md:data-[state=closed]:slide-out-to-bottom-0 md:data-[state=closed]:zoom-out-95 md:data-[state=open]:slide-in-from-bottom-0 md:data-[state=open]:zoom-in-95"
          >
            {mode === "form" && (
              <form
                noValidate
                onSubmit={(event) => {
                  event.preventDefault();
                  submit();
                }}
                className="flex min-h-0 flex-col"
              >
                <div className="flex items-start justify-between gap-3 border-b px-5 py-3">
                  <Dialog.Title className="text-lg font-bold">{editing ? labels.editTitle : labels.formTitle}</Dialog.Title>
                  <Dialog.Close aria-label={labels.close} className={cn("-mr-2 flex size-11 items-center justify-center rounded-lg hover:bg-accent", focusRing)}>
                    <XIcon aria-hidden="true" className="size-5" />
                  </Dialog.Close>
                </div>
                <div className="flex flex-col gap-4 overflow-y-auto px-5 py-4">
                  {failed && (
                    <div role="alert" className="flex items-start gap-2 rounded-lg border border-destructive/50 bg-destructive/10 p-3 text-sm">
                      <CircleAlertIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-destructive" />
                      <span>
                        <b>{labels.failTitle}</b> {labels.failText}
                      </span>
                    </div>
                  )}

                  <fieldset className="flex flex-col gap-1.5">
                    <legend className="mb-1.5 text-[15px] font-semibold">{labels.starsQuestion}</legend>
                    <div
                      role="radiogroup"
                      aria-label={labels.starsQuestion}
                      aria-invalid={missingStars || undefined}
                      aria-describedby={missingStars ? `${textId}-stars` : undefined}
                      className="flex items-center gap-0.5"
                    >
                      {labels.starButtons.map((label, index) => {
                        const value = index + 1;
                        return (
                          <button
                            key={label}
                            type="button"
                            role="radio"
                            aria-checked={rating === value}
                            aria-label={`${label} (${labels.starWords[index]})`}
                            onClick={() => {
                              setRating(value);
                              setMissingStars(false);
                            }}
                            className={cn("flex size-11 items-center justify-center rounded-lg hover:bg-accent", focusRing)}
                          >
                            <StarIcon
                              aria-hidden="true"
                              className={cn("size-8 text-amber-400", value <= rating ? "fill-amber-400" : "fill-transparent")}
                            />
                          </button>
                        );
                      })}
                      {rating > 0 && <span className="ml-2 text-[15px] font-semibold">{labels.starWords[rating - 1]}</span>}
                    </div>
                    {missingStars && (
                      <p id={`${textId}-stars`} className="text-sm font-semibold text-destructive">
                        {labels.starsRequired}
                      </p>
                    )}
                  </fieldset>

                  <div className="flex flex-col gap-1.5">
                    <label htmlFor={textId} className="text-[15px] font-semibold">
                      {labels.textLabel} <span className="font-normal text-muted-foreground">{labels.optional}</span>
                    </label>
                    <textarea
                      id={textId}
                      value={text}
                      onChange={(event) => setText([...event.target.value].slice(0, maxLength).join(""))}
                      rows={5}
                      placeholder={labels.textPlaceholder}
                      aria-describedby={hintId}
                      className="min-h-[120px] resize-y rounded-lg border bg-background px-3 py-2.5 text-base placeholder:text-muted-foreground focus-visible:border-primary focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary"
                    />
                    <p id={hintId} className="self-end text-xs text-muted-foreground tabular-nums">
                      {number(length)}/{number(maxLength)}
                    </p>
                  </div>

                  <label className="flex min-h-11 cursor-pointer items-start gap-3">
                    <input
                      type="checkbox"
                      checked={anonymous}
                      onChange={(event) => setAnonymous(event.target.checked)}
                      className="mt-1 size-5 shrink-0 accent-primary"
                    />
                    <span className="flex flex-col">
                      <span className="text-[15px] font-semibold">{labels.anonymous}</span>
                      <span className="text-sm text-muted-foreground">{labels.anonymousHint}</span>
                    </span>
                  </label>
                </div>
                <div className="border-t px-5 py-3 pb-[calc(12px+env(safe-area-inset-bottom))]">
                  <button type="submit" disabled={isPending} className={cn(filledButton, "w-full")}>
                    {isPending && <LoaderCircleIcon aria-hidden="true" className="size-4 animate-spin motion-reduce:animate-none" />}
                    {failed ? labels.retry : editing ? labels.save : labels.send}
                  </button>
                </div>
              </form>
            )}

            {mode === "done" && (
              <div className="flex flex-col items-center gap-2 px-6 py-8 pb-[calc(24px+env(safe-area-inset-bottom))] text-center">
                <CircleCheckIcon aria-hidden="true" className="size-12 text-primary" />
                <Dialog.Title className="text-xl font-bold">{labels.doneTitle}</Dialog.Title>
                <p className="text-[15px] text-muted-foreground">{labels.doneText}</p>
                <div className="mt-3 flex w-full flex-col gap-2 sm:flex-row">
                  <Link href={viewHref} className={cn(outlineButton, "flex-1")}>
                    {labels.viewReview}
                  </Link>
                  <Dialog.Close className={cn(filledButton, "flex-1")}>{labels.backToClass}</Dialog.Close>
                </div>
              </div>
            )}

            {mode === "delete" && (
              <div className="flex flex-col gap-2 px-6 py-6 pb-[calc(24px+env(safe-area-inset-bottom))]">
                <Dialog.Title className="text-lg font-bold">{labels.deleteTitle}</Dialog.Title>
                <p className="text-[15px] text-muted-foreground">{labels.deleteText}</p>
                {deleteFailed && (
                  <p role="alert" className="text-sm font-semibold text-destructive">
                    {labels.deleteFail}
                  </p>
                )}
                <div className="mt-3 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                  <Dialog.Close className={outlineButton}>{labels.keep}</Dialog.Close>
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={remove}
                    className={cn(filledButton, "bg-destructive hover:bg-destructive/90")}
                  >
                    {isPending && <LoaderCircleIcon aria-hidden="true" className="size-4 animate-spin motion-reduce:animate-none" />}
                    {labels.delete}
                  </button>
                </div>
              </div>
            )}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  );
}
