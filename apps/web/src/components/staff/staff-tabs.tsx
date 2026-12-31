"use client";

import { useEffect, useRef } from "react";
import { focusRing } from "@/components/common/buttons";
import { cn } from "@/lib/utils";

// এক page-এর ভেতরের অংশ। কোনটা খোলা তা ঠিকানায় (`?part=`), তাই back button আর link কাজ করে; page নতুন করে আনা হয় না।
export function StaffTabs({
  label,
  param,
  current,
  tabs,
}: {
  label: string;
  param: string;
  current: string;
  tabs: { name: string; label: string; hasProblem: boolean }[];
}) {
  const list = useRef<HTMLElement>(null);
  // সরু screen-এ খোলা অংশের নামটা পাশে লুকিয়ে থাকলে সামনে আনা
  useEffect(() => {
    list.current?.querySelector("[aria-current]")?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [current]);
  return (
    <nav ref={list} aria-label={label} className="overflow-x-auto border-b [scrollbar-width:none]">
      <ul className="flex">
        {tabs.map((tab) => (
          <li key={tab.name}>
            <a
              href={`?${param}=${tab.name}`}
              aria-current={tab.name === current ? "page" : undefined}
              onClick={(event) => {
                if (event.ctrlKey || event.metaKey || event.shiftKey) return;
                event.preventDefault();
                if (tab.name !== current) window.history.pushState(null, "", `?${param}=${tab.name}`);
              }}
              className={cn(
                "flex min-h-12 items-center border-b-[3px] transition-colors gap-1.5 px-3 text-[15px] whitespace-nowrap md:px-4 md:text-base",
                focusRing,
                "focus-visible:-outline-offset-2",
                tab.name === current ? "border-primary font-bold" : "border-transparent font-medium text-muted-foreground hover:border-primary/40 hover:text-foreground",
              )}
            >
              {tab.label}
              {tab.hasProblem && <span aria-hidden="true" className="size-2 rounded-full bg-destructive" />}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
