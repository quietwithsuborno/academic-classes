import type { ReactNode } from "react";
import Link from "next/link";
import { focusRing } from "@/components/common/buttons";
import { cn } from "@/lib/utils";

export type StaffPageTab = { href: string; label: string; countText?: string | null; ariaLabel?: string };

/** একই অংশের কয়েকটা page-এর মাঝে যাওয়া (পেমেন্ট, Staff); ডানে ওই page-এর খোঁজ। এক page-এর ভেতরের ভাগ `StaffTabs`-এ। */
export function StaffPageTabs({ label, current, tabs, children }: { label: string; current: string; tabs: StaffPageTab[]; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b">
      <nav aria-label={label} className="max-w-full overflow-x-auto [scrollbar-width:none]">
        <ul className="flex">
          {tabs.map((tab) => (
            <li key={tab.href}>
              <Link
                href={tab.href}
                aria-current={tab.href === current ? "page" : undefined}
                aria-label={tab.ariaLabel}
                className={cn(
                  "flex min-h-12 items-center border-b-[3px] transition-colors gap-2 px-3 text-[15px] whitespace-nowrap md:px-4 md:text-base",
                  focusRing,
                  "focus-visible:-outline-offset-2",
                  tab.href === current ? "border-primary font-bold" : "border-transparent font-medium text-muted-foreground hover:border-primary/40 hover:text-foreground",
                )}
              >
                {tab.label}
                {tab.countText && (
                  <span className="flex h-6 min-w-6 items-center justify-center rounded-full bg-primary px-1.5 text-[13px] font-bold text-primary-foreground">
                    {tab.countText}
                  </span>
                )}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      {children}
    </div>
  );
}
