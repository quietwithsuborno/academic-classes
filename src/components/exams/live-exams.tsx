"use client";

import Link from "next/link";
import { ClockIcon, TimerIcon } from "lucide-react";
import { LoadMoreButton } from "@/components/portal/load-more-button";
import { disabledButton, filledButton, outlineButton } from "@/components/common/buttons";
import { fillText } from "@/lib/fill-text";
import { formatNumber } from "@/lib/format";
import type { Locale } from "@/lib/types";
import { cn } from "@/lib/utils";
import type { LiveExamItem } from "./exam-data";

export type LiveExamLabels = {
  live: string;
  minutesLeft: string;
  hoursLeft: string;
  take: string;
  submitted: string;
  mcqResult: string;
  seeResult: string;
};

function Facts({ facts }: { facts: string[] }) {
  return (
    <ul className="flex flex-wrap gap-x-3.5 gap-y-1 text-sm text-muted-foreground">
      {facts.map((fact) => (
        <li key={fact}>{fact}</li>
      ))}
    </ul>
  );
}

function FormatTag({ children }: { children: string }) {
  return (
    <span className="rounded bg-muted px-2 py-0.5 text-xs font-medium whitespace-nowrap text-muted-foreground">
      {children}
    </span>
  );
}

/** "শেষ হতে ৪২ মিনিট বাকি" / "শেষ হতে ১ ঘণ্টা ৫ মিনিট বাকি" */
function timeLeft(ms: number, labels: LiveExamLabels, locale: Locale) {
  const minutes = Math.max(1, Math.ceil(ms / 60_000));
  const values = {
    hours: formatNumber(Math.floor(minutes / 60), locale),
    minutes: formatNumber(minutes < 60 ? minutes : minutes % 60, locale),
  };
  return fillText(minutes < 60 ? labels.minutesLeft : labels.hoursLeft, values);
}

// লাইভ tab-এর card (EX-B03): চলছে → মোটা border, সময় বাকি, "পরীক্ষা দাও"; জমা দেওয়ার পর → কখন, রেজাল্ট, ধূসর button।
export function LiveExamCard({
  exam,
  now,
  labels,
  locale,
}: {
  exam: LiveExamItem;
  now: number;
  labels: LiveExamLabels;
  locale: Locale;
}) {
  const { submitted } = exam;
  return (
    <article className={cn("flex flex-col gap-2.5 rounded-[10px] bg-card p-4", submitted ? "border" : "border-2 border-primary")}>
      <div className="flex flex-wrap items-center gap-1.5 text-sm text-muted-foreground">
        <span className="flex items-center gap-1.5 rounded bg-primary px-2 py-0.5 text-xs font-bold text-primary-foreground">
          <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
          {labels.live}
        </span>
        <FormatTag>{exam.formatLabel}</FormatTag>
        <span>{exam.windowText}</span>
      </div>
      <h2 className="text-lg leading-snug font-bold">{exam.title}</h2>
      <Facts facts={exam.facts} />
      <p className={cn("flex items-center gap-2 text-[15px]", !submitted && "font-semibold")}>
        {submitted ? (
          <ClockIcon aria-hidden="true" className="size-[18px] shrink-0" />
        ) : (
          <TimerIcon aria-hidden="true" className="size-[18px] shrink-0 text-primary" />
        )}
        {submitted ? submitted.text : timeLeft(exam.endsAt - now, labels, locale)}
      </p>
      {submitted && (submitted.mcqScore || submitted.cqNote) && (
        <div className="flex flex-col gap-2 rounded-[10px] bg-muted px-3.5 py-3">
          {submitted.mcqScore && (
            <p className="flex flex-wrap items-center gap-3 text-sm font-semibold">
              {labels.mcqResult}
              <span className="rounded-md bg-primary px-3 py-1 text-[17px] font-bold text-primary-foreground">
                {submitted.mcqScore}
              </span>
            </p>
          )}
          {submitted.cqNote && <p className="text-sm text-muted-foreground">{submitted.cqNote}</p>}
        </div>
      )}
      <div className="flex flex-col gap-2 md:flex-row [&>*]:w-full md:[&>*]:w-[260px]">
        {!submitted && (
          <Link href={exam.href} aria-label={`${labels.take}: ${exam.title}`} className={filledButton}>
            {labels.take}
          </Link>
        )}
        {submitted?.resultHref && (
          <Link href={submitted.resultHref} className={outlineButton}>
            {labels.seeResult}
          </Link>
        )}
        {submitted && <span className={disabledButton}>{labels.submitted}</span>}
      </div>
    </article>
  );
}

export type UpcomingLabels = { more: string };

// আসন্ন tab (EX-B04): দিন ধরে, প্রথমে `dayLimit` দিন। Button বা "শুরু হলে…" লেখা নেই (developer, D-203); window শুরু
// হলে পরীক্ষা নিজে থেকে আসন্ন থেকে সরে লাইভ tab-এ যায় (`useNow`, ১০ সেকেন্ড পরপর), সেখানে "পরীক্ষা দাও"।
export function UpcomingExams({
  exams,
  dayLimit,
  onMore,
  labels,
}: {
  exams: LiveExamItem[];
  dayLimit: number;
  onMore: () => void;
  labels: UpcomingLabels;
}) {
  const days = [...new Set(exams.map((exam) => exam.dayKey))];
  return (
    <div className="flex flex-col gap-5">
      {days.slice(0, dayLimit).map((day) => {
        const dayExams = exams.filter((exam) => exam.dayKey === day);
        return (
          <section key={day} aria-labelledby={`day-${day}`} className="flex flex-col gap-2">
            <h2 id={`day-${day}`} className="text-base font-bold">
              {dayExams[0].dayHeading}
            </h2>
            <ul className="flex flex-col gap-2">
              {dayExams.map((exam) => (
                <li
                  key={exam.id}
                  className="grid gap-1.5 rounded-[10px] border bg-card p-4 md:grid-cols-[160px_minmax(0,1fr)] md:items-center md:gap-x-5 xl:grid-cols-[170px_minmax(0,1fr)]"
                >
                  <span className="text-[15px] font-semibold">{exam.windowText}</span>
                  <div className="flex min-w-0 flex-col gap-1.5">
                    <h3 className="flex flex-wrap items-center gap-2 text-[17px] leading-snug font-bold">
                      {exam.title}
                      <FormatTag>{exam.formatLabel}</FormatTag>
                    </h3>
                    <Facts facts={exam.facts} />
                  </div>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
      {days.length > dayLimit && <LoadMoreButton label={labels.more} onClick={onMore} />}
    </div>
  );
}
