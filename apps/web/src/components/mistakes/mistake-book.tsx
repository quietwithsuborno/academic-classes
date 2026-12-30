"use client";

import { useState, type ReactNode } from "react";
import { focusRing } from "@/components/common/buttons";
import { fillText } from "@/lib/fill-text";
import { cn } from "@/lib/utils";
import { MistakeCard, type MistakeCardLabels, type MistakeItem } from "./mistake-card";

/**
 * ভুলের খাতার তালিকা (D-19, D-242)। শুরুর তালিকাটা ধরে রাখা: একটা ঠিক হলে server-এর তালিকা থেকে সরে, কিন্তু card
 * ব্যাখ্যাসহ থাকে যতক্ষণ না student "ঠিক আছে" চাপে। উপরের "কয়টা বাকি" সাথে সাথে কমে। বিষয় বদলালে card শুধু লুকায়
 * (`hidden`), তাই চেষ্টা করা উত্তর হারায় না।
 */
export function MistakeBook({
  initial,
  allowReveal,
  empty,
  labels,
}: {
  initial: {
    items: MistakeItem[];
    /** বিষয়ের filter; একটাই বিষয় হলে বা admin বন্ধ রাখলে দেখায় না */
    subjects: { id: string; label: string }[];
    /** ০, ১, ২, … (চালু ভাষার অঙ্কে) */
    numbers: string[];
  };
  allowReveal: boolean;
  /** সব শেষ হলে (server-এ তৈরি) */
  empty: ReactNode;
  labels: MistakeCardLabels & {
    filter: string;
    all: string;
    /** "{count}টা ভুল বাকি" */
    left: string;
  };
}) {
  // একসাথে ধরে রাখা: নইলে এক বিষয়ের সব ঠিক হলে server-এর ছোট তালিকায় filter হারিয়ে বাকি বিষয় আর দেখা যেত না
  const [{ items, subjects, numbers }] = useState(initial);
  const [fixed, setFixed] = useState<string[]>([]);
  const [dismissed, setDismissed] = useState<string[]>([]);
  const [subject, setSubject] = useState("");
  const inSubject = (item: MistakeItem) => !subject || item.subjectId === subject;
  const open = items.filter((item) => !dismissed.includes(item.id));
  const left = open.filter((item) => inSubject(item) && !fixed.includes(item.id)).length;

  return (
    <div className="flex flex-col gap-3 lg:gap-4">
      {subjects.length > 1 && (
        <div
          role="group"
          aria-label={labels.filter}
          className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-0.5 [scrollbar-width:none] md:mx-0 md:flex-wrap md:px-0"
        >
          {[{ id: "", label: labels.all }, ...subjects].map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={subject === item.id}
              onClick={() => setSubject(item.id)}
              className={cn(
                "flex min-h-11 shrink-0 items-center rounded-full border-[1.5px] px-4 text-[15px] whitespace-nowrap transition-colors motion-reduce:transition-none",
                subject === item.id ? "border-primary bg-primary font-semibold text-primary-foreground" : "bg-card hover:border-primary",
                focusRing
              )}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}
      <p aria-live="polite" className="text-[15px] font-semibold empty:hidden">
        {left > 0 && fillText(labels.left, { count: numbers[left] ?? "" })}
      </p>
      {!open.some(inSubject) && empty}
      <ol className="flex flex-col gap-3 md:gap-4">
        {open.map((item) => (
          <li key={item.id} hidden={!inSubject(item)}>
            <MistakeCard
              item={item}
              number={numbers[items.indexOf(item) + 1] ?? ""}
              allowReveal={allowReveal}
              labels={labels}
              onCorrect={() => setFixed((current) => [...current, item.id])}
              onDismiss={() => setDismissed((current) => [...current, item.id])}
            />
          </li>
        ))}
      </ol>
    </div>
  );
}
