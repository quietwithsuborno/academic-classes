import Link from "next/link";
import { CheckIcon, ChevronRightIcon } from "lucide-react";
import { focusRing } from "@/components/common/buttons";
import { ProgressBar } from "@/components/common/progress-bar";
import { cn } from "@/lib/utils";

export type TodayTask = {
  id: string;
  href: string;
  title: string;
  /** "লাইভ ক্লাস · সন্ধ্যা ৭:০০" */
  meta: string;
  done: boolean;
};

// "আজকের কাজ" (D-240): আজকের ক্লাস, পরীক্ষা, আজ-কালের মধ্যে জমার হোমওয়ার্ক আর একটা প্র্যাকটিস। টিক নিজে দেওয়া যায় না — কাজটা
// হলে নিজে থেকে পড়ে। বাকিগুলো আগে, শেষগুলো নিচে। আজ কিছু না থাকলে section নেই।
export function TodayTasks({
  tasks,
  labels,
  progress,
  className,
}: {
  tasks: TodayTask[];
  labels: { title: string; count: string; allDone: string; done: string; progress: string };
  progress: number;
  className?: string;
}) {
  if (tasks.length === 0) return null;
  const allDone = tasks.every((task) => task.done);
  return (
    <section aria-labelledby="today-title" className={cn("flex flex-col gap-2 lg:gap-3", className)}>
      <div className="flex items-center justify-between gap-3">
        <h2 id="today-title" className="text-[22px] font-bold lg:text-[24px]">
          {labels.title}
        </h2>
        <span className="rounded-full bg-card px-3 py-0.5 text-sm font-semibold">{labels.count}</span>
      </div>
      <div className="flex flex-col gap-3.5 clay-tint bg-tint-mint p-3.5 md:p-[18px]">
        <ProgressBar value={progress} label={labels.progress} tone="success" className="h-3" />
        {allDone && <p className="rounded-[18px] bg-card/72 px-3.5 py-3 text-[15px] font-semibold text-success">{labels.allDone}</p>}
        <ul className="grid gap-2 md:grid-cols-2 md:gap-x-3.5 md:gap-y-2.5">
          {tasks.map((task) => (
            <li key={task.id} className="min-w-0">
              <Link
                href={task.href}
                className={cn(
                  "group flex min-h-[60px] items-center gap-3 rounded-[18px] bg-card/72 px-3.5 py-2 transition-colors hover:bg-card motion-reduce:transition-none",
                  focusRing,
                  "focus-visible:-outline-offset-2"
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "grid size-8 shrink-0 place-items-center rounded-[11px] border-2",
                    task.done ? "border-success bg-success text-success-foreground" : "border-input bg-card"
                  )}
                >
                  {task.done && <CheckIcon className="size-[18px]" strokeWidth={3} />}
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className={cn("truncate text-[15px] font-semibold md:text-base", task.done && "text-muted-foreground line-through")}>
                    {task.title}
                  </span>
                  <span className="truncate text-[13px] md:text-sm text-muted-foreground">{task.meta}</span>
                </span>
                {task.done ? (
                  <span className="sr-only">{labels.done}</span>
                ) : (
                  <ChevronRightIcon
                    aria-hidden="true"
                    className="size-5 shrink-0 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none"
                  />
                )}
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
