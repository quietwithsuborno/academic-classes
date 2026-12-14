"use client";

import { useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { PortalSelect } from "./course-subject-filter";

export type CourseSwitcherItem = {
  slug: string;
  name: string;
  /** শিরোনামের ডানে, বাছাই করা কোর্সের (যেমন রুটিনের "রুটিন ডাউনলোড"); server-এ তৈরি */
  action?: ReactNode;
  /** Server-এ তৈরি সেই কোর্সের অংশ */
  panel: ReactNode;
};

// Portal-এর "কোর্স ধরে আলাদা" page-এর উপরের অংশ (রুটিন RT-B02, রেজাল্ট RS-B01; পরে পরীক্ষা): শিরোনাম (ডানে বাছাই করা
// কোর্সের action), নিচে কোর্সের chip (`aria-pressed`; একটাই কোর্স হলে chip নেই; mobile-এ পাশে scroll), তারপর
// সেই কোর্সের panel। সব panel HTML-এ আছে, না-বাছাগুলো `hidden` — chip বদলাতে server-এ যেতে হয় না। প্রথম কোর্স
// শুরুতে বাছাই করা; ক্রম page ঠিক করে। `picker="select"` (রুটিন, developer D-201): chip-এর বদলে শিরোনামের সারিতে action-এর
// বামে কোর্সের dropdown; mobile-এ শিরোনামের নিচে পুরো চওড়া।
export function CourseSwitcher({
  title,
  groupLabel,
  courses,
  initialSlug,
  picker = "chips",
}: {
  title: string;
  /** chip-এর group-এর নাম, dropdown-এ তার label (চোখে দেখা যায় না) */
  groupLabel: string;
  courses: CourseSwitcherItem[];
  picker?: "chips" | "select";
  /** শুরুতে বাছাই করা কোর্স; না দিলে প্রথমটা */
  initialSlug?: string;
}) {
  const [selected, setSelected] = useState(initialSlug ?? courses[0]?.slug);
  const current = courses.find((course) => course.slug === selected) ?? courses[0];

  return (
    <div className="flex flex-col gap-3 lg:gap-[18px]">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="mr-auto text-[22px] font-bold lg:text-[30px]">{title}</h1>
        {picker === "select" && courses.length > 1 && (
          <PortalSelect
            label={groupLabel}
            hideLabel
            value={current.slug}
            onChange={setSelected}
            className="order-last w-full md:order-none md:w-[300px]"
          >
            {courses.map((course) => (
              <option key={course.slug} value={course.slug}>
                {course.name}
              </option>
            ))}
          </PortalSelect>
        )}
        {current.action}
      </div>

      {picker === "chips" && courses.length > 1 && (
        <div
          role="group"
          aria-label={groupLabel}
          className="-mx-4 flex gap-2 overflow-x-auto px-4 py-0.5 [scrollbar-width:none] md:mx-0 md:flex-wrap md:overflow-visible md:px-0"
        >
          {courses.map((course) => {
            const active = course.slug === current.slug;
            return (
              <button
                key={course.slug}
                type="button"
                aria-pressed={active}
                onClick={() => setSelected(course.slug)}
                className={cn(
                  "min-h-11 shrink-0 rounded-full border-[1.5px] px-4 text-sm transition-colors",
                  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
                  active
                    ? "border-primary bg-primary font-semibold text-primary-foreground"
                    : "border-input bg-card hover:border-primary/60 hover:text-primary"
                )}
              >
                {course.name}
              </button>
            );
          })}
        </div>
      )}

      {courses.map((course) => (
        <div key={course.slug} hidden={course.slug !== current.slug}>
          {course.panel}
        </div>
      ))}
    </div>
  );
}
