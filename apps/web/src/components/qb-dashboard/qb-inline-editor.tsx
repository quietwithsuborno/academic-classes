"use client";

import { useId, useRef, useState, useTransition } from "react";
import { flushSync } from "react-dom";
import { useRouter } from "next/navigation";
import { SendIcon } from "lucide-react";
import { filledButton, focusRing, outlineButton } from "@/components/common/buttons";
import { NibirFace } from "@/components/question-bank/nibir-face";
import { placeNibir } from "@/components/question-bank/nibir-store";
import { NibirTarget, type NibirTargetLabels } from "@/components/question-bank/nibir-target";
import { showQbToast } from "@/components/question-bank/qb-toast";
import { qbKeepDraft, qbSubmitQuestion } from "@/lib/mock-data/question-bank-actions";
import { qbMissingFields, type QbMissingField } from "@/lib/qb-question";
import type { QbCatalog, QbEditableQuestion } from "@/lib/types";
import { cn } from "@/lib/utils";

export type QbInlineEditorLabels = {
  question: string;
  stem: string;
  options: string;
  optionLabels: string[];
  /** "ক সঠিক উত্তর" … (radio-র পড়ার নাম) */
  correctLabels: string[];
  explanation: string;
  answer: string;
  parts: string;
  partLabels: string[];
  notWritten: string;
  className: string;
  subject: string;
  chapter: string;
  topic: string;
  notChosen: string;
  required: string;
  keepDraft: string;
  submit: string;
  draftKept: string;
  submitted: string;
  missing: Record<QbMissingField, string>;
  failed: string;
  /** নিবিড় যে ঘরে বসতে পারে: text, opt0–3, explanation, part0–3, topic */
  nibir: Record<NibirField, NibirTargetLabels>;
  /** নিবিড়ের প্রস্তাব-chip (wireframe Main/Q01-Draft): চাপলে সেই ঘরে নিবিড় বসে আর কথাটা পাঠায় */
  chips: { field: NibirField; text: string }[];
  /** Mock: নিবিড়ের উত্তর */
  nibirReply: string;
};

export type NibirField = "text" | "opt0" | "opt1" | "opt2" | "opt3" | "explanation" | "part0" | "part1" | "part2" | "part3" | "topic";

const field =
  "w-full rounded-[10px] border border-input bg-background px-3 py-2.5 text-[15px] leading-relaxed outline-none transition-colors focus-visible:border-primary focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary motion-reduce:transition-none aria-invalid:border-destructive";
const labelText = "text-sm font-semibold text-muted-foreground";

// Q-01-এর সারির ভেতরের এডিট (spec 3.1, wireframe Main/Q01-Draft): ফেরত আসা বা খসড়া প্রশ্ন সেখানেই ঠিক করে পাঠানো।
// ঘরগুলো এখন সাধারণ লেখার ঘর; সমীকরণ/ছবি/ফন্টের toolbar-ওয়ালা editor Q-03-এ বানিয়ে এখানেও বসবে (spec 2.৫)।
// পাঠানোর আগে বাকি ঘর যাচাই: প্রথম বাকি ঘরে focus, নিচে লাল লেখা (server-ও আবার যাচাই করে)।
export function QbInlineEditor({
  question,
  catalog,
  showMeta,
  labels,
}: {
  question: QbEditableQuestion;
  catalog: QbCatalog;
  /** খসড়ায় শ্রেণি/বিষয়/অধ্যায়/টপিক বাছা যায় (wireframe Q01-Draft); ফেরতে না */
  showMeta: boolean;
  labels: QbInlineEditorLabels;
}) {
  const router = useRouter();
  const uid = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const [draft, setDraft] = useState(question);
  const [errors, setErrors] = useState<QbMissingField[]>([]);
  const [isPending, startTransition] = useTransition();
  const set = <K extends keyof QbEditableQuestion>(key: K, value: QbEditableQuestion[K]) =>
    setDraft((current) => ({ ...current, [key]: value }));
  const setAt = (key: "options" | "parts", index: number, value: string) =>
    setDraft((current) => ({ ...current, [key]: current[key].map((item, i) => (i === index ? value : item)) }));

  const target = (name: NibirField) => `${draft.id}:${name}`;
  const subject = catalog.subjects.find((item) => item.id === draft.subjectId);
  const chapter = subject?.chapters.find((item) => item.id === draft.chapterId);
  const invalid = (name: QbMissingField) => errors.includes(name);
  const errorId = (name: QbMissingField) => `${uid}-${name}-error`;
  const errorText = (name: QbMissingField) =>
    invalid(name) ? (
      <p id={errorId(name)} className="text-sm font-medium text-destructive">
        {labels.missing[name]}
      </p>
    ) : null;

  const submit = () => {
    const missing = qbMissingFields(draft);
    // flushSync: লাল দাগ (aria-invalid) DOM-এ বসার পরেই প্রথম বাকি ঘর খোঁজা যায়
    flushSync(() => setErrors(missing));
    if (missing.length > 0) {
      // প্রথম বাকি ঘরে focus (DOM-এর ক্রমে)
      formRef.current?.querySelector<HTMLElement>("[aria-invalid=true], [data-invalid]")?.focus();
      return;
    }
    startTransition(async () => {
      const result = await qbSubmitQuestion(draft.id, draft);
      if (!result.ok) {
        setErrors(result.missing as QbMissingField[]);
        if (result.missing.length === 0) showQbToast(labels.failed);
        return;
      }
      showQbToast(labels.submitted);
      router.refresh();
    });
  };

  const keep = () => {
    startTransition(async () => {
      showQbToast((await qbKeepDraft(draft.id)) ? labels.draftKept : labels.failed);
    });
  };

  return (
    <form
      ref={formRef}
      noValidate
      aria-busy={isPending}
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
      className="flex flex-col gap-4"
    >
      <NibirTarget targetId={target("text")} labels={labels.nibir.text}>
      <label className="flex flex-col gap-1.5">
        <span className={labelText}>{draft.type === "cq" ? labels.stem : labels.question}</span>
        <textarea
          rows={2}
          value={draft.text}
          onChange={(event) => set("text", event.target.value)}
          aria-invalid={invalid("text")}
          aria-describedby={invalid("text") ? errorId("text") : undefined}
          className={field}
        />
        {errorText("text")}
      </label>
      </NibirTarget>

      {draft.type === "mcq" && (
        <fieldset className="flex flex-col gap-2">
          <legend className={cn(labelText, "mb-1.5")}>{labels.options}</legend>
          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
            {draft.options.map((option, index) => (
              <NibirTarget key={index} targetId={target(`opt${index}` as NibirField)} labels={labels.nibir[`opt${index}` as NibirField]} className="flex items-center gap-2.5">
                <label className="flex min-h-11 shrink-0 cursor-pointer items-center gap-2 font-bold">
                  <input
                    type="radio"
                    name={`${uid}-answer`}
                    checked={draft.answer === index}
                    onChange={() => set("answer", index)}
                    aria-label={labels.correctLabels[index]}
                    aria-describedby={invalid("answer") ? errorId("answer") : undefined}
                    data-invalid={invalid("answer") || undefined}
                    className="size-5 accent-primary"
                  />
                  {labels.optionLabels[index]}
                </label>
                <input
                  value={option}
                  onChange={(event) => setAt("options", index, event.target.value)}
                  aria-label={`${labels.options}: ${labels.optionLabels[index]}`}
                  aria-invalid={invalid("options") && option.trim() === ""}
                  className={cn(field, "min-h-11", draft.answer === index && "border-primary")}
                />
              </NibirTarget>
            ))}
          </div>
          {errorText("options")}
          {errorText("answer")}
        </fieldset>
      )}

      {draft.type === "cq" && (
        <fieldset className="flex flex-col gap-2.5">
          <legend className={cn(labelText, "mb-1.5")}>{labels.parts}</legend>
          {draft.parts.map((part, index) => (
            <NibirTarget key={index} targetId={target(`part${index}` as NibirField)} labels={labels.nibir[`part${index}` as NibirField]}>
            <label className="flex items-start gap-2.5">
              <span className="mt-2.5 w-5 shrink-0 font-bold">{labels.partLabels[index]}</span>
              <input
                value={part}
                placeholder={part === "" ? labels.notWritten : undefined}
                onChange={(event) => setAt("parts", index, event.target.value)}
                aria-invalid={invalid("parts") && part.trim() === ""}
                className={cn(field, "min-h-11")}
              />
            </label>
            </NibirTarget>
          ))}
          {errorText("parts")}
        </fieldset>
      )}

      {draft.type !== "cq" && (
        <NibirTarget targetId={target("explanation")} labels={labels.nibir.explanation}>
        <label className="flex flex-col gap-1.5">
          <span className={labelText}>
            {draft.type === "mcq" ? labels.explanation : labels.answer}
            {showMeta && <span aria-hidden="true"> *</span>}
          </span>
          <textarea
            rows={2}
            value={draft.explanation}
            placeholder={labels.notWritten}
            onChange={(event) => set("explanation", event.target.value)}
            aria-invalid={invalid("explanation")}
            aria-describedby={invalid("explanation") ? errorId("explanation") : undefined}
            className={field}
          />
          {errorText("explanation")}
        </label>
        </NibirTarget>
      )}

      {showMeta && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Select label={labels.className} value={draft.classId} onChange={(value) => set("classId", value)}>
            {catalog.classes.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </Select>
          <Select
            label={labels.subject}
            value={draft.subjectId}
            onChange={(value) => setDraft((current) => ({ ...current, subjectId: value, chapterId: "", topicId: null }))}
          >
            {catalog.subjects
              .filter((item) => item.classId === draft.classId)
              .map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
          </Select>
          <Select
            label={labels.chapter}
            value={draft.chapterId}
            onChange={(value) => setDraft((current) => ({ ...current, chapterId: value, topicId: null }))}
          >
            <option value="">{labels.notChosen}</option>
            {subject?.chapters.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </Select>
          <NibirTarget targetId={target("topic")} labels={labels.nibir.topic}>
          <Select
            label={`${labels.topic} *`}
            value={draft.topicId ?? ""}
            onChange={(value) => set("topicId", value || null)}
            invalid={invalid("topic")}
            errorId={errorId("topic")}
          >
            <option value="">{labels.notChosen}</option>
            {chapter?.topics.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </Select>
          </NibirTarget>
          <div className="sm:col-span-2 xl:col-span-4">{errorText("topic")}</div>
        </div>
      )}

      {labels.chips.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {labels.chips.map((chip) => (
            <li key={chip.field + chip.text}>
              <button
                type="button"
                onClick={() =>
                  placeNibir(target(chip.field), labels.nibir[chip.field].name, { text: chip.text, reply: labels.nibirReply })
                }
                className={cn(
                  "inline-flex min-h-11 items-center gap-1.5 rounded-full border border-primary/40 bg-secondary py-1 pr-3.5 pl-1.5 text-sm font-semibold text-primary hover:border-primary",
                  focusRing
                )}
              >
                <NibirFace className="size-7" />
                {chip.text}
              </button>
            </li>
          ))}
        </ul>
      )}

      {showMeta && <p className="text-xs text-muted-foreground">{labels.required}</p>}

      <div className="flex flex-wrap justify-end gap-2 border-t pt-4">
        <button type="button" onClick={keep} disabled={isPending} className={outlineButton}>
          {labels.keepDraft}
        </button>
        <button type="submit" disabled={isPending} className={filledButton}>
          <SendIcon aria-hidden="true" className="size-[18px]" />
          {labels.submit}
        </button>
      </div>
    </form>
  );
}

function Select({
  label,
  value,
  onChange,
  invalid = false,
  errorId,
  children,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  invalid?: boolean;
  errorId?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="flex min-w-0 flex-col gap-1.5">
      <span className={labelText}>{label}</span>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={invalid}
        aria-describedby={invalid ? errorId : undefined}
        className={cn(field, "min-h-11 py-2")}
      >
        {children}
      </select>
    </label>
  );
}
