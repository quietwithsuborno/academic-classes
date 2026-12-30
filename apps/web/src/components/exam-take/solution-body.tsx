"use client";

import { type ReactNode, useState } from "react";
import { focusRing } from "@/components/purchase/purchase-parts";
import { cn } from "@/lib/utils";
import { EmptyNote } from "@/components/common/empty-state";

// D-08 সমাধানের বদলানো অংশ (XM-B16): MCQ-তে filter (সব, সঠিক, ভুল, উত্তর দাওনি), MCQ + CQ হলে দুই tab।
// প্রশ্নের card server-এ বানানো (`node`); এখানে শুধু কোনটা দেখাবে।

export type SolutionStatus = "correct" | "wrong" | "skipped";

type Props = {
  mcq: {
    /** "সব · ২৫" ইত্যাদি; admin filter বন্ধ রাখলে null */
    filters: { key: "all" | SolutionStatus; label: string }[] | null;
    filterLabel: string;
    items: { id: string; status: SolutionStatus; node: ReactNode }[];
    empty: string;
  } | null;
  cq: ReactNode | null;
  tabs: { label: string; mcq: string; cq: string };
};

export function SolutionBody({ mcq, cq, tabs }: Props) {
  const [tab, setTab] = useState<"mcq" | "cq">(mcq ? "mcq" : "cq");
  const [filter, setFilter] = useState<"all" | SolutionStatus>("all");
  const both = Boolean(mcq && cq);
  const shown = mcq?.items.filter((item) => filter === "all" || item.status === filter) ?? [];

  return (
    <>
      {both && (
        <div role="tablist" aria-label={tabs.label} className="-mx-4 flex border-b px-4 md:mx-0 md:px-0">
          {(
            [
              ["mcq", tabs.mcq],
              ["cq", tabs.cq],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              id={`solution-tab-${key}`}
              aria-selected={tab === key}
              aria-controls={`solution-panel-${key}`}
              onClick={() => setTab(key)}
              className={cn(
                "-mb-px flex min-h-12 flex-1 items-center justify-center border-b-[3px] px-3 text-base transition-colors motion-reduce:transition-none md:flex-none md:px-[18px]",
                tab === key ? "border-primary font-bold text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
                focusRing
              )}
            >
              {label}
            </button>
          ))}
        </div>
      )}

      {mcq && tab === "mcq" && (
        <div
          id="solution-panel-mcq"
          role={both ? "tabpanel" : undefined}
          aria-labelledby={both ? "solution-tab-mcq" : undefined}
          className="flex flex-col gap-3.5 md:gap-4"
        >
          {mcq.filters && (
            <div role="group" aria-label={mcq.filterLabel} className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-0.5 md:mx-0 md:flex-wrap md:px-0">
              {mcq.filters.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  aria-pressed={filter === item.key}
                  onClick={() => setFilter(item.key)}
                  className={cn(
                    "flex min-h-11 shrink-0 items-center rounded-full border-[1.5px] px-4 text-[15px] whitespace-nowrap transition-colors motion-reduce:transition-none",
                    filter === item.key ? "border-primary bg-primary font-semibold text-primary-foreground" : "bg-card hover:border-primary",
                    focusRing
                  )}
                >
                  {item.label}
                </button>
              ))}
            </div>
          )}
          {shown.length > 0 ? (
            <ol className="flex flex-col gap-3 md:gap-4">
              {shown.map((item) => (
                <li key={item.id}>{item.node}</li>
              ))}
            </ol>
          ) : (
            <EmptyNote>{mcq.empty}</EmptyNote>
          )}
        </div>
      )}

      {cq && tab === "cq" && (
        <div id="solution-panel-cq" role={both ? "tabpanel" : undefined} aria-labelledby={both ? "solution-tab-cq" : undefined}>
          {cq}
        </div>
      )}
    </>
  );
}
