"use client";

import { Accordion as AccordionPrimitive } from "radix-ui";
import { ChevronDownIcon } from "lucide-react";

/** Server-এ চালু ভাষায় বাছা লেখা (D-30, D-32) */
export type FaqAccordionItem = {
  id: string;
  question: string;
  answer: string;
};

// প্রশ্ন চাপলে উত্তর খোলে, প্রথমটা শুরুতে খোলা (Spec 2.3 #10; wireframe 01, 02; P-03-এও, P3-6)।
// একই radix primitive দিয়ে নিজের চেহারা, ui/ file না বদলে (D-17, D-43)।
export function FaqAccordion({ items }: { items: FaqAccordionItem[] }) {
  return (
    <AccordionPrimitive.Root
      type="single"
      collapsible
      defaultValue={items[0]?.id}
      className="flex flex-col gap-2.5 lg:gap-3"
    >
      {items.map((item) => (
        <AccordionPrimitive.Item
          key={item.id}
          value={item.id}
          className="clay border bg-card text-card-foreground"
        >
          <AccordionPrimitive.Header>
            <AccordionPrimitive.Trigger className="group flex min-h-14 w-full items-center justify-between gap-3 rounded-[22px] py-2.5 pr-3 pl-4 text-left text-base font-semibold transition-colors hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary lg:min-h-[60px] lg:pr-4 lg:pl-[22px] lg:text-lg">
              {item.question}
              {/* খোলা থাকলে তীর উল্টো (radix-এর data-state দেখে, CSS দিয়ে) */}
              <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-[13px] bg-tint-pink text-secondary-foreground">
                <ChevronDownIcon className="size-5 transition-transform duration-200 group-data-[state=open]:rotate-180 motion-reduce:transition-none" />
              </span>
            </AccordionPrimitive.Trigger>
          </AccordionPrimitive.Header>
          {/* খোলা/বন্ধের উচ্চতা animation: tw-animate-css-এর accordion keyframe (D-39-এর ব্যতিক্রম, journal দেখুন) */}
          <AccordionPrimitive.Content className="overflow-hidden data-[state=closed]:animate-accordion-up data-[state=open]:animate-accordion-down motion-reduce:animate-none!">
            <p className="px-4 pb-4 text-[15px] leading-relaxed text-muted-foreground lg:px-[22px] lg:pb-5 lg:text-base">
              {item.answer}
            </p>
          </AccordionPrimitive.Content>
        </AccordionPrimitive.Item>
      ))}
    </AccordionPrimitive.Root>
  );
}
