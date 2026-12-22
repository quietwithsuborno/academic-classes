import Link from "next/link";
import { filledButton, outlineButton } from "@/components/common/buttons";
import { ProgressBar } from "@/components/common/progress-bar";
import { cn } from "@/lib/utils";

export type ChapterLevel = "strong" | "medium" | "weak" | "none";

export type ChapterRow = {
  number: number;
  /** "অধ্যায় ২ · গতি" */
  name: string;
  percent: number | null;
  percentText: string | null;
  level: ChapterLevel;
  levelText: string;
  /** "৪টা পরীক্ষা ও প্র্যাকটিসের গড়" */
  basis: string | null;
  /** শুধু দুর্বল অধ্যায়ে */
  watch: { href: string; label: string } | null;
  practice: { href: string; label: string } | null;
};

const levelClass: Record<ChapterLevel, string> = {
  strong: "bg-success/12 text-success",
  medium: "bg-muted text-foreground",
  weak: "bg-destructive/12 text-destructive",
  none: "bg-muted text-muted-foreground",
};

/** অধ্যায় ধরে অবস্থা (D-18): নাম, দাগ, %, "ভালো/মোটামুটি/দুর্বল"; দুর্বলে কী করবে তার button */
export function ChapterProgressList({ rows, progressLabel }: { rows: ChapterRow[]; progressLabel: string }) {
  return (
    <ul className="flex flex-col gap-2.5">
      {rows.map((row) => (
        <li key={row.number} className="flex flex-col gap-2 rounded-[10px] border bg-card p-3.5 md:p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 className="text-base font-bold">{row.name}</h3>
              {row.basis && <p className="text-[13px] text-muted-foreground">{row.basis}</p>}
            </div>
            <span className={cn("mt-0.5 shrink-0 rounded-full px-2.5 py-0.5 text-[13px] font-semibold", levelClass[row.level])}>
              {row.levelText}
            </span>
          </div>
          {row.percent !== null && (
            <span className="flex items-center gap-3">
              <ProgressBar value={row.percent} label={`${progressLabel}: ${row.name}`} className="flex-1" />
              <b className="w-12 text-right">{row.percentText}</b>
            </span>
          )}
          {(row.watch || row.practice) && (
            <div className="mt-1 grid gap-2 sm:flex">
              {row.watch && (
                <Link href={row.watch.href} className={filledButton}>
                  {row.watch.label}
                </Link>
              )}
              {row.practice && (
                <Link href={row.practice.href} className={outlineButton}>
                  {row.practice.label}
                </Link>
              )}
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}
