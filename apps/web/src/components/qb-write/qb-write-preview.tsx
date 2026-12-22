"use client";

import { useState } from "react";
import { MonitorIcon, SmartphoneIcon, SparklesIcon } from "lucide-react";
import { focusRing } from "@/components/common/buttons";
import { qbWriteSettings } from "@/config/site";
import { qbRichIsBlank } from "@/lib/qb-rich";
import { qbHasExplanation, qbHasOptions, qbHasParts, qbMarksValue, type QbWriteForm } from "@/lib/qb-write";
import { cn } from "@/lib/utils";
import { QbRichView } from "./qb-rich-view";

// Q-03 "শিক্ষার্থী যেমন দেখবে" (Q3-6, wireframe Q03-MCQ-এর ডান কলাম, spec §৫)।
// লেখার সাথে সাথে বদলায়: প্রশ্ন (সমীকরণ, ছবি সহ), অপশন বা অংশ, নিচে "উত্তর দেওয়ার পর দেখাবে" (সঠিক উত্তর, ব্যাখ্যা)।
// ফোন: সরু ফ্রেম, অপশন একটার নিচে একটা; কম্পিউটার: পুরো চওড়া, অপশন দুই কলামে (শিক্ষার্থীর পরীক্ষার পাতার মতো)।
// লেখা দেখানো `QbRichView` দিয়ে (পরিষ্কার করে, সমীকরণ/ছবি ভরে) — শিক্ষার্থীর আসল পাতাও এই পথে দেখাবে।

export type QbPreviewLabels = {
  title: string;
  device: string;
  phone: string;
  computer: string;
  /** "প্রশ্ন {n}" */
  question: string;
  empty: string;
  afterAnswer: string;
  /** "সঠিক উত্তর: {answer}" */
  correct: string;
  noAnswer: string;
  /** "{n} নম্বর" */
  marks: string;
  sample: string;
  steps: string;
  /** "ধাপ {n}" */
  step: string;
  finalAnswer: string;
  answer: string;
  aiMark: string;
  tfTrue: string;
  tfFalse: string;
  letters: string[];
  roman: string[];
  digits: string;
  /** ছবির লেখা খালি হলে */
  figure: string;
};

const fill = (text: string, values: Record<string, string>) => text.replace(/\{(\w+)\}/g, (_, key: string) => values[key] ?? "");

export function QbWritePreview({ form, labels: l }: { form: QbWriteForm; labels: QbPreviewLabels }) {
  const [device, setDevice] = useState<"phone" | "computer">("phone");
  const num = (value: number) => String(value).replace(/\d/g, (digit) => l.digits[Number(digit)] ?? digit);
  const type = form.type;
  const wide = device === "computer";
  const view = (html: string, className?: string) => <QbRichView html={html} fallback={l.figure} className={className} />;

  const options = (list: string[]) => (
    <ul className={cn("grid gap-2", wide ? "grid-cols-2" : "grid-cols-1")}>
      {list.map((option, index) => (
        <li key={index} className="flex min-w-0 items-start gap-2.5 rounded-[10px] border px-3 py-2">
          <span aria-hidden="true" className="flex size-7 shrink-0 items-center justify-center rounded-full border text-sm font-semibold">
            {l.letters[index]}
          </span>
          {qbRichIsBlank(option) ? <span className="pt-0.5 text-muted-foreground">…</span> : view(option, "pt-0.5")}
        </li>
      ))}
    </ul>
  );

  const correct = (answer: number | null, kind: "option" | "tf") =>
    answer === null ? (
      <p className="text-sm text-muted-foreground">{l.noAnswer}</p>
    ) : (
      <p className="font-semibold text-success">
        {fill(l.correct, { answer: kind === "tf" ? (answer === 0 ? l.tfTrue : l.tfFalse) : (l.letters[answer] ?? "") })}
      </p>
    );

  const blank = qbRichIsBlank(form.text);
  const showAi = form.aiSolution && qbWriteSettings.showAiSolutionMark && !qbRichIsBlank(form.explanation);

  return (
    <section aria-labelledby="qw-preview" className="flex min-w-0 flex-col gap-3.5 rounded-[10px] border bg-card p-5">
      <div className="flex flex-wrap items-center gap-2">
        <h2 id="qw-preview" className="flex-1 text-lg font-bold">
          {l.title}
        </h2>
        <div role="group" aria-label={l.device} className="inline-flex gap-1 rounded-[10px] bg-muted p-1">
          {(["phone", "computer"] as const).map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={device === value}
              onClick={() => setDevice(value)}
              className={cn(
                "inline-flex min-h-11 items-center gap-1.5 rounded-lg px-3 text-sm font-semibold text-muted-foreground aria-pressed:bg-background aria-pressed:text-foreground aria-pressed:shadow-sm",
                focusRing
              )}
            >
              {value === "phone" ? <SmartphoneIcon aria-hidden="true" className="size-4" /> : <MonitorIcon aria-hidden="true" className="size-4" />}
              {value === "phone" ? l.phone : l.computer}
            </button>
          ))}
        </div>
      </div>

      <div
        className={cn(
          "mx-auto flex w-full min-w-0 flex-col gap-3 bg-background text-[15px] leading-relaxed",
          wide ? "rounded-[10px] border p-4" : "max-w-[340px] rounded-[22px] border-[5px] border-foreground/75 px-3.5 py-4"
        )}
      >
        {blank ? (
          <p className="py-6 text-center text-sm text-muted-foreground">{l.empty}</p>
        ) : (
          <>
            <p className="text-sm font-semibold text-muted-foreground">{fill(l.question, { n: num(1) })}</p>
            {view(form.text)}

            {type === "multi" && (
              <ol className="flex flex-col gap-1">
                {form.statements.map((statement, index) => (
                  <li key={index} className="flex min-w-0 gap-2">
                    <span className="w-7 shrink-0 font-semibold">{l.roman[index]}.</span>
                    {view(statement)}
                  </li>
                ))}
              </ol>
            )}

            {qbHasOptions(type) && options(form.options)}

            {type === "trueFalse" && (
              <ul className="grid grid-cols-2 gap-2">
                {[l.tfTrue, l.tfFalse].map((label) => (
                  <li key={label} className="rounded-[10px] border px-3 py-2 text-center font-semibold">
                    {label}
                  </li>
                ))}
              </ul>
            )}

            {type === "shared" && (
              <ol className="flex flex-col gap-4">
                {form.items.map((item, index) => (
                  <li key={index} className="flex min-w-0 flex-col gap-2">
                    <div className="flex min-w-0 gap-2">
                      <span className="shrink-0 font-semibold">{num(index + 1)}.</span>
                      {view(item.text)}
                    </div>
                    {options(item.options)}
                  </li>
                ))}
              </ol>
            )}

            {qbHasParts(type) && (
              <ol className="flex flex-col gap-2">
                {form.parts.map((part, index) => (
                  <li key={index} className="flex min-w-0 items-start gap-2">
                    <span className="w-6 shrink-0 font-semibold">{l.letters[index]}.</span>
                    {view(part.text, "flex-1")}
                    {qbMarksValue(part.marks) !== null && (
                      <span className="shrink-0 text-sm text-muted-foreground">{fill(l.marks, { n: num(qbMarksValue(part.marks)!) })}</span>
                    )}
                  </li>
                ))}
              </ol>
            )}

            {/* উত্তর দেওয়ার পর */}
            <div className="mt-1 flex flex-col gap-2 border-t border-dashed pt-3">
              <p className="text-xs font-semibold text-muted-foreground">{l.afterAnswer}</p>
              {qbHasOptions(type) && correct(form.answer, "option")}
              {type === "trueFalse" && correct(form.answer, "tf")}
              {type === "shared" && (
                <ul className="flex flex-col gap-1">
                  {form.items.map((item, index) => (
                    <li key={index} className="flex gap-2">
                      <span className="font-semibold">{num(index + 1)}.</span>
                      {correct(item.answer, "option")}
                    </li>
                  ))}
                </ul>
              )}
              {type === "math" && (
                <div className="flex flex-col gap-1">
                  <p className="text-sm font-semibold">{l.steps}</p>
                  <ol className="flex flex-col gap-1">
                    {form.steps.map((step, index) => (
                      <li key={index} className="flex min-w-0 gap-2">
                        <span className="shrink-0 text-sm font-semibold text-muted-foreground">{fill(l.step, { n: num(index + 1) })}</span>
                        {view(step)}
                      </li>
                    ))}
                  </ol>
                </div>
              )}
              {qbHasParts(type) &&
                form.parts.map((part, index) =>
                  qbRichIsBlank(part.sample) ? null : (
                    <div key={index} className="flex min-w-0 flex-col gap-0.5">
                      <p className="text-sm font-semibold">
                        {l.letters[index]}. {l.sample}
                      </p>
                      {view(part.sample)}
                    </div>
                  )
                )}
              {qbHasExplanation(type) && !qbRichIsBlank(form.explanation) && (
                <div className="flex min-w-0 flex-col gap-1">
                  {(type === "math" || (!qbHasOptions(type) && type !== "shared" && type !== "trueFalse") || showAi) && (
                    <p className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                      {type === "math" ? l.finalAnswer : !qbHasOptions(type) && type !== "shared" && type !== "trueFalse" ? l.answer : null}
                      {showAi && <AiMark label={l.aiMark} />}
                    </p>
                  )}
                  {view(form.explanation)}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </section>
  );
}

/** "AI সলিউশন" চিহ্ন (D-247): নিবিড়ের লেখা সমাধানের পাশে, লেখার পাতা আর শিক্ষার্থীর preview দুই জায়গায় */
export function AiMark({ label }: { label: string }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-primary/40 bg-secondary px-2 py-0.5 text-xs font-bold text-primary">
      <SparklesIcon aria-hidden="true" className="size-3.5" />
      {label}
    </span>
  );
}
