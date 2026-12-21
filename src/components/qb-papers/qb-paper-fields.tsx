"use client";

import type { ReactNode } from "react";
import { ChevronDownIcon } from "lucide-react";
import { focusRing } from "@/components/common/buttons";
import { cn } from "@/lib/utils";

// Q-07-এর ছোট ঘর (নিয়মের পাতা আর অনলাইন পরীক্ষার dialog দুই জায়গায়): select, টিক, chip।

export const qbInputClass = cn(
  "h-11 w-full min-w-0 rounded-[10px] border border-input bg-background px-3 text-[15px] outline-none focus-visible:border-primary",
  focusRing,
  "focus-visible:outline-offset-1"
);

export function QbSelect({
  label,
  value,
  onChange,
  options,
  className,
  hideLabel = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
  className?: string;
  /** লেখা শুধু screen reader-এর (সারির ভেতরের ছোট ঘর) */
  hideLabel?: boolean;
}) {
  return (
    <label className={cn("flex min-w-0 flex-col gap-1.5 text-sm font-semibold", className)}>
      <span className={cn(hideLabel && "sr-only")}>{label}</span>
      <span className="relative">
        <select
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className={cn(qbInputClass, "appearance-none pr-9 font-normal")}
        >
          {options.map((item) => (
            <option key={item.value} value={item.value}>
              {item.label}
            </option>
          ))}
        </select>
        <ChevronDownIcon aria-hidden="true" className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted-foreground" />
      </span>
    </label>
  );
}

export function QbTick({
  checked,
  onChange,
  children,
  className,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label className={cn("flex min-h-11 cursor-pointer items-center gap-3 text-[15px]", className)}>
      <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} className="size-5 shrink-0 accent-primary" />
      <span className="min-w-0">{children}</span>
    </label>
  );
}

/** চাপলে চালু/বন্ধ chip (অধ্যায়, টপিক, ফল কখন) */
export function QbChip({ pressed, onClick, children }: { pressed: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={cn(
        "min-h-11 rounded-full border px-4 text-[15px] transition-colors motion-reduce:transition-none",
        pressed ? "border-foreground bg-foreground font-semibold text-background" : "bg-card hover:bg-muted",
        focusRing
      )}
    >
      {children}
    </button>
  );
}
