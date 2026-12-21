"use client";

import type { ReactNode } from "react";
import { QbRichView } from "@/components/qb-write/qb-rich-view";
import { qbAnswerCount, qbSetOrder } from "@/lib/qb-paper";
import type { QbPaperQuestion, QbPaperSection } from "@/lib/types";
import { cn } from "@/lib/utils";
import { fillText, toDigits } from "./qb-paper-format";

export type QbPaperPreviewLabels = {
  institution: string;
  /** "সময়: {time}" */
  time: string;
  /** "পূর্ণমান: {n}" */
  fullMarks: string;
  name: string;
  roll: string;
  /** "সেট {set}" */
  set: string;
  /** "{type} — প্রতিটি প্রশ্নের মান {marks}" */
  sectionHead: string;
  /** "যেকোনো {n}টি প্রশ্নের উত্তর দাও" */
  answerAny: string;
  answerKey: string;
  /** "পাতা {n}" (ছাপার নিচে) */
  pageFoot: string;
  letters: string[];
  setLetters: string[];
  figure: string;
  types: Record<string, string>;
};

export type QbPaperView = {
  title: string;
  subject: string;
  duration: string;
  sections: QbPaperSection[];
  answerKey: boolean;
};

// ছাপার মতো পাতা (wireframe Q07-Paper-এর প্রিভিউ): পাতায় ভাগ আন্দাজে — প্রতিটা অংশের "জায়গা" ধরে
// (MCQ দুই কলামে ২.৫, সৃজনশীল ৬, অন্যগুলো ২; মাথা ৬, অংশের শিরোনাম ২; পাতায় ৩০ — ১৪৪০px-এ মেপে ঠিক করা)।
// বেশি লম্বা লেখা পড়লে পাতাটা নিচে বাড়ে (কাটে না)। আসল Word/PDF বানানো
// backend-এ (মাপ মেপে); এখানে শুধু দেখতে আর ব্রাউজারে প্রিন্ট করতে।

type Block =
  | { kind: "head" }
  | { kind: "section"; index: number }
  | { kind: "question"; section: number; id: string; n: number }
  | { kind: "answers" };

const CAPACITY = 30;
const cost = (block: Block, sections: QbPaperSection[]) => {
  if (block.kind === "head") return 6;
  if (block.kind === "section") return 2;
  if (block.kind === "answers") return 12;
  const type = sections[block.section].type;
  return type === "cq" ? 6 : type === "mcq" ? 2.5 : 2;
};

/** পাতা ভাগ: প্রতিটা পাতায় কোন অংশ-প্রশ্ন (সেট অনুযায়ী ক্রম) */
export function qbPaperPages(view: QbPaperView, set: number): Block[][] {
  const blocks: Block[] = [{ kind: "head" }];
  view.sections.forEach((section, index) => {
    if (section.ids.length === 0) return;
    blocks.push({ kind: "section", index });
    qbSetOrder(section.ids, set).forEach((id, i) => blocks.push({ kind: "question", section: index, id, n: i + 1 }));
  });
  if (view.answerKey && view.sections.some((section) => section.type === "mcq" && section.ids.length > 0)) blocks.push({ kind: "answers" });
  const pages: Block[][] = [[]];
  let used = 0;
  for (const block of blocks) {
    const size = cost(block, view.sections);
    // উত্তরপত্র নতুন পাতায়; অংশের শিরোনাম পাতার একদম নিচে একা না
    const fresh = block.kind === "answers" || used + size + (block.kind === "section" ? 2 : 0) > CAPACITY;
    if (fresh && pages[pages.length - 1].length > 0) {
      pages.push([]);
      used = 0;
    }
    pages[pages.length - 1].push(block);
    used += size;
  }
  return pages;
}

export function QbPaperPage({
  view,
  blocks,
  pageNumber,
  set,
  sets,
  byId,
  labels: l,
  digits,
  wrapQuestion,
  className,
}: {
  view: QbPaperView;
  blocks: Block[];
  pageNumber: number;
  set: number;
  sets: boolean;
  byId: Map<string, QbPaperQuestion>;
  labels: QbPaperPreviewLabels;
  digits: string;
  /** প্রশ্নের চারপাশে কিছু (নিবিড়ের ঘর); ছাপায় না */
  wrapQuestion?: (id: string, n: number, section: number, content: ReactNode) => ReactNode;
  className?: string;
}) {
  const n = (value: number) => toDigits(value, digits);
  const marks = view.sections.reduce((sum, section) => sum + qbAnswerCount({ count: section.ids.length, answer: section.answer }) * section.marks, 0);
  const typeName = (type: string) => l.types[type] ?? type;

  const out: ReactNode[] = [];
  let mcqBuffer: ReactNode[] = [];
  const flushMcq = (key: string) => {
    if (mcqBuffer.length === 0) return;
    out.push(
      <ol key={key} className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2 print:grid-cols-2">
        {mcqBuffer}
      </ol>
    );
    mcqBuffer = [];
  };

  blocks.forEach((block, index) => {
    if (block.kind !== "question" || view.sections[block.section].type !== "mcq") flushMcq(`mcq-${index}`);
    if (block.kind === "head") {
      out.push(
        <header key="head" className="flex flex-col items-center gap-0.5 border-b pb-3 text-center">
          <p className="text-base font-bold">{l.institution}</p>
          <p className="font-semibold">{view.title}</p>
          <p className="text-sm">{view.subject}</p>
          <div className="mt-1 flex w-full flex-wrap justify-between gap-x-4 text-[13px]">
            <span>{fillText(l.time, { time: view.duration })}</span>
            {sets && <span className="font-semibold">{fillText(l.set, { set: l.setLetters[set] ?? n(set + 1) })}</span>}
            <span>{fillText(l.fullMarks, { n: n(marks) })}</span>
          </div>
          <div className="mt-2 flex w-full flex-wrap gap-x-6 gap-y-1 text-left text-[13px]">
            <span className="flex-[2_1_180px] border-b border-dashed pb-0.5">{l.name}</span>
            <span className="flex-[1_1_100px] border-b border-dashed pb-0.5">{l.roll}</span>
          </div>
        </header>
      );
    } else if (block.kind === "section") {
      const section = view.sections[block.index];
      out.push(
        <div key={`s-${block.index}-${index}`} className="mt-1 border-b pb-1">
          <p className="text-sm font-bold">{fillText(l.sectionHead, { type: typeName(section.type), marks: n(section.marks) })}</p>
          {section.type === "cq" && section.answer !== null && section.answer < section.ids.length && (
            <p className="text-[13px]">{fillText(l.answerAny, { n: n(section.answer) })}</p>
          )}
        </div>
      );
    } else if (block.kind === "question") {
      const question = byId.get(block.id);
      if (!question) return;
      const content = (
        <div className="flex gap-1.5 text-[14px] leading-relaxed">
          <span className="shrink-0 font-semibold">{n(block.n)}.</span>
          <div className="min-w-0 flex-1">
            <QbRichView html={question.text} fallback={l.figure} />
            {question.type === "mcq" && (
              <ol className="mt-1 grid grid-cols-2 gap-x-3 gap-y-0.5">
                {question.options.map((option, i) => (
                  <li key={i} className="flex min-w-0 gap-1">
                    <span>{l.letters[i]})</span>
                    <QbRichView html={option} fallback={l.figure} inline className="min-w-0" />
                  </li>
                ))}
              </ol>
            )}
            {question.type === "cq" && (
              <ol className="mt-1 flex flex-col gap-0.5">
                {question.parts.map((part, i) => (
                  <li key={i} className="flex min-w-0 gap-1">
                    <span>{l.letters[i]}.</span>
                    <QbRichView html={part} fallback={l.figure} inline className="min-w-0" />
                  </li>
                ))}
              </ol>
            )}
          </div>
        </div>
      );
      const inner = wrapQuestion ? wrapQuestion(block.id, block.n, block.section, content) : content;
      if (view.sections[block.section].type === "mcq") mcqBuffer.push(<li key={`q-${block.id}`}>{inner}</li>);
      else out.push(<div key={`q-${block.id}`}>{inner}</div>);
    } else {
      out.push(
        <section key="answers" className="flex flex-col gap-2">
          <h3 className="border-b pb-1 text-sm font-bold">{l.answerKey}</h3>
          {view.sections
            .filter((section) => section.type === "mcq")
            .map((section, s) => (
              <ol key={s} className="grid grid-cols-5 gap-x-3 gap-y-1 text-[13px]">
                {qbSetOrder(section.ids, set).map((id, i) => {
                  const answer = byId.get(id)?.answer;
                  return (
                    <li key={id}>
                      {n(i + 1)}. {answer === null || answer === undefined ? "—" : l.letters[answer]}
                    </li>
                  );
                })}
              </ol>
            ))}
        </section>
      );
    }
  });
  flushMcq("mcq-end");

  return (
    <article className={cn("flex aspect-[1/1.414] flex-col gap-3 rounded-md border bg-card p-5 shadow-sm sm:p-7 print:aspect-auto print:break-after-page print:rounded-none print:border-0 print:p-0 print:shadow-none", className)}>
      <div className="flex min-h-0 flex-1 flex-col gap-3">{out}</div>
      <p className="text-center text-[12px] text-muted-foreground">{fillText(l.pageFoot, { n: n(pageNumber) })}</p>
    </article>
  );
}
