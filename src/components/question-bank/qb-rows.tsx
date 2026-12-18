"use client";

import type { ReactNode } from "react";
import { Accordion as AccordionPrimitive } from "radix-ui";
import { ChevronDownIcon } from "lucide-react";
import { focusRing } from "@/components/common/buttons";
import { cn } from "@/lib/utils";

// প্রশ্নব্যাংকের সব তালিকার সারি জায়গায় খোলে (spec 2.3, D-251): অন্য পাতায় যাওয়া নেই।
// - সারির যেকোনো জায়গায় চাপলে নিচে খোলে; আলাদা "দেখুন/খুলুন" button নেই।
// - একবারে একটা খোলা (radix Accordion `single`): আরেকটায় চাপলে আগেরটা বন্ধ।
// - খোলা সারি: pink border, মাথা হালকা পটভূমি, তীর ১৮০° ঘোরে (transform)।
// - খোলা/বন্ধের উচ্চতা animation FAQ-এর মতো tw-animate-css-এর accordion keyframe (D-39-এর আগের ব্যতিক্রম), motion কমানো থাকলে নেই।
// - Keyboard/screen reader radix-এর: মাথাটা button, aria-expanded, Enter/Space।
// ভেতরের লেখা server-এ বানানো ReactNode (children), তাই এখানে শুধু খোলা-বন্ধ।
export function QbRows({
  label,
  defaultOpen,
  children,
  className,
}: {
  /** তালিকার পড়ার নাম (`<ul aria-label>`) */
  label: string;
  /** শুরুতে খোলা সারির id (না দিলে সব বন্ধ) */
  defaultOpen?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <AccordionPrimitive.Root type="single" collapsible defaultValue={defaultOpen} asChild>
      <ul aria-label={label} className={cn("flex flex-col gap-2", className)}>
        {children}
      </ul>
    </AccordionPrimitive.Root>
  );
}

export function QbRow({
  id,
  title,
  meta,
  aside,
  leading,
  children,
}: {
  id: string;
  /** মাথার বাঁয়ে, খোলার button-এর বাইরে (যেমন বাছাইয়ের checkbox; button-এর ভেতরে আরেক control রাখা যায় না) */
  leading?: ReactNode;
  /** সারির মূল লেখা (প্রশ্ন, ফাইলের নাম) */
  title: ReactNode;
  /** নিচে ছোট লেখা (বিষয় · অধ্যায় · ধরন) */
  meta?: ReactNode;
  /** ডানে অবস্থা/কারণ; ছোট screen-এ নিচে নামে */
  aside?: ReactNode;
  /** খুললে যা দেখায় */
  children: ReactNode;
}) {
  return (
    <AccordionPrimitive.Item
      value={id}
      asChild
      className="overflow-hidden rounded-[10px] border bg-card text-card-foreground transition-colors duration-200 data-[state=open]:border-primary motion-reduce:transition-none"
    >
      <li>
        <AccordionPrimitive.Header asChild>
          <div className={cn(leading && "flex items-stretch")}>
            {leading}
            <AccordionPrimitive.Trigger
              className={cn(
                "group flex min-h-[58px] w-full min-w-0 flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5 text-left transition-colors hover:bg-muted/60 data-[state=open]:bg-muted/60 motion-reduce:transition-none",
                focusRing,
                "focus-visible:-outline-offset-2"
              )}
            >
              <span className="min-w-0 flex-[1_1_280px]">
                <span id={`${id}-title`} className="block font-semibold">
                  {title}
                </span>
                {meta && <span className="block text-[13px] text-muted-foreground">{meta}</span>}
              </span>
              {aside && <span className="flex-[0_1_260px] text-sm text-muted-foreground">{aside}</span>}
              <ChevronDownIcon
                aria-hidden="true"
                className="ml-auto size-5 shrink-0 text-muted-foreground transition-transform duration-200 group-data-[state=open]:rotate-180 motion-reduce:transition-none"
              />
            </AccordionPrimitive.Trigger>
          </div>
        </AccordionPrimitive.Header>
        <AccordionPrimitive.Content className="overflow-hidden data-[state=closed]:animate-accordion-up data-[state=open]:animate-accordion-down motion-reduce:animate-none!">
          <div className="flex flex-col gap-4 border-t px-4 pt-4 pb-[18px] lg:px-[18px]">{children}</div>
        </AccordionPrimitive.Content>
      </li>
    </AccordionPrimitive.Item>
  );
}
