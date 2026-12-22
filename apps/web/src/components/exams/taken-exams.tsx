import Link from "next/link";
import { FileTextIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import type { TakenExamItem } from "./exam-data";

export type TakenExamLabels = {
  table: string;
  columns: { when: string; subject: string; score: string; script: string };
};

const grid = "md:grid-cols-[170px_minmax(0,1fr)_120px_230px] md:items-center md:gap-x-4";

// "দেওয়া পরীক্ষা" tab (developer, D-205): এক সারিতে কখন দিয়েছ | বিষয় (নিচে পরীক্ষার নাম ছোট করে) | নম্বর | খাতার button।
// চ্যাপ্টা না, আড়াআড়ি — md থেকে কলাম, mobile-এ ছোট card। খাতার button: রেজাল্টের আগে "জমা দেওয়া CQ খাতা দেখো" (নিজের
// লেখা পাতা), প্রকাশের পর "শিক্ষকের দেখা খাতা দেখো" (দাগানো খাতা, D-16); শুধু MCQ হলে খালি।
export function TakenExams({ exams, labels }: { exams: TakenExamItem[]; labels: TakenExamLabels }) {
  return (
    <div role="table" aria-label={labels.table} className="flex flex-col gap-2">
      <div
        role="row"
        className={cn("sr-only px-4 pb-1 text-[13px] font-semibold text-muted-foreground md:not-sr-only md:grid", grid)}
      >
        <span role="columnheader">{labels.columns.when}</span>
        <span role="columnheader">{labels.columns.subject}</span>
        <span role="columnheader">{labels.columns.score}</span>
        <span role="columnheader">
          <span className="sr-only">{labels.columns.script}</span>
        </span>
      </div>
      {exams.map((exam) => (
        <div
          key={exam.id}
          role="row"
          className={cn("grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-2 rounded-[10px] border bg-card px-4 py-3", grid)}
        >
          <span role="cell" className="col-span-2 text-sm text-muted-foreground md:col-span-1 md:text-[15px] md:text-foreground">
            {exam.when}
          </span>
          <span role="cell" className="flex min-w-0 flex-col">
            <span className="font-bold">{exam.subject}</span>
            <span className="truncate text-sm text-muted-foreground">{exam.title}</span>
          </span>
          <span role="cell" className="flex flex-col items-end md:items-start">
            {exam.score && <span className="text-[17px] font-bold">{exam.score}</span>}
            {exam.note && <span className="text-[13px] text-muted-foreground">{exam.note}</span>}
          </span>
          <span role="cell" className={cn("col-span-2 md:col-span-1", !exam.script && "hidden md:block")}>
            {exam.script && (
              <Link
                href={exam.script.href}
                className={cn(
                  "flex min-h-11 w-full items-center justify-center gap-1.5 rounded-lg px-3 text-center text-sm leading-tight font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
                  exam.script.marked
                    ? "bg-primary text-primary-foreground hover:bg-primary/90"
                    : "border-[1.5px] border-primary bg-background text-primary hover:bg-accent"
                )}
              >
                <FileTextIcon aria-hidden="true" className="size-4 shrink-0" />
                {exam.script.label}
              </Link>
            )}
          </span>
        </div>
      ))}
    </div>
  );
}
