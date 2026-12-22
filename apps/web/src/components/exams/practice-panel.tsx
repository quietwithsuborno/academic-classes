"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { EmptyNote } from "@/components/common/empty-state";
import { LoadMoreButton } from "@/components/portal/load-more-button";
import { filledButton, outlineButton } from "@/components/common/buttons";
import { formatNumber } from "@/lib/format";
import type { Locale } from "@/lib/types";
import type { BankSubject, PracticeItem, SelfPracticeItem } from "./exam-data";
import { SelfPracticeForm, type SelfPracticeLabels } from "./self-practice-form";

export type PracticeLabels = {
  pending: string;
  start: string;
  done: string;
  doneHint: string;
  best: string;
  again: string;
  self: string;
  got: string;
  more: string;
  empty: string;
  form: SelfPracticeLabels;
};

function Row({ title, meta, action }: { title: string; meta: ReactNode; action: ReactNode }) {
  return (
    <li className="flex flex-col gap-2.5 border-t px-4 py-3 first:border-t-0 md:flex-row md:items-center md:gap-4">
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <h3 className="text-base leading-snug font-semibold">{title}</h3>
        <p className="flex flex-wrap gap-x-3 gap-y-1 text-[13px] text-muted-foreground">{meta}</p>
      </div>
      <div className="md:w-[150px] md:shrink-0">{action}</div>
    </li>
  );
}

// প্র্যাকটিস tab-এর চার অংশ (EX-B05): বাকি (ঘুরন্ত border), নিজে প্র্যাকটিস করো, দেওয়া প্র্যাকটিস, নিজে করা প্র্যাকটিস।
export function PracticePanel({
  exams,
  selfPractices,
  subjects,
  pageSize,
  labels,
  locale,
}: {
  exams: PracticeItem[];
  selfPractices: SelfPracticeItem[];
  subjects: BankSubject[];
  pageSize: number;
  labels: PracticeLabels;
  locale: Locale;
}) {
  const [doneLimit, setDoneLimit] = useState(pageSize);
  const [selfLimit, setSelfLimit] = useState(pageSize);
  const pending = exams.filter((exam) => exam.bestText === null);
  const done = exams.filter((exam) => exam.bestText !== null);
  const shownDone = done.slice(0, doneLimit);
  const chapters = [...new Set(shownDone.map((exam) => exam.chapterKey))];

  return (
    <div className="flex flex-col gap-3.5">
      {pending.length > 0 && (
        // ঘুরন্ত border: Dashboard-এর "বাকি" card-এর মতোই (D-137)
        <section aria-labelledby="practice-pending" className="relative isolate overflow-hidden rounded-[10px] bg-primary p-[2px]">
          <span
            aria-hidden="true"
            className="absolute top-1/2 left-1/2 -z-10 aspect-square w-[160%] -translate-1/2 animate-border-spin bg-[conic-gradient(var(--primary)_0deg_70deg,var(--border)_70deg_360deg)] motion-reduce:hidden"
          />
          <div className="rounded-[8px] bg-card">
            <h2 id="practice-pending" className="flex items-center gap-2 border-b px-4 py-3 text-[17px] font-bold">
              {labels.pending}
              <span className="rounded-full bg-primary px-2 text-[13px] text-primary-foreground">
                {formatNumber(pending.length, locale)}
              </span>
            </h2>
            <ul>
              {pending.map((exam) => (
                <Row
                  key={exam.id}
                  title={exam.pendingTitle}
                  meta={exam.pendingMeta}
                  action={
                    <Link href={exam.href} aria-label={`${labels.start}: ${exam.pendingTitle}`} className={filledButton}>
                      {labels.start}
                    </Link>
                  }
                />
              ))}
            </ul>
          </div>
        </section>
      )}

      {subjects.length > 0 && <SelfPracticeForm subjects={subjects} labels={labels.form} locale={locale} />}

      {exams.length === 0 && <EmptyNote>{labels.empty}</EmptyNote>}

      {done.length > 0 && (
        <section aria-labelledby="practice-done" className="mt-2 flex flex-col gap-3.5">
          <div>
            <h2 id="practice-done" className="text-lg font-bold">
              {labels.done}
            </h2>
            <p className="text-sm text-muted-foreground">{labels.doneHint}</p>
          </div>
          {chapters.map((chapter) => {
            const rows = shownDone.filter((exam) => exam.chapterKey === chapter);
            return (
              <div key={chapter} className="overflow-hidden rounded-[10px] border bg-card">
                <p className="border-b bg-muted px-4 py-3 text-base font-bold">{rows[0].chapterHeading}</p>
                <ul>
                  {rows.map((exam) => (
                    <Row
                      key={exam.id}
                      title={exam.lectureText}
                      meta={
                        <>
                          <span>{exam.meta}</span>
                          <span>
                            {labels.best} <b className="text-foreground">{exam.bestText}</b>
                          </span>
                        </>
                      }
                      action={
                        <Link href={exam.href} aria-label={`${labels.again}: ${exam.lectureText}`} className={outlineButton}>
                          {labels.again}
                        </Link>
                      }
                    />
                  ))}
                </ul>
              </div>
            );
          })}
          {done.length > doneLimit && (
            <LoadMoreButton label={labels.more} onClick={() => setDoneLimit((limit) => limit + pageSize * 2)} />
          )}
        </section>
      )}

      {selfPractices.length > 0 && (
        <section aria-labelledby="practice-self" className="mt-3 flex flex-col gap-3.5">
          <h2 id="practice-self" className="text-lg font-bold">
            {labels.self}
          </h2>
          <ul className="rounded-[10px] border bg-card">
            {selfPractices.slice(0, selfLimit).map((item) => (
              <Row
                key={item.id}
                title={item.title}
                meta={
                  <>
                    <span>{item.meta}</span>
                    <span>{item.date}</span>
                    {item.scoreText && (
                      <span>
                        {labels.got} <b className="text-foreground">{item.scoreText}</b>
                      </span>
                    )}
                  </>
                }
                action={
                  <Link href={item.href} aria-label={`${labels.again}: ${item.title}`} className={outlineButton}>
                    {labels.again}
                  </Link>
                }
              />
            ))}
          </ul>
          {selfPractices.length > selfLimit && (
            <LoadMoreButton label={labels.more} onClick={() => setSelfLimit((limit) => limit + pageSize * 2)} />
          )}
        </section>
      )}
    </div>
  );
}
