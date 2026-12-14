"use client";

import { type ChangeEvent, type DragEvent, type ReactNode, useState } from "react";
import { CameraIcon, ChevronLeftIcon, ChevronRightIcon, FileTextIcon, ImageIcon, InfoIcon, RotateCwIcon, XIcon } from "lucide-react";
import { outlineButton } from "@/components/common/buttons";
import { focusRing } from "@/components/purchase/purchase-parts";
import { openQuestionConfig } from "@/config/site";
import { fillText as fill } from "@/lib/fill-text";
import { cn } from "@/lib/utils";
import { type ScriptPage, updateAnswers } from "./answer-store";

// D-08 CQ (XM-B06): উদ্দীপক আর ক–ঘ; সব প্রশ্নের একটাই খাতা। "ছবি তোলো" (phone-এর camera) বা "PDF বা ছবি বেছে নাও"।
// পাতা সরানো, টেনে বা ‹ › চেপে ক্রম বদলানো। Upload না হলে পাতায় "আবার চেষ্টা করো"।
// Mock: পাতার তালিকা device-এ (`answer-store`), ছবির preview শুধু এই tab-এ (reload-এ ধূসর ঘর); internet না থাকলে "উঠেনি"।
// Backend এলে প্রতিটি পাতা সাথে সাথে `POST /me/exams/:id/script` (Architecture D-48)।

export type CqItem = {
  id: string;
  /** "প্রশ্ন ১" */
  title: string;
  /** "[১০] নম্বর"; admin বন্ধ রাখলে null */
  marks: string | null;
  stem: string;
  parts: { letter: string; text: string; marks: string | null }[];
};

export type CqLabels = {
  scriptTitle: string;
  /** "{count} পাতা" */
  pageCount: string;
  scriptHint: string;
  /** "পাতা {number}" */
  page: string;
  camera: string;
  choose: string;
  orderHint: string;
  deadline: string;
  /** "পাতা {number} সরাও" */
  remove: string;
  /** "পাতা {number} আগে নাও" */
  moveEarlier: string;
  moveLater: string;
  failed: string;
  retry: string;
  errorType: string;
  errorSize: string;
  errorCount: string;
};

/** Camera-র input; নিচের বারের "ছবি তোলো" এটার label */
export const CAMERA_INPUT_ID = "cq-camera-input";

const ACCEPT = ".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png";

// ছবির preview (object URL) শুধু এই tab-এ; localStorage-এ ছবি রাখা যায় না
const previews = new Map<string, string>();

/** `extra[id]`: প্রশ্নের নিচে বাড়তি অংশ (নিজে প্র্যাকটিসে নমুনা উত্তর, XM-B15) */
export function CqQuestions({ questions, extra }: { questions: CqItem[]; extra?: Record<string, ReactNode> }) {
  return (
    <ol className="flex flex-col gap-3 md:gap-4">
      {questions.map((question) => (
        <li key={question.id}>
          <section aria-labelledby={`${question.id}-title`} className="flex flex-col gap-3 rounded-[10px] border bg-card p-4 md:p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 id={`${question.id}-title`} className="text-[17px] font-bold md:text-[19px]">
                {question.title}
              </h2>
              {question.marks && <span className="text-sm text-muted-foreground">{question.marks}</span>}
            </div>
            <p className="rounded-lg bg-muted px-3.5 py-3 text-base">{question.stem}</p>
            <ul>
              {question.parts.map((part) => (
                <li key={part.letter} className="flex gap-2.5 border-t py-2 text-[15px] md:text-base">
                  <b className="shrink-0">{part.letter}</b>
                  <span className="flex-1">{part.text}</span>
                  {part.marks && <span className="shrink-0 pt-0.5 text-[13px] text-muted-foreground">{part.marks}</span>}
                </li>
              ))}
            </ul>
            {extra?.[question.id]}
          </section>
        </li>
      ))}
    </ol>
  );
}

export function ScriptPanel({
  storageKey,
  pages,
  online,
  disabled,
  numbers,
  maxNumber,
  labels,
}: {
  storageKey: string;
  pages: ScriptPage[];
  online: boolean;
  disabled: boolean;
  /** ০, ১, ২, … (চালু ভাষার অঙ্কে) */
  numbers: string[];
  /** ফাইলের সর্বোচ্চ সংখ্যা আর MB, চালু ভাষার অঙ্কে */
  maxNumber: { pages: string; mb: string };
  labels: CqLabels;
}) {
  const [errors, setErrors] = useState<string[]>([]);
  const [dragId, setDragId] = useState<string | null>(null);
  const num = (value: number) => numbers[value] ?? String(value);

  const setPages = (change: (current: ScriptPage[]) => ScriptPage[]) =>
    updateAnswers(storageKey, (current) => ({ ...current, pages: change(current.pages) }));

  const add = (files: File[]) => {
    const problems: string[] = [];
    const added: ScriptPage[] = [];
    for (const file of files) {
      const pdf = file.type === "application/pdf" || /\.pdf$/i.test(file.name);
      const image = /^image\/(jpeg|png)$/.test(file.type) || /\.(jpe?g|png)$/i.test(file.name);
      if (!pdf && !image) {
        problems.push(fill(labels.errorType, { name: file.name }));
      } else if (file.size > openQuestionConfig.examScriptMaxFileMb * 1024 * 1024) {
        problems.push(fill(labels.errorSize, { name: file.name, max: maxNumber.mb }));
      } else {
        const id = crypto.randomUUID();
        if (image) previews.set(id, URL.createObjectURL(file));
        added.push({ id, name: file.name, kind: pdf ? "pdf" : "image", status: online ? "uploaded" : "failed" });
      }
    }
    const room = openQuestionConfig.examScriptMaxPages - pages.length;
    if (added.length > room) problems.push(fill(labels.errorCount, { max: maxNumber.pages }));
    setErrors(problems);
    const accepted = added.slice(0, Math.max(0, room));
    if (accepted.length > 0) setPages((current) => [...current, ...accepted]);
  };

  const onFiles = (event: ChangeEvent<HTMLInputElement>) => {
    add(Array.from(event.target.files ?? []));
    // একই file আবার বাছা যেন যায়
    event.target.value = "";
  };

  const remove = (id: string) => {
    const url = previews.get(id);
    if (url) URL.revokeObjectURL(url);
    previews.delete(id);
    setPages((current) => current.filter((page) => page.id !== id));
  };

  const move = (from: number, to: number) =>
    setPages((current) => {
      if (to < 0 || to >= current.length) return current;
      const next = [...current];
      const [page] = next.splice(from, 1);
      next.splice(to, 0, page);
      return next;
    });

  const retry = (id: string) =>
    online && setPages((current) => current.map((page) => (page.id === id ? { ...page, status: "uploaded" } : page)));

  const dropOn = (event: DragEvent, index: number) => {
    event.preventDefault();
    const from = pages.findIndex((page) => page.id === dragId);
    setDragId(null);
    if (from >= 0 && from !== index) move(from, index);
  };

  // ছোট গোল button, চাপার জায়গা চারপাশে বাড়ানো (after:-inset)
  const smallButton = cn(
    "relative flex size-8 items-center justify-center rounded-full border bg-background after:absolute after:-inset-1.5 disabled:opacity-35",
    focusRing
  );

  return (
    <section aria-labelledby="script-title" className="flex flex-col gap-3 rounded-[10px] border-2 border-foreground/80 bg-card p-4 md:p-5">
      <div>
        <h2 id="script-title" className="text-[17px] font-bold md:text-[19px]">
          {labels.scriptTitle} · {fill(labels.pageCount, { count: num(pages.length) })}
        </h2>
        <p className="text-sm text-muted-foreground">{labels.scriptHint}</p>
      </div>

      <ol className="grid grid-cols-3 gap-3 sm:grid-cols-5">
        {pages.map((page, index) => {
          const number = num(index + 1);
          const preview = previews.get(page.id);
          return (
            <li
              key={page.id}
              draggable={!disabled}
              onDragStart={() => setDragId(page.id)}
              onDragEnd={() => setDragId(null)}
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => dropOn(event, index)}
              className={cn("flex flex-col gap-1.5", dragId === page.id && "opacity-50")}
            >
              <div className="relative">
                <div
                  className={cn(
                    "relative flex aspect-[3/4] flex-col items-center justify-end overflow-hidden rounded-lg border bg-muted pb-2 text-[13px]",
                    page.status === "failed" && "border-2 border-destructive"
                  )}
                >
                  {preview ? (
                    // ছবির object URL: next/image লাগে না, সাজানো ছবি (alt-এর দরকার নেই, নিচে "পাতা N")
                    <span aria-hidden="true" className="absolute inset-0 bg-cover bg-center" style={{ backgroundImage: `url(${preview})` }} />
                  ) : (
                    <span className="absolute inset-0 flex items-center justify-center text-muted-foreground">
                      {page.kind === "pdf" ? <FileTextIcon aria-hidden="true" className="size-7" /> : <ImageIcon aria-hidden="true" className="size-7" />}
                    </span>
                  )}
                  <span className="relative max-w-full truncate rounded bg-background/90 px-1.5 font-medium">
                    {page.kind === "pdf" ? page.name : fill(labels.page, { number })}
                  </span>
                  {page.status === "failed" && (
                    <button
                      type="button"
                      onClick={() => retry(page.id)}
                      disabled={disabled}
                      className={cn(
                        "absolute inset-0 flex flex-col items-center justify-center gap-1 bg-background/85 px-1 text-center text-[13px] font-semibold text-destructive",
                        focusRing
                      )}
                    >
                      <RotateCwIcon aria-hidden="true" className="size-5" />
                      <span>{labels.failed}</span>
                      <span className="underline">{labels.retry}</span>
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => remove(page.id)}
                  disabled={disabled}
                  aria-label={fill(labels.remove, { number })}
                  className={cn(smallButton, "absolute -top-2 -right-2 size-7 bg-foreground text-background")}
                >
                  <XIcon aria-hidden="true" className="size-4" />
                </button>
              </div>
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => move(index, index - 1)}
                  disabled={disabled || index === 0}
                  aria-label={fill(labels.moveEarlier, { number })}
                  className={smallButton}
                >
                  <ChevronLeftIcon aria-hidden="true" className="size-4" />
                </button>
                <button
                  type="button"
                  onClick={() => move(index, index + 1)}
                  disabled={disabled || index === pages.length - 1}
                  aria-label={fill(labels.moveLater, { number })}
                  className={smallButton}
                >
                  <ChevronRightIcon aria-hidden="true" className="size-4" />
                </button>
              </div>
            </li>
          );
        })}
        <li>
          <label
            className={cn(
              "flex aspect-[3/4] cursor-pointer flex-col items-center justify-center gap-1.5 rounded-lg border-[1.5px] border-dashed border-muted-foreground/70 text-center text-[13px] font-semibold hover:border-primary hover:text-primary has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-primary",
              disabled && "pointer-events-none opacity-50"
            )}
          >
            <input
              id={CAMERA_INPUT_ID}
              type="file"
              accept="image/jpeg,image/png"
              capture="environment"
              multiple
              disabled={disabled}
              onChange={onFiles}
              className="sr-only"
            />
            <CameraIcon aria-hidden="true" className="size-6" />
            {labels.camera}
          </label>
        </li>
      </ol>

      {errors.length > 0 && (
        <ul role="alert" className="text-sm font-medium text-destructive">
          {errors.map((error) => (
            <li key={error} className="break-words">
              {error}
            </li>
          ))}
        </ul>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <label className={cn(outlineButton, "cursor-pointer has-focus-visible:outline-2 has-focus-visible:outline-primary", disabled && "pointer-events-none opacity-50")}>
          <input type="file" accept={ACCEPT} multiple disabled={disabled} onChange={onFiles} aria-label={labels.choose} className="sr-only" />
          <FileTextIcon aria-hidden="true" className="size-5" />
          {labels.choose}
        </label>
        {pages.length > 1 && <span className="text-sm text-muted-foreground">{labels.orderHint}</span>}
      </div>

      <p className="flex items-start gap-2.5 rounded-lg bg-muted px-3.5 py-3 text-[15px]">
        <InfoIcon aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
        <span>{labels.deadline}</span>
      </p>
    </section>
  );
}
