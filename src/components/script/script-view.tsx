"use client";

import { useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import Image from "next/image";
import { Dialog } from "radix-ui";
import { CheckIcon, ChevronLeftIcon, ChevronRightIcon, MessageSquareTextIcon, MinusIcon, PlusIcon, XIcon } from "lucide-react";
import { RetryButton } from "@/components/ebook/retry-button";
import type { ScriptMark } from "@/lib/types";
import { cn } from "@/lib/utils";
import { focusRing } from "@/components/common/buttons";

export type ScriptViewComment = { number: number; numberText: string; x: number; y: number; text: string; markerLabel: string };

export type ScriptViewPage = {
  number: number;
  /** "পাতা ২" */
  label: string;
  /** "পাতা ২/৫" */
  pageOf: string;
  imageUrl: string;
  imageAlt: string;
  questionNumber: number | null;
  /** Mock "খাতার পাতা আসছে না" */
  error: boolean;
  /** score-এর লেখা ("+৩") server-এ */
  marks: (ScriptMark & { text?: string })[];
  comments: ScriptViewComment[];
  /** "এই পাতার মন্তব্য (৩)" */
  commentsTitle: string;
  /** "মন্তব্য (৩)" */
  commentsButton: string;
};

export type ScriptViewData = {
  pending: boolean;
  pages: ScriptViewPage[];
  questions: { number: number; label: string; hereLabel: string; scoreText: string }[] | null;
  cqTotal: { label: string; scoreText: string } | null;
  teacher: { comment: string; meta: string } | null;
  whatsapp: { href: string; label: string } | null;
  zoomSteps: { value: number; text: string }[];
  labels: {
    pages: string;
    prevPage: string;
    nextPage: string;
    zoomIn: string;
    zoomOut: string;
    zoomLevel: string;
    teacherMarks: string;
    pinchHint: string;
    marksTitle: string;
    cqTotal: string;
    noPageComments: string;
    hiddenNote: string;
    teacherComment: string;
    sheetTitle: string;
    close: string;
    pendingTitle: string;
    pendingText: string;
    pendingNote: string;
    pageErrorTitle: string;
    pageErrorText: string;
    retry: string;
  };
};

const iconButton = cn(
  "flex size-11 shrink-0 items-center justify-center rounded-lg border bg-card transition-colors hover:border-primary hover:text-primary disabled:pointer-events-none disabled:opacity-40",
  focusRing
);

/**
 * D-16 খাতা দেখা (SC-B01–B05, B08): desktop-এ বামে পাতা, মাঝে খাতা, ডানে নম্বর ও মন্তব্য; mobile-এ খাতা পুরো চওড়ায়,
 * নিচে পাতা বদল আর "মন্তব্য" (নিচ থেকে sheet)। দাগ পাতার %-এ বসানো, তাই zoom-এ জায়গা ঠিক থাকে।
 * Mobile-এ বড় করা browser-এর নিজের দুই আঙুলের zoom (আলাদা package নেই, D-39)।
 */
export function ScriptView({ data }: { data: ScriptViewData }) {
  const { labels } = data;
  const [pageIndex, setPageIndex] = useState(0);
  const [zoomIndex, setZoomIndex] = useState(0);
  const [showMarks, setShowMarks] = useState(true);
  const [selected, setSelected] = useState<number | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; left: number; top: number } | null>(null);

  const page = data.pages[pageIndex];
  const zoom = data.zoomSteps[zoomIndex];
  const reviewed = !data.pending;
  const marksOn = reviewed && showMarks;

  const goTo = (index: number) => {
    setPageIndex(index);
    setSelected(null);
    scrollRef.current?.scrollTo({ top: 0, left: 0 });
  };

  const behavior = (): ScrollBehavior =>
    window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";

  // চিহ্নে চাপলে: desktop-এ ডানের তালিকায় সেই মন্তব্য, mobile-এ sheet (SC-B02)
  const onMarker = (number: number) => {
    setSelected(number);
    if (window.matchMedia("(min-width: 1024px)").matches) {
      panelRef.current
        ?.querySelector(`[data-comment="${number}"]`)
        ?.scrollIntoView({ block: "nearest", behavior: behavior() });
    } else {
      setSheetOpen(true);
      // sheet খোলার পরে বাছাই করা মন্তব্য দেখা যায় এমন জায়গায় (নম্বরের তালিকার নিচে থাকে)
      window.setTimeout(
        () => document.querySelector(`[role="dialog"] [data-comment="${number}"]`)?.scrollIntoView({ block: "nearest" }),
        80
      );
    }
  };

  // মন্তব্যে চাপলে: খাতার সেই জায়গায়
  const onComment = (number: number) => {
    setSelected(number);
    setSheetOpen(false);
    // sheet বন্ধের পরে (mobile) scroll
    requestAnimationFrame(() =>
      scrollRef.current
        ?.querySelector(`[data-marker="${number}"]`)
        ?.scrollIntoView({ block: "center", inline: "center", behavior: behavior() })
    );
  };

  // বড় অবস্থায় mouse দিয়ে টেনে সরানো (SC-B04); touch-এ browser নিজে scroll করে
  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    const box = scrollRef.current;
    if (event.pointerType !== "mouse" || zoomIndex === 0 || !box || (event.target as HTMLElement).closest("button")) return;
    drag.current = { x: event.clientX, y: event.clientY, left: box.scrollLeft, top: box.scrollTop };
    box.setPointerCapture(event.pointerId);
  };
  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const box = scrollRef.current;
    if (!drag.current || !box) return;
    box.scrollLeft = drag.current.left - (event.clientX - drag.current.x);
    box.scrollTop = drag.current.top - (event.clientY - drag.current.y);
  };
  const endDrag = () => {
    drag.current = null;
  };

  const pager = (
    <div className="flex items-center gap-2">
      <button type="button" aria-label={labels.prevPage} disabled={pageIndex === 0} onClick={() => goTo(pageIndex - 1)} className={iconButton}>
        <ChevronLeftIcon aria-hidden="true" className="size-5" />
      </button>
      <span aria-live="polite" className="min-w-[72px] text-center text-sm font-semibold">
        {page.pageOf}
      </span>
      <button
        type="button"
        aria-label={labels.nextPage}
        disabled={pageIndex === data.pages.length - 1}
        onClick={() => goTo(pageIndex + 1)}
        className={iconButton}
      >
        <ChevronRightIcon aria-hidden="true" className="size-5" />
      </button>
    </div>
  );

  const marksToggle = reviewed && (
    <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm font-semibold">
      <span className="relative inline-flex h-6 w-11 shrink-0">
        <input
          type="checkbox"
          checked={showMarks}
          onChange={(event) => setShowMarks(event.target.checked)}
          className="peer absolute inset-0 cursor-pointer appearance-none rounded-full bg-muted-foreground/40 transition-colors checked:bg-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary motion-reduce:transition-none"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-0.5 left-0.5 size-5 rounded-full bg-background shadow transition-transform peer-checked:translate-x-5 motion-reduce:transition-none"
        />
      </span>
      {labels.teacherMarks}
    </label>
  );

  // ---------- ডান পাশ / sheet-এর ভেতর ----------
  const details = (
    <div className="flex flex-col gap-4">
      {data.pending && (
        <section className="flex flex-col gap-1.5 rounded-[10px] border bg-card p-4">
          <h2 className="text-base font-bold">{labels.pendingTitle}</h2>
          <p className="text-[15px] font-semibold">{labels.pendingText}</p>
          <p className="text-sm text-muted-foreground">{labels.pendingNote}</p>
        </section>
      )}

      {data.questions && data.cqTotal && (
        <section aria-labelledby="script-marks" className="rounded-[10px] border bg-card">
          <h2 id="script-marks" className="border-b px-4 py-2.5 text-base font-bold">
            {labels.marksTitle}
          </h2>
          <ul>
            {data.questions.map((question) => {
              const here = question.number === page.questionNumber;
              return (
                <li
                  key={question.number}
                  className={cn("flex items-center justify-between gap-3 px-4 py-2 text-[15px]", here && "bg-accent font-semibold")}
                >
                  <span>{here ? question.hereLabel : question.label}</span>
                  <span className="tabular-nums">{question.scoreText}</span>
                </li>
              );
            })}
            <li className="flex items-center justify-between gap-3 border-t px-4 py-2.5 text-[15px] font-bold">
              <span>{data.cqTotal.label}</span>
              <span className="tabular-nums">{data.cqTotal.scoreText}</span>
            </li>
          </ul>
        </section>
      )}

      {reviewed && (
        <section aria-labelledby="script-comments" className="flex flex-col gap-2">
          <h2 id="script-comments" className="text-base font-bold">
            {page.commentsTitle}
          </h2>
          {!showMarks ? (
            <p className="rounded-[10px] border border-dashed px-4 py-4 text-sm text-muted-foreground">{labels.hiddenNote}</p>
          ) : page.comments.length === 0 ? (
            <p className="text-sm text-muted-foreground">{labels.noPageComments}</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {page.comments.map((comment) => (
                <li key={comment.number} data-comment={comment.number}>
                  <button
                    type="button"
                    onClick={() => onComment(comment.number)}
                    aria-pressed={selected === comment.number}
                    className={cn(
                      "flex w-full items-start gap-2.5 rounded-[10px] border bg-card p-3 text-left text-[15px] transition-colors hover:border-destructive",
                      selected === comment.number && "border-destructive ring-1 ring-destructive",
                      focusRing
                    )}
                  >
                    <span
                      aria-hidden="true"
                      className="flex size-6 shrink-0 items-center justify-center rounded-full bg-destructive text-xs font-bold text-white"
                    >
                      {comment.numberText}
                    </span>
                    <span className="sr-only">{comment.markerLabel}: </span>
                    <span>{comment.text}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {data.teacher && (
        <section aria-labelledby="script-teacher" className="flex flex-col gap-1.5 rounded-[10px] border bg-card p-4">
          <h2 id="script-teacher" className="text-sm font-semibold text-muted-foreground">
            {labels.teacherComment}
          </h2>
          <p className="text-[15px]">{data.teacher.comment}</p>
          <p className="text-xs text-muted-foreground">{data.teacher.meta}</p>
        </section>
      )}

      {data.whatsapp && (
        <a
          href={data.whatsapp.href}
          target="_blank"
          rel="noopener noreferrer"
          className={cn("flex min-h-11 items-center justify-center rounded-lg border px-4 text-sm font-semibold text-whatsapp hover:border-whatsapp", focusRing)}
        >
          {data.whatsapp.label}
        </a>
      )}
    </div>
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col lg:grid lg:grid-cols-[156px_minmax(0,1fr)_340px]">
      {/* ---------- বামে পাতার তালিকা (desktop) ---------- */}
      <nav aria-label={labels.pages} className="hidden overflow-y-auto border-r p-3 lg:block">
        <ul className="flex flex-col gap-3">
          {data.pages.map((item, index) => (
            <li key={item.number}>
              <button
                type="button"
                onClick={() => goTo(index)}
                aria-current={index === pageIndex ? "page" : undefined}
                className={cn(
                  "flex w-full flex-col items-center gap-1.5 rounded-lg border-2 p-1.5 text-sm transition-colors hover:border-primary/60",
                  index === pageIndex ? "border-primary font-semibold" : "border-transparent",
                  focusRing
                )}
              >
                <Image src={item.imageUrl} alt="" width={120} height={155} unoptimized className="w-full rounded border bg-white" />
                {item.label}
              </button>
            </li>
          ))}
        </ul>
      </nav>

      {/* ---------- মাঝে খাতা ---------- */}
      <div className="flex min-h-0 flex-1 flex-col">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b px-3 py-1.5 lg:px-4">
          <div className="hidden lg:block">{pager}</div>
          <div className="hidden items-center gap-2 lg:flex" role="group" aria-label={labels.zoomLevel}>
            <button
              type="button"
              aria-label={labels.zoomOut}
              disabled={zoomIndex === 0}
              onClick={() => setZoomIndex((index) => index - 1)}
              className={iconButton}
            >
              <MinusIcon aria-hidden="true" className="size-4" />
            </button>
            <span aria-live="polite" className="min-w-[52px] text-center text-sm font-semibold tabular-nums">
              {zoom.text}
            </span>
            <button
              type="button"
              aria-label={labels.zoomIn}
              disabled={zoomIndex === data.zoomSteps.length - 1}
              onClick={() => setZoomIndex((index) => index + 1)}
              className={iconButton}
            >
              <PlusIcon aria-hidden="true" className="size-4" />
            </button>
          </div>
          {marksToggle}
          <span className="text-xs text-muted-foreground lg:hidden">{labels.pinchHint}</span>
        </div>

        <div
          ref={scrollRef}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          className={cn("min-h-0 flex-1 overflow-auto bg-muted/50 p-3 md:p-5", zoomIndex > 0 && "lg:cursor-grab lg:active:cursor-grabbing")}
        >
          <div
            className="relative mx-auto aspect-[850/1100] overflow-hidden rounded-md border bg-white shadow-sm @container"
            style={{ width: `calc(min(100%, 720px) * ${zoom.value / 100})` }}
          >
            {page.error ? (
              <div role="alert" className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center text-neutral-700">
                <p className="text-base font-bold text-neutral-900">{labels.pageErrorTitle}</p>
                <p className="text-sm">{labels.pageErrorText}</p>
                <RetryButton
                  className={cn(
                    "mt-2 flex h-11 items-center gap-2 rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-70",
                    focusRing
                  )}
                >
                  {labels.retry}
                </RetryButton>
              </div>
            ) : (
              <>
                <Image
                  src={page.imageUrl}
                  alt={page.imageAlt}
                  fill
                  unoptimized
                  draggable={false}
                  className="select-none object-contain"
                  priority
                />
                {marksOn && (
                  <div aria-hidden="true" className="pointer-events-none absolute inset-0 text-destructive">
                    {page.marks.map((mark, index) => (
                      <MarkShape key={index} mark={mark} />
                    ))}
                  </div>
                )}
                {marksOn &&
                  page.comments.map((comment) => (
                    <button
                      key={comment.number}
                      type="button"
                      data-marker={comment.number}
                      aria-label={comment.markerLabel}
                      aria-pressed={selected === comment.number}
                      onClick={() => onMarker(comment.number)}
                      style={{ left: `${comment.x}%`, top: `${comment.y}%` }}
                      className={cn(
                        "absolute flex size-[max(26px,4.6cqw)] -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-destructive bg-white text-[max(13px,2.4cqw)] font-bold text-destructive shadow-sm transition-transform after:absolute after:-inset-2 hover:scale-110 motion-reduce:transition-none",
                        selected === comment.number && "scale-110 bg-destructive text-white",
                        focusRing
                      )}
                    >
                      {comment.numberText}
                    </button>
                  ))}
              </>
            )}
          </div>
        </div>

        {/* ---------- নিচের বার (mobile/tablet) ---------- */}
        <div className="flex items-center justify-between gap-2 border-t bg-background px-3 py-2 pb-[calc(8px+env(safe-area-inset-bottom))] lg:hidden">
          {pager}
          <button
            type="button"
            onClick={() => setSheetOpen(true)}
            className={cn("flex h-11 items-center gap-1.5 rounded-lg border px-3.5 text-sm font-semibold hover:border-primary", focusRing)}
          >
            <MessageSquareTextIcon aria-hidden="true" className="size-4" />
            {reviewed ? page.commentsButton : labels.pendingTitle}
          </button>
        </div>
      </div>

      {/* ---------- ডান পাশ (desktop) ---------- */}
      <aside ref={panelRef} className="hidden overflow-y-auto border-l p-4 lg:block">
        {details}
      </aside>

      {/* ---------- নিচ থেকে sheet (mobile/tablet) ---------- */}
      <Dialog.Root open={sheetOpen} onOpenChange={setSheetOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-[rgb(40_40_40/0.45)] data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0 motion-reduce:animate-none! lg:hidden" />
          <Dialog.Content
            aria-describedby={undefined}
            className="fixed inset-x-0 bottom-0 z-50 flex max-h-[80dvh] flex-col rounded-t-2xl bg-background shadow-lg data-[state=closed]:animate-out data-[state=closed]:slide-out-to-bottom data-[state=open]:animate-in data-[state=open]:slide-in-from-bottom motion-reduce:animate-none! lg:hidden"
          >
            <div className="flex items-center justify-between gap-3 border-b px-4 py-2">
              <Dialog.Title className="text-base font-bold">{labels.sheetTitle}</Dialog.Title>
              <Dialog.Close aria-label={labels.close} className={cn("flex size-11 items-center justify-center rounded-lg hover:bg-accent", focusRing)}>
                <XIcon aria-hidden="true" className="size-5" />
              </Dialog.Close>
            </div>
            <div className="overflow-y-auto p-4 pb-[calc(16px+env(safe-area-inset-bottom))]">{details}</div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}

/** একটা লাল দাগ, পাতার %-এ; মাপ পাতার চওড়ার অনুপাতে (cqw) */
function MarkShape({ mark }: { mark: ScriptMark & { text?: string } }) {
  const position = { left: `${mark.x}%`, top: `${mark.y}%` };
  switch (mark.kind) {
    case "tick":
      return <CheckIcon style={position} strokeWidth={3} className="absolute size-[6cqw] -translate-x-1/2 -translate-y-1/2" />;
    case "cross":
      return <XIcon style={position} strokeWidth={3} className="absolute size-[6cqw] -translate-x-1/2 -translate-y-1/2" />;
    case "underline":
      return <span style={{ ...position, width: `${mark.width}%` }} className="absolute h-[0.4cqw] rounded-full bg-current" />;
    case "circle":
      return (
        <span
          style={{ ...position, width: `${mark.width}%`, height: `${mark.height}%` }}
          className="absolute rounded-[50%] border-[0.4cqw] border-current"
        />
      );
    case "score":
      return (
        <span style={position} className="absolute -translate-x-1/2 -translate-y-1/2 text-[3.6cqw] font-bold">
          {mark.text}
        </span>
      );
  }
}
