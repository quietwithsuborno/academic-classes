"use client";

import { useId, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { filledButtonLg, focusRing } from "@/components/common/buttons";
import { EmptyNote } from "@/components/common/empty-state";

/** সপ্তাহের সারির এক দিন (D-240) */
export type WeekDay = {
  key: string;
  /** "সোম" */
  weekday: string;
  /** "১৬" */
  date: string;
  /** "সোমবার, ১৬ ডিসেম্বর, ২টা ক্লাস বা পরীক্ষা" */
  label: string;
  count: number;
  /** সেই দিনের সব সারি, শেষ হওয়াগুলোও; কিছু না থাকলে null */
  rows: ReactNode | null;
};

// রুটিনের টেবিল আর "পুরো রুটিন দেখো ↓" (RT-B07)। সারিগুলো server-এ তৈরি (children/past); এখানে শুধু আগের
// ক্লাস খোলা/বন্ধ। চাপলে নতুন page না, একই টেবিলে নিচে আগের (শেষ হওয়া) ক্লাস, নতুনটা আগে; তারপর লেখা "কম দেখো ↑"।
// উপরে সপ্তাহের ৭ দিন (D-240): একটা চাপলে শুধু সেই দিন, আবার চাপলে পুরো তালিকা। যে দিনে ক্লাস আছে তার নিচে বিন্দু।
// সামনে কিছু না থাকলে "সামনে কোনো ক্লাস নেই" আর button-এ "আগের ক্লাসগুলো দেখো" (RT-B06)।
export function RoutineTable({
  label,
  header,
  children,
  past,
  hasUpcoming,
  week,
  labels,
}: {
  label: string;
  header: ReactNode;
  /** আজ ও সামনের দিনের সারি */
  children: ReactNode;
  /** আগের দিনের সারি; না থাকলে null (button নেই) */
  past: ReactNode | null;
  hasUpcoming: boolean;
  /** আজ থেকে ৭ দিন; admin বন্ধ রাখলে null */
  week: WeekDay[] | null;
  labels: { showAll: string; showLess: string; seePast: string; noUpcoming: string; pastTitle: string; week: string; emptyDay: string; allDays: string };
}) {
  const pastId = useId();
  const [open, setOpen] = useState(false);
  const [dayKey, setDayKey] = useState<string | null>(null);
  const day = week?.find((item) => item.key === dayKey) ?? null;

  return (
    <div className="flex flex-col gap-4">
      {week && (
        <div role="group" aria-label={labels.week} className="grid grid-cols-7 gap-1 md:gap-2">
          {week.map((item) => {
            const active = item.key === dayKey;
            return (
              <button
                key={item.key}
                type="button"
                aria-pressed={active}
                aria-label={item.label}
                onClick={() => setDayKey(active ? null : item.key)}
                className={cn(
                  "flex min-h-16 min-w-0 flex-col items-center justify-center rounded-[10px] border-[1.5px] px-0.5 py-1.5 leading-tight transition-colors motion-reduce:transition-none",
                  focusRing,
                  active ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:border-primary"
                )}
              >
                <span className={cn("text-[12px] md:text-sm", !active && "text-muted-foreground")}>{item.weekday}</span>
                <span className="text-lg font-bold">{item.date}</span>
                <span
                  aria-hidden="true"
                  className={cn("size-1.5 rounded-full", item.count > 0 ? (active ? "bg-primary-foreground" : "bg-primary") : "bg-transparent")}
                />
              </button>
            );
          })}
        </div>
      )}
      {day ? !day.rows && <EmptyNote>{labels.emptyDay}</EmptyNote> : !hasUpcoming && <EmptyNote>{labels.noUpcoming}</EmptyNote>}
      <div role="table" aria-label={label} className="flex flex-col gap-2.5">
        {(day ? day.rows !== null : hasUpcoming) && header}
        {day ? day.rows : children}
        {past && !day && (
          <div id={pastId} hidden={!open} className="flex flex-col gap-2.5">
            <h2 className="mt-3 border-t pt-4 text-[15px] font-bold text-muted-foreground lg:text-base">{labels.pastTitle}</h2>
            {past}
          </div>
        )}
      </div>
      {day && (
        <button type="button" onClick={() => setDayKey(null)} className={cn(filledButtonLg, "self-center px-7")}>
          {labels.allDays}
        </button>
      )}
      {past && !day && (
        <button
          type="button"
          aria-expanded={open}
          aria-controls={pastId}
          onClick={() => setOpen((value) => !value)}
          className={cn(filledButtonLg, "self-center px-7")}
        >
          {open ? labels.showLess : hasUpcoming ? labels.showAll : labels.seePast}
          <span aria-hidden="true">&nbsp;{open ? "↑" : "↓"}</span>
        </button>
      )}
    </div>
  );
}
