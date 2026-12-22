"use client";

import { useRef, type KeyboardEvent, type ReactNode } from "react";
import { cn } from "@/lib/utils";

export type PortalTab<Id extends string> = { id: Id; label: string; countText: string; dot?: boolean };

// সংখ্যাসহ tab-এর সারি (পরীক্ষা, হোমওয়ার্ক): ←→ দিয়ে বদল, চালু tab-এর নিচে pink দাগ। Mobile-এ সমান চওড়া।
// Panel বসায় page-এর component (`PortalTabPanel`)। `trailing` = desktop-এ সারির ডানের button।
export function PortalTabs<Id extends string>({
  tabs,
  selected,
  onSelect,
  label,
  trailing,
}: {
  tabs: PortalTab<Id>[];
  selected: Id;
  onSelect: (id: Id) => void;
  label: string;
  trailing?: ReactNode;
}) {
  const listRef = useRef<HTMLDivElement>(null);

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
    event.preventDefault();
    const next = tabs[(index + (event.key === "ArrowRight" ? 1 : tabs.length - 1)) % tabs.length];
    onSelect(next.id);
    listRef.current?.querySelector<HTMLElement>(`#tab-${next.id}`)?.focus();
  };

  return (
    <div className="flex items-end border-b">
      <div ref={listRef} role="tablist" aria-label={label} className="flex min-w-0 flex-1 md:gap-1">
        {tabs.map((tab, index) => {
          const active = tab.id === selected;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              id={`tab-${tab.id}`}
              aria-selected={active}
              aria-controls={`panel-${tab.id}`}
              tabIndex={active ? 0 : -1}
              onClick={() => onSelect(tab.id)}
              onKeyDown={(event) => onKeyDown(event, index)}
              className={cn(
                // Mobile-এ ফাঁক আর লেখা একটু ছোট: পরীক্ষা page-এর ৪টা tab ৩৬০px-এ ধরে (D-205)
                "-mb-px flex min-h-12 flex-1 items-center justify-center gap-1 border-b-[3px] px-0.5 text-sm whitespace-nowrap transition-colors min-[390px]:text-[15px] md:flex-none md:gap-1.5 md:px-[18px] md:text-base",
                "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary",
                active
                  ? "border-primary font-bold text-foreground"
                  : "border-transparent font-medium text-muted-foreground hover:text-foreground"
              )}
            >
              {tab.dot && <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-primary" />}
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
      {trailing}
    </div>
  );
}

export function PortalTabPanel({ id, selected, children }: { id: string; selected: string; children: ReactNode }) {
  return (
    <div role="tabpanel" id={`panel-${id}`} aria-labelledby={`tab-${id}`} hidden={id !== selected}>
      {children}
    </div>
  );
}
