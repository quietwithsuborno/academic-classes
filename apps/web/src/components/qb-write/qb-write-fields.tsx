"use client";

import { useState, type Dispatch, type ReactNode, type SetStateAction } from "react";
import { flushSync } from "react-dom";
import { PlusIcon, XIcon } from "lucide-react";
import { NibirFace } from "@/components/question-bank/nibir-face";
import { placeNibir } from "@/components/question-bank/nibir-store";
import { focusRing, outlineButton } from "@/components/common/buttons";
import { qbWriteSettings } from "@/config/site";
import {
  emptyQbSharedItem,
  qbHasExplanation,
  qbHasOptions,
  qbHasStem,
  qbMarksValue,
  type QbWriteForm,
  type QbWriteMissing,
} from "@/lib/qb-write";
import { qbRichIsBlank } from "@/lib/qb-rich";
import { cn } from "@/lib/utils";
import { qbNibirTarget } from "./qb-nibir-talk";
import { QbRichField, type QbRichLabels } from "./qb-rich-field";
import { AiMark } from "./qb-write-preview";

// Q-03 প্রতিটা ধরনের ছাঁচ (Q3-2, spec §৫ "ধরন বদলালে শুধু ছাঁচ বদলায়, editor একই")।
// - MCQ: অপশন (২ থেকে `maxOptions`), পাশে radio = ঠিক উত্তর, "অপশন যোগ করুন"
// - বহুপদী সমাপ্তিসূচক: i, ii, iii বাক্য (২ থেকে `maxStatements`), তারপর অপশনে বাক্যের মিল ("i ও ii" …)
// - অভিন্ন তথ্যভিত্তিক: উদ্দীপক, নিচে কয়েকটা MCQ (প্রতিটার নিজের ৪ অপশন আর উত্তর)
// - সৃজনশীল: উদ্দীপক, ক–ঘ অংশ, প্রতিটার নম্বর (মোট দেখায়) আর ঐচ্ছিক নমুনা উত্তর (wireframe Q03-CQ)
// - গাণিতিক সমস্যা: সমাধানের ধাপ (যোগ/বাদ) আর চূড়ান্ত উত্তর
// - সত্য/মিথ্যা: বাক্য, সত্য না মিথ্যা, ব্যাখ্যা
// - জ্ঞানমূলক / অনুধাবনমূলক / সংক্ষিপ্ত: প্রশ্ন আর উত্তর
// প্রতিটা লেখার ঘর `QbRichField` (Q3-3: focus-এ toolbar, লেখা HTML হিসেবে)।
// ব্যাখ্যা/সমাধানের ঘরে নিবিড় (Q3-6, wireframe Q03-Pin, D-247): "নিবিড়কে সমাধান লিখতে বলুন", লেখা ছোট হলে নিজে থেকে
// প্রস্তাব ("সমাধানে ধাপ কম। ২টা ধাপ যোগ করব?" হ্যাঁ / না), রাখলে পাশে "AI সলিউশন" চিহ্ন (ঘর পুরো খালি করলে যায়)।

export type QbFieldLabels = {
  question: string;
  stem: string;
  tfStatement: string;
  options: string;
  /** ক, খ, গ, ঘ, ঙ, চ */
  letters: string[];
  /** "{label} সঠিক উত্তর" */
  correct: string;
  /** নিবিড়ের কথার box-এ ঘরের নাম: "অপশন {label}", "বাক্য {label}" */
  optionName: string;
  statementName: string;
  addOption: string;
  /** "অপশন {label} বাদ দিন" */
  removeOption: string;
  statements: string;
  roman: string[];
  addStatement: string;
  removeStatement: string;
  multiHint: string;
  items: string;
  /** "প্রশ্ন {n}" */
  item: string;
  addItem: string;
  removeItem: string;
  parts: string;
  partKinds: string[];
  marks: string;
  /** "মোট {total} নম্বর" */
  total: string;
  addSample: string;
  sample: string;
  removeSample: string;
  steps: string;
  /** "ধাপ {n}" */
  step: string;
  addStep: string;
  removeStep: string;
  tfAnswer: string;
  tfTrue: string;
  tfFalse: string;
  explanation: string;
  answerField: string;
  finalAnswer: string;
  tfExplanation: string;
  /** ০–৯ (locale-এর অঙ্ক) */
  digits: string;
  rich: QbRichLabels;
  /** ব্যাখ্যার ঘরে নিবিড় (Q3-6) */
  nibir: {
    ask: string;
    /** নিবিড়কে পাঠানো কথা (কথার box-এ দেখায়) */
    askText: string;
    reply: string;
    /** Mock সমাধান, লাইন ধরে */
    solution: string[];
    suggestion: string;
    yes: string;
    no: string;
    stepsText: string;
    /** Mock: যোগ করা ২টা ধাপ */
    steps: string[];
    aiMark: string;
  };
};

const qbBox =
  "w-full min-w-0 rounded-[10px] border border-input bg-background px-3 py-2.5 text-[15px] aria-invalid:border-destructive";

const fill = (text: string, values: Record<string, string | number>) => text.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key] ?? ""));
const escapeHtml = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const linesHtml = (lines: string[]) => lines.map(escapeHtml).join("<br>");
/** tag বাদে লেখার দৈর্ঘ্য (ছোট সমাধান চেনা) */
const plainLength = (html: string) => html.replace(/<[^>]+>/g, "").replace(/&[a-z#0-9]+;/gi, " ").trim().length;

/** ছোট "বাদ দিন" (×) বোতাম, ৪৪px */
function RemoveButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className={cn("flex size-11 shrink-0 items-center justify-center rounded-[10px] text-muted-foreground hover:bg-accent hover:text-foreground", focusRing)}
    >
      <XIcon aria-hidden="true" className="size-[18px]" />
    </button>
  );
}

function AddButton({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className={cn(outlineButton, "self-start")}>
      <PlusIcon aria-hidden="true" className="size-[18px]" />
      {children}
    </button>
  );
}

/** ঠিক উত্তরের radio + অক্ষর (বাছলে সবুজ, `success`) */
function AnswerRadio({
  id,
  name,
  checked,
  onChange,
  label,
  letter,
  invalid,
}: {
  id: string;
  name: string;
  checked: boolean;
  onChange: () => void;
  label: string;
  letter: string;
  invalid?: boolean;
}) {
  return (
    <label
      className={cn(
        "flex min-h-11 shrink-0 cursor-pointer items-center gap-2 rounded-[10px] border px-2.5 font-semibold has-checked:border-success has-checked:bg-success has-checked:text-success-foreground",
        invalid && "border-destructive"
      )}
    >
      <input id={id} type="radio" name={name} checked={checked} onChange={onChange} aria-label={label} className="size-4 accent-current" />
      <span aria-hidden="true">{letter}</span>
    </label>
  );
}

export function QbTypeFields({
  form,
  setForm,
  invalid,
  labels: l,
}: {
  form: QbWriteForm;
  setForm: Dispatch<SetStateAction<QbWriteForm>>;
  invalid: (name: QbWriteMissing) => true | undefined;
  labels: QbFieldLabels;
}) {
  // নমুনা উত্তরের ঘর খোলা কিনা (লেখা থাকলে সবসময় খোলা)
  const [samples, setSamples] = useState<number[]>([]);
  // নিবিড়ের নিজে থেকে প্রস্তাব ("না" চাপলে বা মেনে নিলে আর দেখায় না)
  const [suggestOff, setSuggestOff] = useState(false);
  const s = qbWriteSettings;
  const type = form.type;
  const num = (value: number) => String(value).replace(/\d/g, (digit) => l.digits[Number(digit)] ?? digit);
  const blank = qbRichIsBlank;

  const patch = (next: Partial<QbWriteForm>) => setForm((current) => ({ ...current, ...next }));
  const editList = (key: "options" | "statements" | "steps", index: number, value: string) =>
    setForm((current) => ({ ...current, [key]: current[key].map((item, at) => (at === index ? value : item)) }));
  const dropAt = (key: "options" | "statements" | "steps", index: number) =>
    setForm((current) => {
      const next = { ...current, [key]: current[key].filter((_, at) => at !== index) };
      // অপশন বাদ গেলে ঠিক উত্তরের index সরে
      if (key === "options" && current.answer !== null) {
        next.answer = current.answer === index ? null : current.answer > index ? current.answer - 1 : current.answer;
      }
      return next;
    });
  const editItem = (index: number, next: Partial<QbWriteForm["items"][number]>) =>
    setForm((current) => ({ ...current, items: current.items.map((item, at) => (at === index ? { ...item, ...next } : item)) }));
  const editPart = (index: number, next: Partial<QbWriteForm["parts"][number]>) =>
    setForm((current) => ({ ...current, parts: current.parts.map((part, at) => (at === index ? { ...part, ...next } : part)) }));

  const totalMarks = form.parts.reduce((sum, part) => sum + (qbMarksValue(part.marks) ?? 0), 0);
  const explanationLabel =
    type === "math"
      ? l.finalAnswer
      : type === "trueFalse"
        ? l.tfExplanation
        : qbHasOptions(type) || type === "shared"
          ? l.explanation
          : l.answerField;

  // ব্যাখ্যার ঘরে নিবিড়: কথা পাঠিয়ে বদলটা ঘরে দেখানো (রাখলে `aiSolution`)
  const explanationBlank = blank(form.explanation);
  const askNibir = (text: string, next: string) =>
    placeNibir(
      qbNibirTarget("qw-explanation"),
      explanationLabel,
      { text, reply: l.nibir.reply, proposal: { old: explanationBlank ? "" : form.explanation, next } },
      true
    );
  const showSuggestion =
    s.showNibirSuggestions && !suggestOff && !explanationBlank && plainLength(form.explanation) < s.shortSolution;
  const textLabel = qbHasStem(type) ? l.stem : type === "trueFalse" ? l.tfStatement : l.question;

  return (
    <>
      <Field id="qw-text" label={textLabel} required>
        <QbRichField
          id="qw-text"
          name={textLabel}
          labelledBy="qw-text-label"
          rows={qbHasStem(type) ? 5 : 3}
          value={form.text}
          onChange={(html) => patch({ text: html })}
          required
          invalid={invalid("text")}
          labels={l.rich}
        />
      </Field>

      {/* বহুপদী: i, ii, iii */}
      {type === "multi" && (
        <fieldset className="flex min-w-0 flex-col gap-2.5">
          <legend className="mb-2 text-[15px] font-semibold">
            {l.statements} <span aria-hidden="true">*</span>
          </legend>
          {form.statements.map((value, index) => (
            <div key={index} className="flex items-center gap-2.5">
              <span aria-hidden="true" className="w-8 shrink-0 text-center font-semibold">
                {l.roman[index]}
              </span>
              <div className="min-w-0 flex-1">
                <QbRichField
                  id={`qw-statement-${index}`}
                  multiline={false}
                  value={value}
                  onChange={(html) => editList("statements", index, html)}
                  label={`${l.statements}: ${l.roman[index]}`}
                  name={fill(l.statementName, { label: l.roman[index] })}
                  invalid={(invalid("statements") && blank(value)) || undefined}
                  labels={l.rich}
                />
              </div>
              {form.statements.length > 2 && (
                <RemoveButton label={fill(l.removeStatement, { label: l.roman[index] })} onClick={() => dropAt("statements", index)} />
              )}
            </div>
          ))}
          {form.statements.length < s.maxStatements && (
            <AddButton onClick={() => patch({ statements: [...form.statements, ""] })}>{l.addStatement}</AddButton>
          )}
        </fieldset>
      )}

      {/* MCQ / বহুপদী: অপশন */}
      {qbHasOptions(type) && (
        <fieldset className="flex min-w-0 flex-col gap-2.5">
          <legend className="mb-2 text-[15px] font-semibold">
            {l.options} <span aria-hidden="true">*</span>
          </legend>
          {type === "multi" && <p className="-mt-1 text-sm text-muted-foreground">{l.multiHint}</p>}
          {form.options.map((value, index) => (
            <div key={index} className="flex items-center gap-2.5">
              <AnswerRadio
                id={`qw-answer-${index}`}
                name="qw-answer"
                checked={form.answer === index}
                onChange={() => patch({ answer: index })}
                label={fill(l.correct, { label: l.letters[index] })}
                letter={l.letters[index]}
                invalid={invalid("answer")}
              />
              <div className="min-w-0 flex-1">
                <QbRichField
                  id={`qw-option-${index}`}
                  multiline={false}
                  value={value}
                  onChange={(html) => editList("options", index, html)}
                  label={`${l.options}: ${l.letters[index]}`}
                  name={fill(l.optionName, { label: l.letters[index] })}
                  invalid={(invalid("options") && blank(value)) || undefined}
                  labels={l.rich}
                />
              </div>
              {form.options.length > 4 && (
                <RemoveButton label={fill(l.removeOption, { label: l.letters[index] })} onClick={() => dropAt("options", index)} />
              )}
            </div>
          ))}
          {form.options.length < s.maxOptions && (
            <AddButton onClick={() => patch({ options: [...form.options, ""] })}>{l.addOption}</AddButton>
          )}
        </fieldset>
      )}

      {/* অভিন্ন তথ্যভিত্তিক: উদ্দীপকের নিচের MCQ */}
      {type === "shared" && (
        <fieldset className="flex min-w-0 flex-col gap-3">
          <legend className="mb-2 text-[15px] font-semibold">
            {l.items} <span aria-hidden="true">*</span>
          </legend>
          <ol className="flex flex-col gap-3">
            {form.items.map((item, index) => (
              <li key={index} className="flex flex-col gap-2.5 rounded-[10px] border bg-card p-3.5">
                <div className="flex items-center gap-2">
                  <label id={`qw-item-${index}-label`} htmlFor={`qw-item-${index}-text`} className="flex-1 text-sm font-semibold">
                    {fill(l.item, { n: num(index + 1) })}
                  </label>
                  {form.items.length > 1 && (
                    <RemoveButton
                      label={fill(l.removeItem, { n: num(index + 1) })}
                      onClick={() => patch({ items: form.items.filter((_, at) => at !== index) })}
                    />
                  )}
                </div>
                <QbRichField
                  id={`qw-item-${index}-text`}
                  name={fill(l.item, { n: num(index + 1) })}
                  labelledBy={`qw-item-${index}-label`}
                  value={item.text}
                  onChange={(html) => editItem(index, { text: html })}
                  invalid={(invalid("items") && blank(item.text)) || undefined}
                  labels={l.rich}
                />
                {item.options.map((value, at) => (
                  <div key={at} className="flex items-center gap-2.5">
                    <AnswerRadio
                      id={`qw-item-${index}-answer-${at}`}
                      name={`qw-item-${index}-answer`}
                      checked={item.answer === at}
                      onChange={() => editItem(index, { answer: at })}
                      label={`${fill(l.item, { n: num(index + 1) })}: ${fill(l.correct, { label: l.letters[at] })}`}
                      letter={l.letters[at]}
                      invalid={invalid("items") && item.answer === null}
                    />
                    <div className="min-w-0 flex-1">
                      <QbRichField
                        id={`qw-item-${index}-option-${at}`}
                        multiline={false}
                        value={value}
                        onChange={(html) => editItem(index, { options: item.options.map((option, k) => (k === at ? html : option)) })}
                        label={`${fill(l.item, { n: num(index + 1) })}, ${l.options}: ${l.letters[at]}`}
                        name={`${fill(l.item, { n: num(index + 1) })}, ${fill(l.optionName, { label: l.letters[at] })}`}
                        invalid={(invalid("items") && blank(value)) || undefined}
                        labels={l.rich}
                      />
                    </div>
                  </div>
                ))}
              </li>
            ))}
          </ol>
          {form.items.length < s.maxSharedItems && (
            <AddButton onClick={() => patch({ items: [...form.items, emptyQbSharedItem()] })}>{l.addItem}</AddButton>
          )}
        </fieldset>
      )}

      {/* সৃজনশীল: ক–ঘ, নম্বর, নমুনা উত্তর */}
      {type === "cq" && (
        <fieldset className="flex min-w-0 flex-col gap-3">
          <legend className="mb-2 flex w-full flex-wrap items-baseline justify-between gap-2 text-[15px] font-semibold">
            <span>
              {l.parts} <span aria-hidden="true">*</span>
            </span>
            <span className="text-sm font-normal text-muted-foreground" aria-live="polite">
              {fill(l.total, { total: num(totalMarks) })}
            </span>
          </legend>
          <ol className="flex flex-col gap-3">
            {form.parts.map((part, index) => {
              const sampleOpen = part.sample !== "" || samples.includes(index);
              return (
                <li key={index} className="flex flex-col gap-2.5 rounded-[10px] border bg-card p-3.5">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                    <label id={`qw-part-${index}-label`} htmlFor={`qw-part-${index}`} className="flex-1 text-[15px] font-semibold">
                      {l.letters[index]} <span className="text-sm font-normal text-muted-foreground">{l.partKinds[index]}</span>
                    </label>
                    <label className="flex items-center gap-2 text-sm font-semibold text-muted-foreground">
                      {l.marks}
                      <input
                        id={`qw-marks-${index}`}
                        inputMode="numeric"
                        value={part.marks}
                        onChange={(event) => editPart(index, { marks: event.target.value })}
                        aria-invalid={(invalid("marks") && qbMarksValue(part.marks) === null) || undefined}
                        className={cn(qbBox, "h-11 w-16 py-0 text-center font-normal text-foreground")}
                      />
                    </label>
                  </div>
                  <QbRichField
                    id={`qw-part-${index}`}
                    name={`${l.parts}: ${l.letters[index]}`}
                    labelledBy={`qw-part-${index}-label`}
                    value={part.text}
                    onChange={(html) => editPart(index, { text: html })}
                    invalid={(invalid("parts") && blank(part.text)) || undefined}
                    labels={l.rich}
                  />
                  {sampleOpen ? (
                    <div className="flex flex-col gap-1.5">
                      <div className="flex items-center gap-2">
                        <label id={`qw-sample-${index}-label`} htmlFor={`qw-sample-${index}`} className="flex-1 text-sm font-semibold">
                          {l.sample}
                        </label>
                        <RemoveButton
                          label={`${l.letters[index]}: ${l.removeSample}`}
                          onClick={() => {
                            editPart(index, { sample: "" });
                            setSamples((current) => current.filter((at) => at !== index));
                          }}
                        />
                      </div>
                      <QbRichField
                        id={`qw-sample-${index}`}
                        name={`${l.letters[index]}: ${l.sample}`}
                        labelledBy={`qw-sample-${index}-label`}
                        rows={3}
                        value={part.sample}
                        onChange={(html) => editPart(index, { sample: html })}
                        labels={l.rich}
                      />
                    </div>
                  ) : (
                    <AddButton
                      onClick={() => {
                        // ঘর খুলে সাথে সাথে সেখানে focus (বোতামটা চলে যায়)
                        flushSync(() => setSamples((current) => [...current, index]));
                        document.getElementById(`qw-sample-${index}`)?.focus();
                      }}
                    >
                      {l.addSample}
                    </AddButton>
                  )}
                </li>
              );
            })}
          </ol>
        </fieldset>
      )}

      {/* গাণিতিক সমস্যা: ধাপ */}
      {type === "math" && (
        <fieldset className="flex min-w-0 flex-col gap-2.5">
          <legend className="mb-2 text-[15px] font-semibold">
            {l.steps} <span aria-hidden="true">*</span>
          </legend>
          <ol className="flex flex-col gap-2.5">
            {form.steps.map((value, index) => (
              <li key={index} className="flex items-start gap-2.5">
                <label id={`qw-step-${index}-label`} htmlFor={`qw-step-${index}`} className="mt-2.5 w-14 shrink-0 text-sm font-semibold">
                  {fill(l.step, { n: num(index + 1) })}
                </label>
                <div className="min-w-0 flex-1">
                  <QbRichField
                    id={`qw-step-${index}`}
                    name={fill(l.step, { n: num(index + 1) })}
                    labelledBy={`qw-step-${index}-label`}
                    value={value}
                    onChange={(html) => editList("steps", index, html)}
                    invalid={(invalid("steps") && blank(value)) || undefined}
                    labels={l.rich}
                  />
                </div>
                {form.steps.length > 1 && (
                  <RemoveButton label={fill(l.removeStep, { n: num(index + 1) })} onClick={() => dropAt("steps", index)} />
                )}
              </li>
            ))}
          </ol>
          {form.steps.length < s.maxSteps && <AddButton onClick={() => patch({ steps: [...form.steps, ""] })}>{l.addStep}</AddButton>}
        </fieldset>
      )}

      {/* সত্য/মিথ্যা */}
      {type === "trueFalse" && (
        <fieldset className="flex min-w-0 flex-col gap-2">
          <legend className="mb-2 text-[15px] font-semibold">
            {l.tfAnswer} <span aria-hidden="true">*</span>
          </legend>
          <div className="flex flex-wrap gap-2">
            {[l.tfTrue, l.tfFalse].map((label, index) => (
              <label
                key={label}
                className={cn(
                  "flex min-h-11 cursor-pointer items-center gap-2 rounded-[10px] border px-4 font-semibold has-checked:border-success has-checked:bg-success has-checked:text-success-foreground has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-primary",
                  invalid("answer") && "border-destructive"
                )}
              >
                <input
                  id={`qw-tf-${index}`}
                  type="radio"
                  name="qw-tf"
                  checked={form.answer === index}
                  onChange={() => patch({ answer: index })}
                  className="size-4 accent-current"
                />
                {label}
              </label>
            ))}
          </div>
        </fieldset>
      )}

      {qbHasExplanation(type) && (
        <Field
          id="qw-explanation"
          label={explanationLabel}
          required
          mark={form.aiSolution && s.showAiSolutionMark && !explanationBlank ? <AiMark label={l.nibir.aiMark} /> : null}
          action={
            s.showAskSolution ? (
              <button
                type="button"
                onClick={() =>
                  askNibir(l.nibir.askText, explanationBlank ? linesHtml(l.nibir.solution) : `${form.explanation}<br>${linesHtml(l.nibir.solution)}`)
                }
                className={cn(
                  "inline-flex min-h-11 items-center gap-1.5 rounded-full border border-primary/40 bg-secondary py-1 pr-3.5 pl-1.5 text-sm font-semibold text-primary hover:border-primary",
                  focusRing
                )}
              >
                <NibirFace className="size-7" />
                {l.nibir.ask}
              </button>
            ) : null
          }
        >
          {showSuggestion && (
            <p className="flex flex-wrap items-center gap-2 rounded-[10px] border border-dashed border-primary/50 bg-secondary/50 py-1 pr-1 pl-2 text-sm font-semibold">
              <NibirFace className="size-7" />
              <span className="min-w-0 flex-1">{l.nibir.suggestion}</span>
              <button
                type="button"
                onClick={() => {
                  setSuggestOff(true);
                  askNibir(l.nibir.stepsText, `${form.explanation}<br>${linesHtml(l.nibir.steps)}`);
                }}
                className={cn("min-h-11 rounded-lg bg-primary px-4 text-primary-foreground hover:bg-primary/90", focusRing)}
              >
                {l.nibir.yes}
              </button>
              <button
                type="button"
                onClick={() => setSuggestOff(true)}
                className={cn("min-h-11 rounded-lg px-4 hover:bg-background", focusRing)}
              >
                {l.nibir.no}
              </button>
            </p>
          )}
          <QbRichField
            id="qw-explanation"
            labelledBy="qw-explanation-label"
            name={explanationLabel}
            rows={type === "math" ? 2 : 4}
            value={form.explanation}
            // পুরো খালি করলে "AI সলিউশন" চিহ্ন যায় (নতুন করে লেখা = নিজের লেখা)
            onChange={(html) => patch(blank(html) ? { explanation: html, aiSolution: false } : { explanation: html })}
            onNibirKept={() => patch({ aiSolution: true })}
            required
            invalid={invalid("explanation")}
            labels={l.rich}
          />
        </Field>
      )}
    </>
  );
}

function Field({
  id,
  label,
  required,
  mark,
  action,
  children,
}: {
  id: string;
  label: string;
  required?: boolean;
  /** label-এর পাশে চিহ্ন ("AI সলিউশন") */
  mark?: ReactNode;
  /** ডানে বোতাম ("নিবিড়কে সমাধান লিখতে বলুন") */
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
        <label id={`${id}-label`} htmlFor={id} onClick={() => document.getElementById(id)?.focus()} className="text-[15px] font-semibold">
          {label} {required && <span aria-hidden="true">*</span>}
        </label>
        {mark}
        {action && <span className="ms-auto">{action}</span>}
      </div>
      {children}
    </div>
  );
}

/** বাকি ঘরের নাম থেকে কোন control-এ focus যাবে (ভুলের তালিকার বোতাম) */
export function qbFieldId(name: QbWriteMissing, form: QbWriteForm): string {
  const firstBlank = (list: string[]) => Math.max(0, list.findIndex(qbRichIsBlank));
  switch (name) {
    case "statements":
      return `qw-statement-${firstBlank(form.statements)}`;
    case "options":
      return `qw-option-${firstBlank(form.options)}`;
    case "answer":
      return form.type === "trueFalse" ? "qw-tf-0" : "qw-answer-0";
    case "items": {
      const index = Math.max(
        0,
        form.items.findIndex((item) => qbRichIsBlank(item.text) || item.options.some(qbRichIsBlank) || item.answer === null)
      );
      const item = form.items[index];
      if (!item || qbRichIsBlank(item.text)) return `qw-item-${index}-text`;
      const option = item.options.findIndex(qbRichIsBlank);
      return option >= 0 ? `qw-item-${index}-option-${option}` : `qw-item-${index}-answer-0`;
    }
    case "parts":
      return `qw-part-${firstBlank(form.parts.map((part) => part.text))}`;
    case "marks":
      return `qw-marks-${Math.max(0, form.parts.findIndex((part) => qbMarksValue(part.marks) === null))}`;
    case "steps":
      return `qw-step-${firstBlank(form.steps)}`;
    default:
      return `qw-${name}`;
  }
}
