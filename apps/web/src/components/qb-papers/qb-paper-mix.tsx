"use client";

import { useRef } from "react";
import { focusRing } from "@/components/common/buttons";
import type { QbPaperRules } from "@/lib/types";
import { cn } from "@/lib/utils";
import { fillText, toDigits } from "./qb-paper-format";

export type QbPaperMixLabels = {
  title: string;
  easy: string;
  medium: string;
  hard: string;
  /** "সহজ আর মধ্যমের সীমা" */
  firstThumb: string;
  secondThumb: string;
  /** "{level} {n}%" */
  part: string;
};

type Mix = QbPaperRules["mix"];
const STEP = 5;

// কঠিনতার ভাগ (wireframe Q07-Rules): তিন রঙের বার, মাঝের দুটো দাগ টেনে বদলানো যায়।
// - দাগ দুটো role="slider": Tab দিয়ে ধরা, ←/→ দিয়ে ৫% করে (keyboard-এ টানার বিকল্প)।
// - টানার সময় setState শুধু মান ৫%-এর ধাপ পার হলে (প্রতি frame-এ না, D-39)।
export function QbPaperMix({ mix, onChange, labels, digits }: { mix: Mix; onChange: (mix: Mix) => void; labels: QbPaperMixLabels; digits: string }) {
  const bar = useRef<HTMLDivElement>(null);
  const first = mix.easy;
  const second = mix.easy + mix.medium;

  const set = (which: 0 | 1, raw: number) => {
    const value = Math.max(0, Math.min(100, Math.round(raw / STEP) * STEP));
    const a = which === 0 ? Math.min(value, second) : first;
    const b = which === 1 ? Math.max(value, first) : second;
    if (a === first && b === second) return;
    onChange({ easy: a, medium: b - a, hard: 100 - b });
  };

  const thumb = (which: 0 | 1) => {
    const value = which === 0 ? first : second;
    return (
      <span
        role="slider"
        tabIndex={0}
        aria-label={which === 0 ? labels.firstThumb : labels.secondThumb}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={value}
        aria-valuetext={`${toDigits(value, digits)}%`}
        onKeyDown={(event) => {
          if (event.key === "ArrowLeft" || event.key === "ArrowDown") set(which, value - STEP);
          else if (event.key === "ArrowRight" || event.key === "ArrowUp") set(which, value + STEP);
          else return;
          event.preventDefault();
        }}
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerMove={(event) => {
          if (!event.currentTarget.hasPointerCapture(event.pointerId) || !bar.current) return;
          const rect = bar.current.getBoundingClientRect();
          set(which, ((event.clientX - rect.left) / rect.width) * 100);
        }}
        style={{ left: `${value}%` }}
        className={cn(
          "absolute top-1/2 z-10 flex h-11 w-7 -translate-x-1/2 -translate-y-1/2 cursor-ew-resize touch-none items-center justify-center rounded-md",
          focusRing
        )}
      >
        <span aria-hidden="true" className="h-8 w-1.5 rounded-full bg-foreground shadow ring-2 ring-background" />
      </span>
    );
  };

  const parts: { key: keyof Mix; label: string; className: string }[] = [
    { key: "easy", label: labels.easy, className: "bg-success/25" },
    { key: "medium", label: labels.medium, className: "bg-primary/20" },
    { key: "hard", label: labels.hard, className: "bg-destructive/25" },
  ];

  return (
    <div className="flex flex-col gap-2">
      <span className="text-sm font-semibold">{labels.title}</span>
      <div ref={bar} className="relative flex h-11 overflow-visible rounded-[10px] border bg-muted text-[13px] font-semibold">
        {parts.map((part, index) => (
          <span
            key={part.key}
            style={{ width: `${mix[part.key]}%` }}
            className={cn(
              "flex min-w-0 items-center justify-center overflow-hidden whitespace-nowrap",
              part.className,
              index === 0 && "rounded-l-[9px]",
              index === 2 && "rounded-r-[9px]"
            )}
          >
            {mix[part.key] >= 15 && fillText(labels.part, { level: part.label, n: toDigits(mix[part.key], digits) })}
          </span>
        ))}
        {thumb(0)}
        {thumb(1)}
      </div>
      {/* ছোট ভাগের লেখা বারে ধরে না, তাই নিচে সবসময় তিনটা */}
      <p className="flex flex-wrap gap-x-4 text-[13px] text-muted-foreground">
        {parts.map((part) => (
          <span key={part.key}>{fillText(labels.part, { level: part.label, n: toDigits(mix[part.key], digits) })}</span>
        ))}
      </p>
    </div>
  );
}
