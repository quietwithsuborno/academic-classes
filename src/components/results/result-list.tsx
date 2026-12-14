import Link from "next/link";
import { cn } from "@/lib/utils";

type Action = { label: string; href: string | null };

export type ResultRowData = {
  id: string;
  /** "১৮ নভেম্বর" */
  date: string;
  title: string;
  /** "MCQ" / "CQ" / "MCQ + CQ" */
  formatLabel: string;
  /** "নতুন" / "খাতা দেখা চলছে" / "অংশ নাওনি" */
  badge: { label: string; tone: "new" | "reviewing" | "absent" } | null;
  /** প্রকাশিত: "২২/২৫" আর "৮৮%"; নইলে null */
  score: { main: string; percent: string } | null;
  /** খাতা দেখা চলছে, MCQ আছে: "MCQ ২০/২৫" */
  mcqScore: string | null;
  /** খাতা দেখা চলছে: "CQ-এর রেজাল্ট ১–২ দিনের মধ্যে" */
  note: string | null;
  /** মেধাক্রম "৫/১২০" — চাপলে D-07, সেই পরীক্ষা বাছাই করা */
  rank: { text: string; href: string; label: string } | null;
  /** "মার্কশিট দেখো" (গাঢ়) / "মার্কশিট পরে" (বন্ধ, href null) / "প্র্যাকটিস হিসেবে দাও" */
  primary: Action & { tone: "filled" | "outline" };
  /** "সমাধান দেখো" */
  secondary: Action;
};

export type ResultListLabels = { table: string; columns: { date: string; exam: string; score: string; rank: string; action: string }; rankLabel: string; dash: string; dashLabel: string };
type Labels = ResultListLabels;

const buttonBase =
  "flex h-11 items-center justify-center rounded-lg px-3.5 text-[15px] font-semibold whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";

function ActionButton({ action, tone }: { action: Action; tone: "filled" | "outline" }) {
  if (action.href === null) {
    return (
      <span aria-disabled="true" className={cn(buttonBase, "bg-muted text-muted-foreground")}>
        {action.label}
      </span>
    );
  }
  return (
    <Link
      href={action.href}
      className={cn(
        buttonBase,
        tone === "filled"
          ? "bg-primary text-primary-foreground hover:bg-primary/90"
          : "border-[1.5px] border-primary bg-background text-primary hover:bg-accent"
      )}
    >
      {action.label}
    </Link>
  );
}

function Tags({ row }: { row: ResultRowData }) {
  return (
    <span className="flex flex-wrap items-center gap-1.5">
      <span className="rounded bg-muted px-2 py-px text-xs text-muted-foreground">{row.formatLabel}</span>
      {row.badge && (
        <span
          className={cn(
            "rounded px-2 py-px text-xs font-semibold",
            row.badge.tone === "new" && "bg-primary text-primary-foreground",
            row.badge.tone === "reviewing" && "bg-secondary text-secondary-foreground",
            row.badge.tone === "absent" && "bg-muted text-muted-foreground"
          )}
        >
          {row.badge.label}
        </span>
      )}
    </span>
  );
}

function Dash({ labels }: { labels: Labels }) {
  return (
    <span className="text-muted-foreground">
      <span aria-hidden="true">{labels.dash}</span>
      <span className="sr-only">{labels.dashLabel}</span>
    </span>
  );
}

// সাধারণ পাতলা border; mouse নিলে (বা ভেতরে focus) গোলাপি border, হালকা ছায়া আর সারিটা একটু উপরে ওঠে (D-212)।
// আগে "নতুন" সারিতে সবসময় গোলাপি border ছিল — এখন "নতুন" tag-ই যথেষ্ট।
const rowFrame = (row: ResultRowData) =>
  cn(
    "rounded-xl border bg-card transition-[transform,border-color,box-shadow,opacity] duration-200",
    "hover:-translate-y-0.5 hover:border-primary hover:shadow-[0_8px_20px_rgb(0_0_0/0.08)] dark:hover:shadow-[0_8px_20px_rgb(0_0_0/0.45)]",
    "focus-within:border-primary motion-reduce:transition-none motion-reduce:hover:translate-y-0",
    row.badge?.tone === "absent" && "opacity-85 hover:opacity-100"
  );

const desktopGrid = "grid grid-cols-[100px_minmax(0,1fr)_120px_100px_300px] items-center gap-4";

// রেজাল্টের তালিকা (RS-B01, RS-B03), নতুনটা আগে। Desktop (xl+) টেবিলের মতো সারি: তারিখ | পরীক্ষা | নম্বর | মেধাক্রম | কাজ;
// এর নিচে card — উপরে তারিখ, নাম, tag; ডানে নম্বর আর নিচে মেধাক্রম; নিচে দুই button পাশাপাশি। দুই রূপের বিন্যাস এত আলাদা
// যে একই HTML-এ CSS দিয়ে মেলানো জটিল হতো, তাই দুটো আলাদা অংশ, CSS-এ একটা দেখানো (D-149)।
export function ResultList({ rows, labels }: { rows: ResultRowData[]; labels: Labels }) {
  return (
    <>
      {/* ---------- Desktop: টেবিল ---------- */}
      <div role="table" aria-label={labels.table} className="hidden flex-col gap-2.5 xl:flex">
        <div role="row" className={cn(desktopGrid, "border-b px-4 pb-2 text-[13px] font-semibold text-muted-foreground")}>
          <span role="columnheader">{labels.columns.date}</span>
          <span role="columnheader">{labels.columns.exam}</span>
          <span role="columnheader">{labels.columns.score}</span>
          <span role="columnheader">{labels.columns.rank}</span>
          <span role="columnheader" className="text-right">
            {labels.columns.action}
          </span>
        </div>
        {rows.map((row) => (
          <div key={row.id} role="row" className={cn(desktopGrid, rowFrame(row), "px-4 py-3.5")}>
            <span role="cell" className="text-sm font-semibold">
              {row.date}
            </span>
            <span role="cell" className="flex min-w-0 flex-col gap-[5px]">
              <span className="text-base font-bold">{row.title}</span>
              <Tags row={row} />
            </span>
            {row.note ? (
              <span role="cell" aria-colspan={2} className="col-span-2 flex flex-col text-sm text-muted-foreground">
                {row.mcqScore && <span className="text-lg leading-tight font-bold text-foreground">{row.mcqScore}</span>}
                {row.note}
              </span>
            ) : (
              <>
                <span role="cell">
                  {row.score ? (
                    <span className="flex flex-col">
                      <span className="text-[22px] leading-[1.15] font-bold">{row.score.main}</span>
                      <span className="text-[13px] text-muted-foreground">{row.score.percent}</span>
                    </span>
                  ) : (
                    <Dash labels={labels} />
                  )}
                </span>
                <span role="cell">
                  {row.rank ? (
                    <Link
                      href={row.rank.href}
                      aria-label={row.rank.label}
                      className="text-base font-bold hover:text-primary hover:underline"
                    >
                      {row.rank.text}
                    </Link>
                  ) : (
                    <Dash labels={labels} />
                  )}
                </span>
              </>
            )}
            <span role="cell" className="flex justify-end gap-2">
              <ActionButton action={row.primary} tone={row.primary.tone} />
              <ActionButton action={row.secondary} tone="outline" />
            </span>
          </div>
        ))}
      </div>

      {/* ---------- Mobile/tablet: card ---------- */}
      <ul aria-label={labels.table} className="flex flex-col gap-2.5 xl:hidden">
        {rows.map((row) => (
          <li key={row.id}>
            <article className={cn(rowFrame(row), "flex flex-col gap-2.5 p-3.5")}>
              <div className="flex items-start gap-2.5">
                <div className="flex min-w-0 flex-1 flex-col gap-[5px]">
                  <span className="text-xs text-muted-foreground">{row.date}</span>
                  <h3 className="text-base font-bold">{row.title}</h3>
                  <Tags row={row} />
                  {row.note && <span className="text-[13px] text-muted-foreground">{row.note}</span>}
                </div>
                {row.mcqScore && <span className="shrink-0 text-lg leading-tight font-bold">{row.mcqScore}</span>}
                {!row.note && (
                  <span className="flex shrink-0 flex-col items-end">
                    {row.score ? (
                      <span className="text-[22px] leading-[1.1] font-bold">{row.score.main}</span>
                    ) : (
                      <span className="text-[22px] leading-[1.1] font-bold">
                        <Dash labels={labels} />
                      </span>
                    )}
                    {row.rank && (
                      <span className="text-[13px] text-muted-foreground">
                        {labels.rankLabel}{" "}
                        <Link href={row.rank.href} aria-label={row.rank.label} className="font-bold text-foreground hover:text-primary">
                          {row.rank.text}
                        </Link>
                      </span>
                    )}
                  </span>
                )}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <ActionButton action={row.primary} tone={row.primary.tone} />
                <ActionButton action={row.secondary} tone="outline" />
              </div>
            </article>
          </li>
        ))}
      </ul>
    </>
  );
}
