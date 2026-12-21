"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Dialog, Popover } from "radix-ui";
import { CalendarIcon, ChevronLeftIcon, ChevronRightIcon, InfoIcon, XIcon } from "lucide-react";
import { filledButton, focusRing, outlineButton } from "@/components/common/buttons";
import { showQbToast } from "@/components/question-bank/qb-toast";
import type { Locale } from "@/i18n/config";
import { qbSaveExam } from "@/lib/mock-data/question-bank-papers-actions";
import { qbDhakaIso, qbHalfHours, qbMonthGrid, qbMonthShift } from "@/lib/qb-paper";
import { formatClock, formatDayMonth, formatMonthYear } from "@/lib/schedule-format";
import type { QbExamBatch, QbExamResultWhen, QbOnlineExam } from "@/lib/types";
import { cn } from "@/lib/utils";
import { QbChip, QbSelect, QbTick, qbInputClass } from "./qb-paper-fields";
import { fillText, formatQbDuration, toDigits, type QbDurationLabels } from "./qb-paper-format";

export type QbPaperPublishLabels = {
  open: string;
  title: string;
  close: string;
  name: string;
  batch: string;
  /** "{name} ({n} জন)" */
  batchOption: string;
  date: string;
  pickDate: string;
  prevMonth: string;
  nextMonth: string;
  /** শনি থেকে শুক্র */
  weekdays: string[];
  today: string;
  start: string;
  duration: string;
  late: string;
  /** "শুরুর {n} মিনিট পর পর্যন্ত" */
  lateOption: string;
  result: string;
  results: Record<QbExamResultWhen, string>;
  /** "ভুল উত্তরে {n} কাটা যাবে" */
  negative: string;
  shuffle: string;
  scriptUpload: string;
  snapshot: string;
  cancel: string;
  draft: string;
  publish: string;
  saving: string;
  drafted: string;
  error: string;
  duration_: QbDurationLabels;
};

type Settings = {
  durations: readonly number[];
  lateOptions: readonly number[];
  startFrom: string;
  startTo: string;
  negativeMark: number;
  showNegative: boolean;
  showShuffle: boolean;
  showScript: boolean;
};

// অনলাইন পরীক্ষায় দিন (spec §৯, wireframe Q07-Publish): radix Dialog।
// তারিখ: নিজের বানানো মাসের calendar (radix Popover), শনিবার থেকে সপ্তাহ, আজকের আগের দিন বন্ধ, আজ দাগ দেওয়া।
// সময়গুলো স্থির মানের dropdown (admin settings-এ)। "পরীক্ষা প্রকাশ করুন" হলে প্রশ্নপত্রের কপি রাখা (D-250), তারপর
// প্রকাশের পাতা (Q07-Published); "খসড়া রাখুন" শুধু রাখে।
export function QbPaperPublish({
  labels: l,
  initial,
  batches,
  today,
  locale,
  digits,
  settings,
  publishedHref,
  triggerClassName,
}: {
  labels: QbPaperPublishLabels;
  initial: QbOnlineExam;
  batches: QbExamBatch[];
  /** "2026-12-21" (বাংলাদেশের আজ, server থেকে) */
  today: string;
  locale: Locale;
  digits: string;
  settings: Settings;
  publishedHref: string;
  triggerClassName?: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [exam, setExam] = useState(initial);
  const [month, setMonth] = useState(() => (initial.date < today ? today : initial.date).slice(0, 7) + "-01");
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const n = (value: number | string) => toDigits(value, digits);
  const date = exam.date < today ? today : exam.date;

  const change = (next: Partial<QbOnlineExam>) => {
    setError("");
    setExam((current) => ({ ...current, ...next }));
  };
  const save = (publish: boolean) => {
    if (!exam.name.trim()) {
      setError(l.error);
      return;
    }
    startTransition(async () => {
      const result = await qbSaveExam({ ...exam, date }, publish);
      if (!result.ok) {
        setError(l.error);
        return;
      }
      setOpen(false);
      if (publish) router.push(publishedHref);
      else showQbToast(l.drafted);
      router.refresh();
    });
  };

  const durations = [...new Set([...settings.durations, initial.duration])].sort((a, b) => a - b);
  const times = qbHalfHours(settings.startFrom, settings.startTo);
  const firstMonth = today.slice(0, 7) + "-01";

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        setError("");
      }}
    >
      <Dialog.Trigger className={triggerClassName}>{l.open}</Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-[rgb(40_40_40/0.45)] backdrop-blur-[4px] data-[state=open]:animate-in data-[state=open]:fade-in-0 motion-reduce:animate-none!" />
        <Dialog.Content className="fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-24px)] w-[min(560px,calc(100vw-24px))] -translate-x-1/2 -translate-y-1/2 flex-col rounded-2xl border bg-card shadow-xl data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95 motion-reduce:animate-none">
          <div className="flex items-center gap-2 border-b py-2 pr-2 pl-5">
            <Dialog.Title className="flex-1 text-lg font-bold">{l.title}</Dialog.Title>
            <Dialog.Close aria-label={l.close} className={cn("flex size-11 items-center justify-center rounded-lg hover:bg-muted", focusRing)}>
              <XIcon aria-hidden="true" className="size-5" />
            </Dialog.Close>
          </div>
          <Dialog.Description className="sr-only">{l.snapshot}</Dialog.Description>
          <div className="flex flex-col gap-4 overflow-y-auto px-5 py-4">
            <label className="flex flex-col gap-1.5 text-sm font-semibold">
              {l.name}
              <input value={exam.name} onChange={(event) => change({ name: event.target.value })} maxLength={120} className={cn(qbInputClass, "font-normal")} />
            </label>
            <QbSelect
              label={l.batch}
              value={exam.batchId}
              onChange={(batchId) => change({ batchId })}
              options={batches.map((batch) => ({ value: batch.id, label: fillText(l.batchOption, { name: batch.name, n: n(batch.students) }) }))}
            />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5 text-sm font-semibold">
                <span id="qp-date-label">{l.date}</span>
                <Popover.Root open={calendarOpen} onOpenChange={setCalendarOpen}>
                  <Popover.Trigger
                    aria-labelledby="qp-date-label qp-date-value"
                    className={cn(qbInputClass, "flex items-center justify-between gap-2 text-left font-normal")}
                  >
                    <span id="qp-date-value">{formatDayMonth(qbDhakaIso(date), locale)}</span>
                    <CalendarIcon aria-hidden="true" className="size-[18px] text-muted-foreground" />
                  </Popover.Trigger>
                  <Popover.Portal>
                    <Popover.Content
                      align="start"
                      sideOffset={6}
                      aria-label={l.pickDate}
                      className="z-[60] w-[300px] rounded-[10px] border bg-card p-3 shadow-xl data-[state=open]:animate-in data-[state=open]:fade-in-0 motion-reduce:animate-none"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => setMonth(qbMonthShift(month, -1))}
                          disabled={month <= firstMonth}
                          aria-label={l.prevMonth}
                          className={cn("flex size-11 items-center justify-center rounded-lg hover:bg-muted disabled:opacity-40", focusRing)}
                        >
                          <ChevronLeftIcon aria-hidden="true" className="size-5" />
                        </button>
                        <p aria-live="polite" className="font-semibold">
                          {formatMonthYear(qbDhakaIso(month), locale)}
                        </p>
                        <button
                          type="button"
                          onClick={() => setMonth(qbMonthShift(month, 1))}
                          aria-label={l.nextMonth}
                          className={cn("flex size-11 items-center justify-center rounded-lg hover:bg-muted", focusRing)}
                        >
                          <ChevronRightIcon aria-hidden="true" className="size-5" />
                        </button>
                      </div>
                      <table className="mt-1 w-full table-fixed text-center text-sm">
                        <thead>
                          <tr>
                            {l.weekdays.map((day) => (
                              <th key={day} scope="col" className="pb-1 text-[12px] font-semibold text-muted-foreground">
                                {day}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {qbMonthGrid(month).map((week, row) => (
                            <tr key={row}>
                              {week.map((day, col) => (
                                <td key={col} className="p-0">
                                  {day && (
                                    <button
                                      type="button"
                                      disabled={day < today}
                                      aria-pressed={day === date}
                                      aria-label={`${formatDayMonth(qbDhakaIso(day), locale)}${day === today ? `, ${l.today}` : ""}`}
                                      onClick={() => {
                                        change({ date: day });
                                        setCalendarOpen(false);
                                      }}
                                      className={cn(
                                        "mx-auto flex size-10 items-center justify-center rounded-full disabled:cursor-not-allowed disabled:text-muted-foreground/50",
                                        day === date ? "bg-primary font-bold text-primary-foreground" : "hover:bg-muted",
                                        day === today && day !== date && "border-[1.5px] border-primary",
                                        focusRing
                                      )}
                                    >
                                      {n(Number(day.slice(8)))}
                                    </button>
                                  )}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </Popover.Content>
                  </Popover.Portal>
                </Popover.Root>
              </div>
              <QbSelect
                label={l.start}
                value={exam.start}
                onChange={(start) => change({ start })}
                options={times.map((time) => ({ value: time, label: formatClock(qbDhakaIso(date, time), locale) }))}
              />
              <QbSelect
                label={l.duration}
                value={String(exam.duration)}
                onChange={(value) => change({ duration: Number(value) })}
                options={durations.map((value) => ({ value: String(value), label: formatQbDuration(value, l.duration_, digits) }))}
              />
              <QbSelect
                label={l.late}
                value={String(exam.late)}
                onChange={(value) => change({ late: Number(value) })}
                options={settings.lateOptions.map((value) => ({ value: String(value), label: fillText(l.lateOption, { n: n(value) }) }))}
              />
            </div>
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-1 text-sm font-semibold">{l.result}</legend>
              <div role="group" className="flex flex-wrap gap-2">
                {(Object.keys(l.results) as QbExamResultWhen[]).map((key) => (
                  <QbChip key={key} pressed={exam.result === key} onClick={() => change({ result: key })}>
                    {l.results[key]}
                  </QbChip>
                ))}
              </div>
            </fieldset>
            <div className="flex flex-col">
              {settings.showNegative && (
                <QbTick checked={exam.negative} onChange={(negative) => change({ negative })}>
                  {fillText(l.negative, { n: n(settings.negativeMark) })}
                </QbTick>
              )}
              {settings.showShuffle && (
                <QbTick checked={exam.shuffle} onChange={(shuffle) => change({ shuffle })}>
                  {l.shuffle}
                </QbTick>
              )}
              {settings.showScript && (
                <QbTick checked={exam.scriptUpload} onChange={(scriptUpload) => change({ scriptUpload })}>
                  {l.scriptUpload}
                </QbTick>
              )}
            </div>
            <p className="flex items-start gap-2 rounded-[10px] bg-muted px-3 py-2.5 text-sm">
              <InfoIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
              {l.snapshot}
            </p>
            {error && (
              <p role="alert" className="text-sm font-semibold text-destructive">
                {error}
              </p>
            )}
          </div>
          <div className="flex flex-wrap justify-end gap-2 border-t px-5 py-3">
            <Dialog.Close className={cn(outlineButton, "border-border text-foreground")}>{l.cancel}</Dialog.Close>
            <button type="button" onClick={() => save(false)} disabled={pending} className={outlineButton}>
              {l.draft}
            </button>
            <button type="button" onClick={() => save(true)} disabled={pending} className={filledButton}>
              {pending ? l.saving : l.publish}
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
