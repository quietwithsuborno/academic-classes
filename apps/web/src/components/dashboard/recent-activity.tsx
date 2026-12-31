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
const tints = {
  result: "bg-tint-violet",
  "homework-comment": "bg-tint-yellow",
  "lecture-complete": "bg-tint-blue",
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
      <ul className="clay border bg-card p-1.5 md:p-2.5">
        {items.map((item) => {
          const Icon = icons[item.kind];
          return (
            <li key={item.id}>
              <Link
                href={item.href}
                className="group flex items-start gap-3.5 rounded-[20px] p-3 transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
              >
                <span
                  aria-hidden="true"
                  className={cn("grid size-[46px] shrink-0 place-items-center rounded-[16px] text-foreground shadow-(--clay-shadow-tint)", tints[item.kind])}
                >
                  <Icon className="size-[22px]" />
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="text-[15px] font-semibold md:text-base">{item.title}</span>
                  <span className="text-[13px] text-muted-foreground md:text-[15px]">
                    {item.detail}
                    <span className="md:hidden"> · {item.time}</span>
                    <span className="hidden font-semibold text-primary group-hover:underline md:inline">
                      {" "}
                      · {viewLabel}
                    </span>
                  </span>
                </span>
                <span className="hidden shrink-0 text-sm text-muted-foreground md:block">{item.time}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
