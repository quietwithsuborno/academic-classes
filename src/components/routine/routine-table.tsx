"use client";

import { useId, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { EmptyNote } from "@/components/common/empty-state";

// রুটিনের টেবিল আর "পুরো রুটিন দেখো ↓" (RT-B07)। সারিগুলো server-এ তৈরি (children/past); এখানে শুধু আগের
// ক্লাস খোলা/বন্ধ। চাপলে নতুন page না, একই টেবিলে নিচে আগের (শেষ হওয়া) ক্লাস, নতুনটা আগে; তারপর লেখা "কম দেখো ↑"।
// সামনে কিছু না থাকলে "সামনে কোনো ক্লাস নেই" আর button-এ "আগের ক্লাসগুলো দেখো" (RT-B06)।
export function RoutineTable({
  label,
  header,
  children,
  past,
  hasUpcoming,
  labels,
}: {
  label: string;
  header: ReactNode;
  /** আজ ও সামনের দিনের সারি */
  children: ReactNode;
  /** আগের দিনের সারি; না থাকলে null (button নেই) */
  past: ReactNode | null;
  hasUpcoming: boolean;
  labels: { showAll: string; showLess: string; seePast: string; noUpcoming: string; pastTitle: string };
}) {
  const pastId = useId();
  const [open, setOpen] = useState(false);

  return (
    <div className="flex flex-col gap-4">
      {!hasUpcoming && (
        <EmptyNote>{labels.noUpcoming}</EmptyNote>
      )}
      <div role="table" aria-label={label} className="flex flex-col gap-2.5">
        {hasUpcoming && header}
        {children}
        {past && (
          <div id={pastId} hidden={!open} className="flex flex-col gap-2.5">
            <h2 className="mt-3 border-t pt-4 text-[15px] font-bold text-muted-foreground lg:text-base">{labels.pastTitle}</h2>
            {past}
          </div>
        )}
      </div>
      {past && (
        <button
          type="button"
          aria-expanded={open}
          aria-controls={pastId}
          onClick={() => setOpen((value) => !value)}
          className={cn(
            "flex h-12 items-center justify-center self-center rounded-lg bg-primary px-7 text-base font-bold text-primary-foreground shadow-[0_4px_12px_rgb(0_0_0/0.22)] transition-colors hover:bg-primary/90",
            "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          )}
        >
          {open ? labels.showLess : hasUpcoming ? labels.showAll : labels.seePast}
          <span aria-hidden="true">&nbsp;{open ? "↑" : "↓"}</span>
        </button>
      )}
    </div>
  );
}
