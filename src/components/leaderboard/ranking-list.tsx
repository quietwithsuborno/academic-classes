"use client";

import { useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

export type RankingRow = {
  id: string;
  rankText: string;
  /** প্রথম ৩ জন: মেধাক্রম গাঢ় বৃত্তে */
  isTop: boolean;
  name: string;
  /** ছবি না থাকলে নামের প্রথম অক্ষর (LB-B07) */
  initial: string;
  isMe: boolean;
  /** Desktop-এ নামের পরের কলামগুলো */
  cells: string[];
  /** Mobile-এ নামের নিচে */
  sub: string;
  /** Mobile-এ ডানে */
  value: string;
};

export type RankingLabels = { table: string; more: string };

const FIRST_COUNT = 6;
/** নিজের সারি প্রথম এতজনের মধ্যে থাকলে মাঝে "⋯" ছাড়া একটানা */
const CONTINUOUS_COUNT = 8;
const MORE_COUNT = 20;

function Circle({ row, className }: { row: RankingRow; className: string }) {
  return (
    <span
      className={cn(
        "flex shrink-0 items-center justify-center rounded-full text-[15px] font-bold",
        row.isTop ? "bg-primary text-primary-foreground" : "border-[1.5px] border-input bg-card",
        className
      )}
    >
      {row.rankText}
    </span>
  );
}

function Avatar({ row, className }: { row: RankingRow; className: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex shrink-0 items-center justify-center rounded-full text-[13px] font-bold text-secondary-foreground",
        row.isMe ? "bg-card" : "bg-secondary",
        className
      )}
    >
      {row.initial}
    </span>
  );
}

// নিজের সারি: গোলাপি border, হালকা গোলাপি পটভূমি, বাঁ দিকে মোটা গোলাপি দাগ (D-215)
const meClass =
  "relative rounded-[10px] border-[1.5px] border-primary bg-accent shadow-[inset_4px_0_0_var(--color-primary),0_6px_18px_rgb(0_0_0/0.12)] dark:shadow-[inset_4px_0_0_var(--color-primary),0_6px_18px_rgb(0_0_0/0.45)]";

/** "তালিকায় নিজেকে দেখো" চাপলে এই দাগ জ্বলে-নেভে (`findMe`, opacity-র animation) */
function MeFlash() {
  return (
    <span
      aria-hidden="true"
      data-me-flash=""
      className="pointer-events-none absolute -inset-[3px] rounded-[13px] opacity-0 ring-[3px] ring-primary/60"
    />
  );
}

const gridClass = (cellCount: number) =>
  cn(
    "grid gap-3 px-4 xl:gap-4",
    cellCount === 3
      ? "grid-cols-[72px_minmax(0,1fr)_104px_88px_56px] xl:grid-cols-[90px_minmax(0,1fr)_160px_160px_120px]"
      : "grid-cols-[72px_minmax(0,1fr)_110px_110px] xl:grid-cols-[90px_minmax(0,1fr)_180px_180px]"
  );

// মেধাক্রমের তালিকা (LB-B06): প্রথম কয়েকজন, "⋯", নিজের সারি ও তার পরের জন; "আরো দেখো" উপরের অংশে পরের ২০ জন যোগ
// করে, নিজের সারিতে পৌঁছালে একটানা। Tablet/desktop-এ টেবিল, mobile-এ তালিকা — দুটো আলাদা, CSS-এ একটা দেখানো (D-149)।
// `pinned` ("তোমার অবস্থান") আর টেবিলের শিরোনামের সারি scroll করলে উপরে আটকে থাকে, নিচের সারিগুলো scroll হয় (developer,
// D-216)। আটকে থাকা শিরোনাম চোখের জন্য (aria-hidden); screen reader-এর জন্য টেবিলের ভেতরে আসল শিরোনাম, sr-only।
export function RankingList({
  rows,
  columns,
  labels,
  pinned,
}: {
  rows: RankingRow[];
  columns: string[];
  labels: RankingLabels;
  pinned: ReactNode;
}) {
  const [extra, setExtra] = useState(0);

  const meIndex = rows.findIndex((row) => row.isMe);
  const base = meIndex < CONTINUOUS_COUNT ? CONTINUOUS_COUNT : FIRST_COUNT;
  const count = base + extra;
  const hasGap = meIndex > count;
  const top = rows.slice(0, hasGap || meIndex < 0 ? count : Math.max(count, meIndex + 2));
  const around = hasGap ? rows.slice(meIndex, meIndex + 2) : [];
  const hasMore = top.length < rows.length;
  const cellCount = columns.length - 2;

  const tableRow = (row: RankingRow) => (
    <div
      key={row.id}
      role="row"
      aria-current={row.isMe || undefined}
      data-me-row={row.isMe ? "" : undefined}
      className={cn(gridClass(cellCount), "items-center py-2.5", row.isMe ? meClass : "border-b border-border/60")}
    >
      {row.isMe && <MeFlash />}
      <span role="cell">
        <Circle row={row} className="size-[38px]" />
      </span>
      <span role="cell" className={cn("flex min-w-0 items-center gap-3 text-base", row.isMe ? "font-bold" : "font-medium")}>
        <Avatar row={row} className="size-9" />
        <span className="min-w-0 break-words">{row.name}</span>
      </span>
      {row.cells.map((cell, index) => (
        <span key={columns[index + 2]} role="cell" className={cn("text-base", cell === row.value ? "font-bold" : "font-medium")}>
          {cell}
        </span>
      ))}
    </div>
  );

  const listRow = (row: RankingRow) => (
    <li
      key={row.id}
      aria-current={row.isMe || undefined}
      data-me-row={row.isMe ? "" : undefined}
      className={cn("flex items-center gap-2.5 px-2.5 py-2", row.isMe ? meClass : "border-b border-border/60")}
    >
      {row.isMe && <MeFlash />}
      <Circle row={row} className="size-[34px]" />
      <Avatar row={row} className="size-8" />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className={cn("text-[15px] break-words", row.isMe ? "font-bold" : "font-semibold")}>{row.name}</span>
        <span className="text-xs text-muted-foreground">{row.sub}</span>
      </span>
      <span className="shrink-0 text-base font-bold">{row.value}</span>
    </li>
  );

  const gapClass = "text-center text-lg tracking-[4px] text-muted-foreground";

  return (
    <div className="flex flex-col gap-3 lg:gap-[18px]">
      {/* উপরের portal bar-এর ঠিক নিচে আটকে থাকে (bar: mobile/tablet ৬৫px, desktop ৭৪px) */}
      <div className="sticky top-[65px] z-20 -mt-2 flex flex-col gap-3 bg-background pt-2 lg:top-[74px] lg:gap-[18px]">
        {pinned}
        <div
          aria-hidden="true"
          className={cn(gridClass(cellCount), "hidden border-b pb-2 text-[13px] font-semibold text-muted-foreground md:grid")}
        >
          {columns.map((column) => (
            <span key={column}>{column}</span>
          ))}
        </div>
      </div>
      <div role="table" aria-label={labels.table} className="hidden flex-col gap-1 md:flex">
        <div role="row" className="sr-only">
          {columns.map((column) => (
            <span key={column} role="columnheader">
              {column}
            </span>
          ))}
        </div>
        {top.map(tableRow)}
        {hasGap && (
          <div aria-hidden="true" className={gapClass}>
            ⋯
          </div>
        )}
        {around.map(tableRow)}
      </div>

      <ol aria-label={labels.table} className="flex flex-col gap-1 md:hidden">
        {top.map(listRow)}
        {hasGap && (
          <li aria-hidden="true" className={gapClass}>
            ⋯
          </li>
        )}
        {around.map(listRow)}
      </ol>

      {hasMore && (
        <button
          type="button"
          onClick={() => setExtra(top.length + MORE_COUNT - base)}
          className="flex h-11 w-full items-center justify-center rounded-lg border-[1.5px] border-primary bg-background px-3.5 text-[15px] font-semibold text-primary transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary md:w-[220px] md:self-center"
        >
          {labels.more}
        </button>
      )}
    </div>
  );
}
