"use client";

import { useRef, useState, useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import { SearchIcon, SlidersHorizontalIcon } from "lucide-react";
import { focusRing, outlineButton } from "@/components/common/buttons";
import { countQbFilters, qbFiltersToQuery, type QbFilterKey, type QbFilters, type QbSort } from "@/lib/qb-filters";
import { cn } from "@/lib/utils";

type Option = { value: string; label: string };

export type QbFilterOptions = {
  classes: Option[];
  subjects: (Option & { classId: string })[];
  chapters: (Option & { subjectId: string })[];
  topics: (Option & { chapterId: string })[];
  boards: Option[];
  years: Option[];
  difficulties: Option[];
  types: Option[];
  statuses: Option[];
  people: Option[];
  sorts: Option[];
};

export type QbFilterLabels = {
  search: string;
  clear: string;
  all: string;
  toggle: string;
  /** "ফিল্টার, ৩টি চালু" (খোলার button-এর পড়ার নাম, সংখ্যা server-এ বসানো) */
  toggleCount: string;
  sort: string;
  loading: string;
  fields: Record<Exclude<QbFilterKey, "q">, string>;
};

// Q-02-এর filter বার (wireframe Q02-List): খুঁজুন, ১০টা বাছাই, "ফিল্টার মুছুন", সাজান।
// বদলালে URL বদলায় (router.replace, scroll থাকে), server নতুন তালিকা পাঠায়। বিষয় বদলালে অধ্যায়-টপিক খালি, ইত্যাদি।
// খোঁজার ঘর লেখা থামার ৩০০ms পরে (প্রতি অক্ষরে না)। ছোট screen-এ বাছাইগুলো "ফিল্টার" button-এর নিচে ভাঁজ করা।
export function QbFilterBar({
  filters,
  options,
  labels,
  summary,
}: {
  filters: QbFilters;
  options: QbFilterOptions;
  labels: QbFilterLabels;
  /** "১–১০, মোট ২৫টি প্রশ্ন" */
  summary: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [isPending, startTransition] = useTransition();
  const [search, setSearch] = useState(filters.q);
  // URL বাইরে থেকে বদলালে (খালি অবস্থার "ফিল্টার মুছুন" link, পেছনে যাওয়া) খোঁজার ঘরও মেলানো — render-এর সময়, effect-এ না
  const [urlQuery, setUrlQuery] = useState(filters.q);
  if (filters.q !== urlQuery) {
    setUrlQuery(filters.q);
    setSearch(filters.q);
  }
  const [open, setOpen] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const active = countQbFilters(filters);

  const go = (next: QbFilters) => {
    startTransition(() => router.replace(`${pathname}${qbFiltersToQuery(next)}`, { scroll: false }));
  };
  const change = (key: Exclude<QbFilterKey, "q">, value: string) => {
    const next: QbFilters = { ...filters, q: search, [key]: value, page: 1 };
    // উপরের স্তর বদলালে নিচের স্তর খালি (শ্রেণি → বিষয় → অধ্যায় → টপিক)
    if (key === "class") Object.assign(next, { subject: "", chapter: "", topic: "" });
    if (key === "subject") Object.assign(next, { chapter: "", topic: "" });
    if (key === "chapter") next.topic = "";
    go(next);
  };
  const onSearch = (value: string) => {
    setSearch(value);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => go({ ...filters, q: value, page: 1 }), 300);
  };
  const clear = () => {
    clearTimeout(timer.current);
    setSearch("");
    startTransition(() => router.replace(pathname, { scroll: false }));
  };

  const subjects = options.subjects.filter((item) => !filters.class || item.classId === filters.class);
  const chapters = options.chapters.filter((item) => item.subjectId === filters.subject);
  const topics = options.topics.filter((item) => item.chapterId === filters.chapter);
  const selects: { key: Exclude<QbFilterKey, "q">; items: Option[]; disabled?: boolean }[] = [
    { key: "class", items: options.classes },
    { key: "subject", items: subjects },
    { key: "chapter", items: chapters, disabled: !filters.subject },
    { key: "topic", items: topics, disabled: !filters.chapter },
    { key: "board", items: options.boards },
    { key: "year", items: options.years },
    { key: "difficulty", items: options.difficulties },
    { key: "type", items: options.types },
    { key: "status", items: options.statuses },
    { key: "by", items: options.people },
  ];
  const field =
    "min-h-11 w-full min-w-0 rounded-[10px] border border-input bg-background px-3 text-[15px] outline-none focus-visible:border-primary focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary disabled:opacity-50";

  return (
    <div className="flex flex-col gap-3" aria-busy={isPending}>
      <div className="flex flex-wrap items-center gap-2">
        <label className="relative min-w-0 flex-[1_1_260px]">
          <span className="sr-only">{labels.search}</span>
          <SearchIcon aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-[18px] -translate-y-1/2 text-muted-foreground" />
          <input
            type="search"
            value={search}
            onChange={(event) => onSearch(event.target.value)}
            placeholder={labels.search}
            className={cn(field, "pl-10")}
          />
        </label>
        <button
          type="button"
          aria-expanded={open}
          aria-controls="qb-filter-fields"
          aria-label={active > 0 ? labels.toggleCount : undefined}
          onClick={() => setOpen((value) => !value)}
          className={cn(outlineButton, "lg:hidden")}
        >
          <SlidersHorizontalIcon aria-hidden="true" className="size-[18px]" />
          {labels.toggle}
          {active > 0 && (
            <span aria-hidden="true" className="rounded-full bg-primary px-1.5 text-xs text-primary-foreground">
              {active}
            </span>
          )}
        </button>
        {(active > 0 || filters.q) && (
          <button type="button" onClick={clear} className={cn("min-h-11 rounded-[10px] px-3 text-[15px] font-semibold text-primary hover:underline", focusRing)}>
            {labels.clear}
          </button>
        )}
      </div>

      <div id="qb-filter-fields" className={cn("grid-cols-2 gap-x-3 gap-y-2.5 md:grid-cols-3 lg:grid lg:grid-cols-5", open ? "grid" : "hidden")}>
        {selects.map(({ key, items, disabled }) => (
          <label key={key} className="flex min-w-0 flex-col gap-1">
            <span className="text-[13px] font-semibold text-muted-foreground">{labels.fields[key]}</span>
            <select value={filters[key]} disabled={disabled} onChange={(event) => change(key, event.target.value)} className={field}>
              <option value="">{labels.all}</option>
              {items.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t pt-3">
        <p className="text-sm text-muted-foreground" aria-live="polite">
          {isPending ? labels.loading : summary}
        </p>
        <label className="flex items-center gap-2 text-sm">
          <span className="font-semibold text-muted-foreground">{labels.sort}</span>
          <select
            value={filters.sort}
            onChange={(event) => go({ ...filters, q: search, sort: event.target.value as QbSort, page: 1 })}
            className={cn(field, "w-auto")}
          >
            {options.sorts.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </select>
        </label>
      </div>
    </div>
  );
}
