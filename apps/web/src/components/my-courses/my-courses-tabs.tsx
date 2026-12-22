"use client";

import { useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

export type MyCoursesTab = {
  id: "active" | "old";
  label: string;
  countText: string;
  /** Server-এ তৈরি panel (card-এর তালিকা) */
  panel: ReactNode;
};

// আমার কোর্স-এর "চলমান" / "পুরোনো" tab (MC-B01): tablist/tab/tabpanel, ←→ দিয়ে tab বদল, শুরুতে চলমান।
// দুটো panel-ই HTML-এ (server-এ তৈরি), না-বাছাটা `hidden`। চালু tab-এর নিচে pink দাগ আর pink সংখ্যার badge
// (wireframe-এর গাঢ় ধূসরের brand রূপ, D-138)। Mobile-এ দুটো tab সমান চওড়া।
export function MyCoursesTabs({ tabs, label }: { tabs: MyCoursesTab[]; label: string }) {
  const [selected, setSelected] = useState<MyCoursesTab["id"]>("active");
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const onKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
    event.preventDefault();
    const next = tabs[(index + (event.key === "ArrowRight" ? 1 : tabs.length - 1)) % tabs.length];
    setSelected(next.id);
    tabRefs.current[next.id]?.focus();
  };

  return (
    <div className="flex flex-col gap-3 md:gap-5">
      <div role="tablist" aria-label={label} className="flex gap-1 border-b">
        {tabs.map((tab, index) => {
          const active = tab.id === selected;
          return (
            <button
              key={tab.id}
              ref={(node) => {
                tabRefs.current[tab.id] = node;
              }}
              type="button"
              role="tab"
              id={`tab-${tab.id}`}
              aria-selected={active}
              aria-controls={`panel-${tab.id}`}
              tabIndex={active ? 0 : -1}
              onClick={() => setSelected(tab.id)}
              onKeyDown={(event) => onKeyDown(event, index)}
              className={cn(
                "-mb-px flex min-h-12 flex-1 items-center justify-center gap-2 border-b-[3px] px-[18px] text-base transition-colors md:flex-none",
                "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary",
                active
                  ? "border-primary font-bold text-foreground"
                  : "border-transparent font-medium text-muted-foreground hover:text-foreground"
              )}
            >
              {tab.label}
              <span
                className={cn(
                  "inline-flex h-[22px] min-w-6 items-center justify-center rounded-full px-1.5 text-[13px] font-bold",
                  active ? "bg-primary text-primary-foreground" : "bg-muted text-foreground"
                )}
              >
                {tab.countText}
              </span>
            </button>
          );
        })}
      </div>
      {tabs.map((tab) => (
        <div
          key={tab.id}
          role="tabpanel"
          id={`panel-${tab.id}`}
          aria-labelledby={`tab-${tab.id}`}
          hidden={tab.id !== selected}
        >
          {tab.panel}
        </div>
      ))}
    </div>
  );
}
