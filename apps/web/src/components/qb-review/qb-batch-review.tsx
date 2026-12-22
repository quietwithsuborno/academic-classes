"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangleIcon, CheckIcon, ChevronLeftIcon, ChevronRightIcon, FileTextIcon, Undo2Icon } from "lucide-react";
import { filledButton, focusRing, outlineButton } from "@/components/common/buttons";
import { showQbToast } from "@/components/question-bank/qb-toast";
import { QbRichView } from "@/components/qb-write/qb-rich-view";
import { routes } from "@/config/site";
import { qbApproveBatch, qbReturnBatch } from "@/lib/mock-data/question-bank-review-actions";
import { cn } from "@/lib/utils";

/** ব্যাচের একটা প্রশ্ন, দেখানোর জন্য তৈরি (লেখা server-এ বানানো) */
export type QbBatchItemView = {
  id: string;
  no: number;
  noText: string;
  page: number;
  typeLabel: string;
  text: string;
  options: string[];
  answer: number | null;
  explanation: string;
  aiSolution: boolean;
  /** টপিক / বোর্ড / সাল / কঠিনতা (বন্ধ থাকলে খালি) */
  info: [string, string][];
  /** সারির ছোট লেখা: "MCQ · ঢাকা বোর্ড ২০২৩" */
  meta: string;
  /** আসল পাতায় প্রশ্নের পাশে: "[ঢা. বো. ২০২৩]" */
  source: string | null;
  checks: { ok: boolean; text: string }[];
  flags: string[];
  similar: { text: string; meta: string; score: string } | null;
  doubt: boolean;
};

export type QbBatchLabels = {
  returnBatch: string;
  /** "{n}টি অনুমোদন করুন" */
  approveN: string;
  approving: string;
  groupsLabel: string;
  groups: { key: Group; count: string; label: string; hint: string }[];
  same: string;
  sameRows: [string, string][];
  source: string;
  /** "{n} / {total}" */
  page: string;
  prev: string;
  next: string;
  chapterHeading: string;
  /** "উত্তর: {list}" */
  answerLine: string;
  listHint: string;
  /** "প্রশ্ন {n}" */
  question: string;
  approveBox: string;
  /** "প্রশ্ন {n} অনুমোদন" */
  approveBoxLabel: string;
  showOnPage: string;
  correct: string;
  solution: string;
  aiSolution: string;
  fromBook: string;
  checksTitle: string;
  similar: string;
  similarIn: string;
  compare: string;
  hideCompare: string;
  thisOne: string;
  bankOne: string;
  drop: string;
  keepAnyway: string;
  dropped: string;
  undoDrop: string;
  returnTitle: string;
  returnPlaceholder: string;
  returnHint: string;
  cancel: string;
  send: string;
  /** "{n}টি প্রশ্ন অনুমোদন হয়েছে।" */
  done: string;
  doneReturn: string;
  nothing: string;
  failed: string;
  letters: string[];
  /** ০–৯ (ভাষা অনুযায়ী অঙ্ক) */
  digits: string;
  figure: string;
};

type Group = "doubt" | "ok" | "all";

// Q-04 AI ব্যাচ (wireframe Q04-Batch): বই থেকে পড়া অনেক প্রশ্ন একসাথে অনুমোদন।
// - উপরে তিন ভাগ: "দেখতে হবে" (AI নিশ্চিত না, পুরো card), "ঠিক আছে" (ছোট সারি), "সব" (বইয়ের ক্রমে)।
// - বাঁয়ে আসল পাতা (বড় screen-এ sticky), "পাতায় দেখুন" চাপলে সেই পাতা আর প্রশ্নটা চিহ্নিত।
// - সব প্রশ্নে টিক শুরুতে, শুধু bank-এ প্রায় একই থাকলে টিক নেই; "এটা বাদ দিন" = bank-এ যাবে না।
// - অনুমোদন = টিক দেওয়া প্রশ্ন; টিক তোলা প্রশ্ন অপেক্ষায় থাকে (তালিকায় ব্যাচ কম সংখ্যায় থাকে)।
/**
 * যে প্রশ্নের টিক হাতে তোলা হয়েছে (ব্যাচ ধরে), এই tab খোলা থাকা পর্যন্ত মনে থাকে। অনুমোদনের পর তালিকা বদলালে
 * component নতুন করে বসে (`key`), তখন যেন বাকি প্রশ্নে টিক আবার না ফেরে।
 */
const untickedByBatch = new Map<string, Set<string>>();

export function QbBatchReview({
  batchId,
  items,
  pageFrom,
  pageTo,
  showChecks,
  labels: l,
}: {
  batchId: string;
  items: QbBatchItemView[];
  pageFrom: number;
  pageTo: number;
  showChecks: boolean;
  labels: QbBatchLabels;
}) {
  const router = useRouter();
  const [group, setGroup] = useState<Group>(() => (items.some((item) => item.doubt) ? "doubt" : "all"));
  const [checked, setCheckedState] = useState(() => {
    const unticked = untickedByBatch.get(batchId);
    return new Set(items.filter((item) => !item.similar && !unticked?.has(item.id)).map((item) => item.id));
  });
  const setChecked = (update: (set: Set<string>) => Set<string>) =>
    setCheckedState((set) => {
      const next = update(set);
      untickedByBatch.set(batchId, new Set(items.filter((item) => !next.has(item.id)).map((item) => item.id)));
      return next;
    });
  const [dropped, setDropped] = useState(() => new Set<string>());
  const [comparing, setComparing] = useState<string | null>(null);
  const [page, setPage] = useState(() => items.find((item) => item.doubt)?.page ?? pageFrom);
  const [marked, setMarked] = useState<string | null>(null);
  const [returning, setReturning] = useState(false);
  const [note, setNote] = useState("");
  const [noteError, setNoteError] = useState(false);
  const [pending, startTransition] = useTransition();

  const num = (value: number) => String(value).replace(/\d/g, (digit) => l.digits[Number(digit)] ?? digit);
  const approveIds = items.filter((item) => checked.has(item.id) && !dropped.has(item.id)).map((item) => item.id);
  const fill = (template: string, values: Record<string, string>) =>
    Object.entries(values).reduce((text, [key, value]) => text.replace(`{${key}}`, value), template);
  const toggle = (set: Set<string>, id: string, on: boolean) => {
    const next = new Set(set);
    if (on) next.add(id);
    else next.delete(id);
    return next;
  };
  const showOnPage = (item: QbBatchItemView) => {
    setPage(item.page);
    setMarked(item.id);
    document.getElementById("qb-batch-source")?.scrollIntoView({ block: "nearest" });
  };

  const approve = () => {
    if (approveIds.length === 0 && dropped.size === 0) {
      showQbToast(l.nothing);
      return;
    }
    startTransition(async () => {
      const result = await qbApproveBatch(batchId, approveIds, [...dropped]);
      if (!result.ok) {
        showQbToast(l.failed);
        return;
      }
      showQbToast(fill(l.done, { n: num(approveIds.length) }));
      if (approveIds.length + dropped.size >= items.length) router.push(routes.qbApprovals);
      else {
        setDropped(new Set());
        router.refresh();
      }
    });
  };

  const sendReturn = () => {
    if (!note.trim()) {
      setNoteError(true);
      document.getElementById("qb-batch-note")?.focus();
      return;
    }
    startTransition(async () => {
      const result = await qbReturnBatch(batchId, note);
      if (!result.ok) {
        showQbToast(l.failed);
        return;
      }
      showQbToast(l.doneReturn);
      router.push(routes.qbApprovals);
    });
  };

  const shown =
    group === "doubt" ? items.filter((item) => item.doubt) : group === "ok" ? items.filter((item) => !item.doubt) : [...items].sort((a, b) => a.no - b.no);
  const onPage = items.filter((item) => item.page === page).sort((a, b) => a.no - b.no);
  const approveCount = num(approveIds.length);

  const box = (item: QbBatchItemView) => (
    <label className="flex min-h-11 shrink-0 cursor-pointer items-center gap-2 rounded-[10px] border px-3 text-sm font-semibold has-checked:border-success has-checked:bg-success/10">
      <input
        type="checkbox"
        className="size-[18px] accent-[var(--success)]"
        checked={checked.has(item.id) && !dropped.has(item.id)}
        disabled={dropped.has(item.id)}
        onChange={(event) => setChecked((set) => toggle(set, item.id, event.target.checked))}
        aria-label={fill(l.approveBoxLabel, { n: item.noText })}
      />
      <span aria-hidden="true">{l.approveBox}</span>
    </label>
  );

  const card = (item: QbBatchItemView) => {
    const isDropped = dropped.has(item.id);
    return (
      <li key={item.id} className={cn("flex flex-col gap-3 rounded-[10px] border bg-card px-4 py-3.5", isDropped && "border-dashed opacity-70")}>
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="font-bold">{fill(l.question, { n: item.noText })}</h3>
          <span className="inline-flex items-center rounded-full bg-muted px-2.5 py-0.5 text-xs font-semibold">{item.typeLabel}</span>
          {item.flags.map((flag) => (
            <span key={flag} className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-semibold text-primary">
              <AlertTriangleIcon aria-hidden="true" className="size-3.5" />
              {flag}
            </span>
          ))}
          <span className="ml-auto">{box(item)}</span>
        </div>

        {item.similar && (
          <div className="flex flex-col gap-2 rounded-[10px] border border-primary/40 bg-primary/4 px-3.5 py-3">
            {isDropped ? (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[15px] font-semibold">{l.dropped}</p>
                <button
                  type="button"
                  className={outlineButton}
                  onClick={() => setDropped((set) => toggle(set, item.id, false))}
                >
                  <Undo2Icon aria-hidden="true" className="size-[18px]" />
                  {l.undoDrop}
                </button>
              </div>
            ) : (
              <>
                <p className="font-semibold">{fill(l.similar, { score: item.similar.score })}</p>
                <p className="text-sm text-muted-foreground">{fill(l.similarIn, { text: `${item.similar.text} · ${item.similar.meta}` })}</p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    className={outlineButton}
                    aria-expanded={comparing === item.id}
                    onClick={() => setComparing((id) => (id === item.id ? null : item.id))}
                  >
                    {comparing === item.id ? l.hideCompare : l.compare}
                  </button>
                  <button
                    type="button"
                    className={outlineButton}
                    onClick={() => {
                      setDropped((set) => toggle(set, item.id, true));
                      setChecked((set) => toggle(set, item.id, false));
                    }}
                  >
                    {l.drop}
                  </button>
                  <button type="button" className={outlineButton} onClick={() => setChecked((set) => toggle(set, item.id, true))}>
                    {l.keepAnyway}
                  </button>
                </div>
                {comparing === item.id && (
                  <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                    <div className="rounded-[10px] border bg-card px-3 py-2.5 text-[15px]">
                      <b className="block text-[13px] text-muted-foreground">{l.thisOne}</b>
                      <QbRichView html={item.text} fallback={l.figure} />
                    </div>
                    <div className="rounded-[10px] border bg-card px-3 py-2.5 text-[15px]">
                      <b className="block text-[13px] text-muted-foreground">{l.bankOne}</b>
                      {item.similar.text}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        )}

        <QbRichView html={item.text} fallback={l.figure} className="text-[15px] font-semibold" />
        {item.options.length > 0 && (
          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {item.options.map((option, index) => {
              const correct = item.answer === index;
              return (
                <li
                  key={index}
                  className={cn("flex min-h-11 items-center gap-2.5 rounded-[10px] border px-3 py-2 text-[15px]", correct && "border-success bg-success/8")}
                >
                  <b className="w-4 shrink-0">{l.letters[index]}</b>
                  <QbRichView html={option} fallback={l.figure} inline className="min-w-0 flex-1" />
                  {correct && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-success px-2.5 py-0.5 text-xs font-semibold text-success-foreground">
                      <CheckIcon aria-hidden="true" className="size-3.5" />
                      {l.correct}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        <div className="rounded-[10px] bg-muted/60 px-3.5 py-3 text-[15px]">
          <div className="mb-1 flex flex-wrap items-center gap-2">
            <b className="text-sm text-muted-foreground">{l.solution}</b>
            <span
              className={cn(
                "inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold",
                item.aiSolution ? "bg-primary/10 text-primary" : "border text-muted-foreground"
              )}
            >
              {item.aiSolution ? l.aiSolution : l.fromBook}
            </span>
          </div>
          <QbRichView html={item.explanation} fallback={l.figure} />
        </div>
        {item.info.length > 0 && (
          <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-[15px] sm:grid-cols-4">
            {item.info.map(([term, value]) => (
              <div key={term} className="min-w-0">
                <dt className="text-[13px] font-semibold text-muted-foreground">{term}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        )}
        {showChecks && item.checks.length > 0 && (
          <div className="text-sm">
            <p className="font-semibold text-muted-foreground">{l.checksTitle}</p>
            <ul className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
              {item.checks.map((check) => (
                <li key={check.text} className="flex items-center gap-1.5">
                  {check.ok ? (
                    <CheckIcon aria-hidden="true" className="size-4 text-success" />
                  ) : (
                    <AlertTriangleIcon aria-hidden="true" className="size-4 text-primary" />
                  )}
                  {check.text}
                </li>
              ))}
            </ul>
          </div>
        )}
        <div>
          <button type="button" className={outlineButton} onClick={() => showOnPage(item)}>
            <FileTextIcon aria-hidden="true" className="size-[18px]" />
            {l.showOnPage}
          </button>
        </div>
      </li>
    );
  };

  const row = (item: QbBatchItemView) => (
    <li key={item.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-[10px] border bg-card px-3.5 py-2.5">
      {box(item)}
      <b className="w-6 shrink-0 text-center text-muted-foreground">{item.noText}</b>
      <span className="min-w-0 flex-[1_1_220px]">
        <QbRichView html={item.text} fallback={l.figure} className="text-[15px] font-semibold" />
        <span className="block text-[13px] text-muted-foreground">{item.meta}</span>
      </span>
      <button
        type="button"
        onClick={() => showOnPage(item)}
        className={cn("inline-flex min-h-11 items-center gap-1.5 rounded-[10px] px-2 text-sm font-semibold text-primary hover:underline", focusRing)}
      >
        <FileTextIcon aria-hidden="true" className="size-4" />
        {l.showOnPage}
      </button>
    </li>
  );

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" className={outlineButton} onClick={() => setReturning((value) => !value)} aria-expanded={returning} disabled={pending}>
          <Undo2Icon aria-hidden="true" className="size-[18px]" />
          {l.returnBatch}
        </button>
        <button type="button" className={filledButton} onClick={approve} disabled={pending}>
          <CheckIcon aria-hidden="true" className="size-[18px]" />
          {pending ? l.approving : fill(l.approveN, { n: approveCount })}
        </button>
      </div>

      {returning && (
        <div className="flex flex-col gap-2.5 rounded-[10px] border border-primary/40 bg-primary/4 px-3.5 py-3.5">
          <label htmlFor="qb-batch-note" className="font-semibold">
            {l.returnTitle} <span className="text-destructive">*</span>
          </label>
          <textarea
            id="qb-batch-note"
            rows={2}
            maxLength={300}
            required
            value={note}
            onChange={(event) => {
              setNote(event.target.value);
              if (event.target.value.trim()) setNoteError(false);
            }}
            aria-invalid={noteError || undefined}
            aria-describedby="qb-batch-note-hint"
            placeholder={l.returnPlaceholder}
            className={cn(
              "w-full rounded-[10px] border bg-background px-3 py-2.5 text-[15px] focus-visible:outline-2 focus-visible:outline-primary",
              noteError && "border-destructive"
            )}
          />
          <p id="qb-batch-note-hint" className={cn("text-[13px]", noteError ? "text-destructive" : "text-muted-foreground")}>
            {l.returnHint}
          </p>
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" className={outlineButton} onClick={() => setReturning(false)} disabled={pending}>
              {l.cancel}
            </button>
            <button type="button" className={filledButton} onClick={sendReturn} disabled={pending}>
              {l.send}
            </button>
          </div>
        </div>
      )}

      <div role="group" aria-label={l.groupsLabel} className="grid grid-cols-3 gap-2 sm:gap-3">
        {l.groups.map((entry) => {
          const on = group === entry.key;
          return (
            <button
              key={entry.key}
              type="button"
              aria-pressed={on}
              onClick={() => setGroup(entry.key)}
              className={cn(
                "flex min-h-11 flex-col items-start rounded-[10px] border bg-card px-3 py-2.5 text-left transition-colors sm:px-4 sm:py-3 motion-reduce:transition-none",
                on ? "border-primary bg-primary/4" : "hover:border-primary",
                focusRing
              )}
            >
              <span className="flex flex-col sm:flex-row sm:items-baseline sm:gap-2">
                <span className="text-xl font-bold sm:text-2xl">{entry.count}</span>
                <span className="text-sm font-semibold sm:text-base">{entry.label}</span>
              </span>
              <span className="hidden text-[13px] text-muted-foreground sm:block">{entry.hint}</span>
            </button>
          );
        })}
      </div>

      {l.sameRows.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-6 gap-y-1 rounded-[10px] border bg-muted/40 px-4 py-2.5 text-[15px]">
          <b className="text-sm text-muted-foreground">{l.same}</b>
          <dl className="flex flex-wrap gap-x-6 gap-y-1">
            {l.sameRows.map(([term, value]) => (
              <div key={term} className="flex gap-1.5">
                <dt className="text-muted-foreground">{term}:</dt>
                <dd className="font-semibold">{value}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}

      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <section
          id="qb-batch-source"
          aria-labelledby="qb-batch-source-title"
          className="order-last flex scroll-mt-24 flex-col gap-3 rounded-[10px] border bg-card px-4 py-3.5 lg:sticky lg:order-none lg:top-4 lg:max-h-[calc(100dvh-2rem)] lg:overflow-y-auto"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 id="qb-batch-source-title" className="font-bold">
              {l.source}
            </h2>
            <div className="flex items-center gap-1">
              <button
                type="button"
                aria-label={l.prev}
                disabled={page <= pageFrom}
                onClick={() => setPage((value) => value - 1)}
                className={cn("inline-flex size-11 items-center justify-center rounded-[10px] border disabled:opacity-40", focusRing)}
              >
                <ChevronLeftIcon aria-hidden="true" className="size-5" />
              </button>
              <span className="min-w-16 text-center text-sm font-semibold" aria-live="polite">
                {fill(l.page, { n: num(page), total: num(pageTo) })}
              </span>
              <button
                type="button"
                aria-label={l.next}
                disabled={page >= pageTo}
                onClick={() => setPage((value) => value + 1)}
                className={cn("inline-flex size-11 items-center justify-center rounded-[10px] border disabled:opacity-40", focusRing)}
              >
                <ChevronRightIcon aria-hidden="true" className="size-5" />
              </button>
            </div>
          </div>
          <div className="flex flex-col gap-3 rounded-[8px] border bg-background px-4 py-4 text-[15px] leading-relaxed">
            <div className="flex items-center justify-between text-sm text-muted-foreground">
              <span>{l.chapterHeading}</span>
              <span>{num(page)}</span>
            </div>
            {onPage.length === 0 ? (
              <p className="text-muted-foreground">…</p>
            ) : (
              <ol className="flex flex-col gap-3">
                {onPage.map((item) => (
                  <li key={item.id} className={cn("rounded-[6px] px-1.5 py-1", marked === item.id && "bg-primary/10 outline-2 outline-primary")}>
                    <p>
                      <b>{item.noText}। </b>
                      <QbRichView html={item.text} fallback={l.figure} inline />
                      {item.source && <span className="text-muted-foreground"> {item.source}</span>}
                    </p>
                    {item.options.length > 0 && (
                      <p className="mt-0.5 flex flex-wrap gap-x-4">
                        {item.options.map((option, index) => (
                          <span key={index}>
                            ({l.letters[index]}) <QbRichView html={option} fallback={l.figure} inline />
                          </span>
                        ))}
                      </p>
                    )}
                  </li>
                ))}
              </ol>
            )}
            {onPage.some((item) => item.answer !== null) && (
              <p className="border-t pt-2 text-sm">
                {fill(l.answerLine, {
                  list: onPage
                    .filter((item) => item.answer !== null && !item.aiSolution)
                    .map((item) => `${item.noText}. ${l.letters[item.answer ?? 0]}`)
                    .join("   "),
                })}
              </p>
            )}
          </div>
        </section>

        <section aria-label={l.groups.find((entry) => entry.key === group)?.label} className="flex min-w-0 flex-col gap-3">
          <p className="text-sm text-muted-foreground">{l.listHint}</p>
          <ul className="flex flex-col gap-3">{shown.map((item) => (item.doubt ? card(item) : row(item)))}</ul>
        </section>
      </div>
    </div>
  );
}
