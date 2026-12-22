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
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="today-title" className="text-[17px] font-bold lg:text-[21px]">
          {labels.title}
        </h2>
        <span className="text-[13px] font-semibold text-muted-foreground lg:text-[15px]">{labels.count}</span>
      </div>
      <div className="overflow-hidden rounded-[10px] border bg-card">
        <ProgressBar value={progress} label={labels.progress} className="h-1.5 rounded-none" />
        {allDone && <p className="border-b bg-success/8 px-3.5 py-3 text-[15px] font-semibold text-success md:px-4">{labels.allDone}</p>}
        <ul className="grid md:grid-cols-2 md:gap-x-4 md:px-1">
          {tasks.map((task) => (
            <li key={task.id} className="min-w-0 border-b last:border-b-0 md:border-b-0">
              <Link
                href={task.href}
                className={cn(
                  "group flex min-h-[60px] items-center gap-3 rounded-[10px] px-3.5 py-2 transition-colors hover:bg-accent motion-reduce:transition-none md:px-3",
                  focusRing,
                  "focus-visible:-outline-offset-2"
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "grid size-7 shrink-0 place-items-center rounded-full border-2",
                    task.done ? "border-success bg-success text-success-foreground" : "border-input"
                  )}
                >
                  {task.done && <CheckIcon className="size-4" strokeWidth={3} />}
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className={cn("truncate text-[15px] font-semibold", task.done && "text-muted-foreground line-through")}>
                    {task.title}
                  </span>
                  <span className="truncate text-[13px] text-muted-foreground">{task.meta}</span>
                </span>
                {task.done ? (
                  <span className="sr-only">{labels.done}</span>
                ) : (
                  <ChevronRightIcon
                    aria-hidden="true"
                    className="size-5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none"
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
