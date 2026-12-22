"use client";

import { useEffect, useState } from "react";
import { ChevronDownIcon } from "lucide-react";
import { focusRing } from "@/components/purchase/purchase-parts";
import { cn } from "@/lib/utils";

type Section = { id: string; label: string };

// "এই page-এ আছে" (P-14–P-16): desktop-এ বাঁ পাশে সবসময় খোলা (sticky), mobile-এ বন্ধ, চাপলে খোলে।
// যে সেকশন এখন পড়া হচ্ছে তার পাশে দাগ — IntersectionObserver দিয়ে (scroll listener না, D-39)।
export function PolicyContents({ title, sections }: { title: string; sections: Section[] }) {
  const [active, setActive] = useState(sections[0]?.id ?? null);

  useEffect(() => {
    const targets = sections
      .map((section) => document.getElementById(section.id))
      .filter((element): element is HTMLElement => element !== null);
    // Header-এর নিচ থেকে screen-এর উপরের ৪০% — এর ভেতরে যে শিরোনাম, সেটাই "এখন"
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((entry) => entry.isIntersecting);
        if (visible.length > 0) setActive(visible[0].target.id);
      },
      { rootMargin: "-80px 0px -60% 0px" }
    );
    targets.forEach((target) => observer.observe(target));
    return () => observer.disconnect();
  }, [sections]);

  const list = (
    <ul className="flex flex-col">
      {sections.map((section) => {
        const isActive = section.id === active;
        return (
          <li key={section.id}>
            <a
              href={`#${section.id}`}
              aria-current={isActive ? "location" : undefined}
              onClick={() => setActive(section.id)}
              className={cn(
                "-ml-px flex min-h-11 items-center border-l-[3px] py-1.5 pr-2 pl-4 text-[15px] transition-colors hover:text-primary",
                isActive ? "border-foreground font-semibold" : "border-transparent text-muted-foreground",
                focusRing
              )}
            >
              {section.label}
            </a>
          </li>
        );
      })}
    </ul>
  );

  return (
    <>
      <nav aria-label={title} className="hidden rounded-[10px] border bg-card py-4 lg:sticky lg:top-24 lg:block">
        <p className="mb-1 px-4 font-bold">{title}</p>
        {list}
      </nav>
      <details className="group rounded-[10px] border bg-card lg:hidden">
        <summary
          className={cn(
            "flex min-h-12 cursor-pointer list-none items-center justify-between rounded-[10px] px-4 font-bold [&::-webkit-details-marker]:hidden",
            focusRing
          )}
        >
          {title}
          <ChevronDownIcon
            aria-hidden="true"
            className="size-5 transition-transform group-open:rotate-180 motion-reduce:transition-none"
          />
        </summary>
        <nav aria-label={title} className="border-t pt-1 pb-2">
          {list}
        </nav>
      </details>
    </>
  );
}
