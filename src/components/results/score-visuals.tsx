import { cn } from "@/lib/utils";

// মার্কশিটের ছোট ছবি (D-238)। সব সংখ্যা পাশে লেখাতেও আছে, তাই এগুলো screen reader-এ নেই। PDF-এও রং থাকে
// (`print-color-adjust`)।

const SIZE = 96;
const STROKE = 10;
const RADIUS = (SIZE - STROKE) / 2;
const LENGTH = 2 * Math.PI * RADIUS;

/** নম্বরের গোল চাকা, মাঝে % */
export function ScoreRing({ percent, text }: { percent: number; text: string }) {
  const value = Math.min(100, Math.max(0, percent));
  return (
    <span aria-hidden="true" className="relative grid size-24 shrink-0 place-items-center [print-color-adjust:exact]">
      <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="absolute inset-0 size-full -rotate-90">
        <circle cx={SIZE / 2} cy={SIZE / 2} r={RADIUS} fill="none" strokeWidth={STROKE} className="stroke-muted dark:stroke-white/12" />
        {value > 0 && (
          <circle
            cx={SIZE / 2}
            cy={SIZE / 2}
            r={RADIUS}
            fill="none"
            strokeWidth={STROKE}
            strokeLinecap="round"
            strokeDasharray={`${(LENGTH * value) / 100} ${LENGTH}`}
            className="stroke-primary"
          />
        )}
      </svg>
      <span className="text-xl font-bold">{text}</span>
    </span>
  );
}

export type AnswerPart = { key: "correct" | "wrong" | "skipped"; count: number; label: string };

const partColor: Record<AnswerPart["key"], string> = {
  correct: "bg-success",
  wrong: "bg-destructive",
  skipped: "bg-input",
};

/** সঠিক / ভুল / উত্তর দাওনি: সংখ্যা অনুযায়ী ভাগ করা দাগ, নিচে রঙের নাম */
export function AnswerBar({ parts }: { parts: AnswerPart[] }) {
  const shown = parts.filter((part) => part.count > 0);
  return (
    <div aria-hidden="true" className="mb-3 flex flex-col gap-2 [print-color-adjust:exact]">
      <span className="flex h-3 gap-0.5">
        {shown.map((part) => (
          <span
            key={part.key}
            style={{ flexGrow: part.count }}
            className={cn("basis-0 first:rounded-l-full last:rounded-r-full", partColor[part.key])}
          />
        ))}
      </span>
      <span className="flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-muted-foreground">
        {shown.map((part) => (
          <span key={part.key} className="flex items-center gap-1.5">
            <span className={cn("size-2.5 rounded-full", partColor[part.key])} />
            {part.label}
          </span>
        ))}
      </span>
    </div>
  );
}

/** তোমার নম্বর আর সবার গড়, একই মাপে দুটো দাগ */
export function AverageCompare({
  mine,
  average,
  summary,
}: {
  mine: { label: string; value: string; percent: number };
  average: { label: string; value: string; percent: number };
  /** "গড়ের চেয়ে ৭.৭ বেশি পেয়েছ" */
  summary: string;
}) {
  return (
    <div className="flex flex-col gap-2 border-t pt-3 pb-3 text-[15px] [print-color-adjust:exact]">
      {[
        { ...mine, color: "bg-primary" },
        { ...average, color: "bg-muted-foreground" },
      ].map((row) => (
        <div key={row.label} className="flex flex-col gap-1">
          <span className="flex justify-between gap-2">
            <span className="text-muted-foreground">{row.label}</span>
            <b>{row.value}</b>
          </span>
          <span aria-hidden="true" className="h-2 overflow-hidden rounded-full bg-muted dark:bg-white/12">
            <span className={cn("block h-full rounded-full", row.color)} style={{ width: `${Math.min(100, Math.max(0, row.percent))}%` }} />
          </span>
        </div>
      ))}
      <p className="text-sm font-semibold">{summary}</p>
    </div>
  );
}
