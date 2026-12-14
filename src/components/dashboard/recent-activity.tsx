import Link from "next/link";
import { BookOpenIcon, ChartColumnIcon, PencilLineIcon } from "lucide-react";
import type { DashboardActivity } from "@/lib/types";
import { cn } from "@/lib/utils";
import { SectionHeading } from "./section-heading";

export type ActivityRow = {
  id: string;
  kind: DashboardActivity["kind"];
  href: string;
  title: string;
  /** "তুমি পেয়েছ ১৮/২৫" / শিক্ষকের মন্তব্যের প্রথম অংশ / কোর্সের নাম */
  detail: string;
  /** "২ ঘণ্টা আগে" */
  time: string;
};

const icons = {
  result: ChartColumnIcon,
  "homework-comment": PencilLineIcon,
  "lecture-complete": BookOpenIcon,
} as const;

// সাম্প্রতিক কার্যক্রম (D-B10): student-এর নিজের অগ্রগতি — রেজাল্ট, হোমওয়ার্কে মন্তব্য, লেকচার শেষ।
// প্রতিটা সারি চাপলে সংশ্লিষ্ট page। Desktop-এ সময় ডানে, mobile-এ বিবরণের পরে (wireframe 01/02)। ফাঁকা হলে নেই।
export function RecentActivity({
  title,
  items,
  viewLabel,
  className,
}: {
  title: string;
  items: ActivityRow[];
  viewLabel: string;
  className?: string;
}) {
  if (items.length === 0) return null;

  return (
    <section aria-labelledby="activity-title" className={cn("flex flex-col gap-2 lg:gap-3", className)}>
      <SectionHeading id="activity-title" title={title} />
      <ul className="overflow-hidden rounded-[10px] border bg-card">
        {items.map((item) => {
          const Icon = icons[item.kind];
          return (
            <li key={item.id} className="border-b last:border-b-0">
              <Link
                href={item.href}
                className="group flex items-start gap-2.5 p-3 transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary md:gap-3 md:px-3.5"
              >
                <span
                  aria-hidden="true"
                  className="flex size-[34px] shrink-0 items-center justify-center rounded-full bg-secondary text-secondary-foreground md:size-9"
                >
                  <Icon className="size-[18px]" />
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="text-sm font-semibold md:text-[15px]">{item.title}</span>
                  <span className="text-xs text-muted-foreground md:text-[13px]">
                    {item.detail}
                    <span className="md:hidden"> · {item.time}</span>
                    <span className="hidden font-semibold text-primary group-hover:underline md:inline">
                      {" "}
                      · {viewLabel} <span aria-hidden="true">→</span>
                    </span>
                  </span>
                </span>
                <span className="hidden shrink-0 text-xs text-muted-foreground md:block">{item.time}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
