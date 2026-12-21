"use client";

import { useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { CheckIcon, CircleCheckIcon, PencilIcon, SendIcon, SparklesIcon } from "lucide-react";
import { filledButton, outlineButton } from "@/components/common/buttons";
import { closeNibir, placeNibir } from "@/components/question-bank/nibir-store";
import { showQbToast } from "@/components/question-bank/qb-toast";
import { QbChangeView } from "@/components/qb-review/qb-change-view";
import { qbNibirTarget } from "@/components/qb-write/qb-nibir-talk";
import { QbRichField, type QbRichLabels } from "@/components/qb-write/qb-rich-field";
import { qbReportFix, qbReportNoError, type QbReportResult } from "@/lib/mock-data/question-bank-reports-actions";
import type { QbQuestionType, QbReviewContent, QbReviewField } from "@/lib/types";
import { cn } from "@/lib/utils";

export type QbReportItemLabels = {
  noError: string;
  nibir: string;
  fix: string;
  /** "ভুল নেই"-এর ঘর */
  why: { label: string; placeholder: string; hint: string; missing: string; cancel: string; send: string; sending: string };
  edit: {
    question: string;
    options: string;
    /** "অপশন {label}" */
    optionName: string;
    /** "{label} সঠিক উত্তর" */
    correct: string;
    /** উত্তর / ব্যাখ্যা (ধরন অনুযায়ী) */
    explanation: string;
    changed: string;
    changesNote: string;
    before: string;
    after: string;
    removed: string;
    added: string;
    correctChip: string;
    notify: string;
    approvalNote: string;
    cancel: string;
    save: string;
    saving: string;
  };
  letters: string[];
  done: { fixed: string; noError: string; failed: string; missing: string; unchanged: string; permission: string };
  rich: QbRichLabels;
};

type Mode = "view" | "fix" | "noError";

const changedFields = (from: QbReviewContent, to: QbReviewContent, mcq: boolean): QbReviewField[] => {
  const out: QbReviewField[] = [];
  if (to.text !== from.text) out.push("text");
  if (mcq && to.options.some((option, index) => option !== from.options[index])) out.push("options");
  if (mcq && to.answer !== from.answer) out.push("answer");
  if (to.explanation !== from.explanation) out.push("explanation");
  return out;
};

// Q-05 খোলা সারির কাজ (wireframe Q05-Reports/Fix/No-Error; spec §৭):
// - দেখা: server-এ বানানো `current` ("এখনকার উত্তর") আর `reports` (কে কী বলেছে, দায়িত্ব); নিচে তিনটা বোতাম।
// - "প্রশ্ন ঠিক করুন": "এখনকার উত্তর"-এর জায়গায় লেখার ঘর (Q-03-এর editor), বদলানো ঘরে "বদলেছে" চিহ্ন আর নিচে
//   শব্দ ধরে আগে-পরে (Q-04-এর `QbChangeView`); নিচে "যারা জানিয়েছে, তাদের জানান" টিক আর "ঠিক করে রাখুন"।
//   Super Admin ছাড়া কেউ হলে বদল অনুমোদনে যায় (লেখা দেখানো হয়)।
// - "নিবিড়কে বলুন": একই ঠিক করার অবস্থা, উত্তর/ব্যাখ্যার ঘরে নিবিড়ের কথার box খোলা (Q-04-এর মতো)।
// - "ভুল নেই": সারির ভেতরেই কারণের ঘর (বাধ্যতামূলক), "শিক্ষার্থীকে পাঠান"; আলাদা popup নেই।
// কাজ হলে toast আর page আবার আঁকা (সারি "ঠিক হয়েছে"-তে যায়)।
export function QbReportItem({
  id,
  type,
  content,
  current,
  reports,
  direct,
  showNibir,
  labels: l,
}: {
  id: string;
  type: QbQuestionType;
  content: QbReviewContent;
  current: ReactNode;
  reports: ReactNode;
  /** Super Admin: বদল সরাসরি bank-এ (অনুমোদন লাগে না) */
  direct: boolean;
  showNibir: boolean;
  labels: QbReportItemLabels;
}) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("view");
  const [draft, setDraft] = useState(content);
  const [notify, setNotify] = useState(true);
  const [why, setWhy] = useState("");
  const [whyError, setWhyError] = useState(false);
  const [pending, startTransition] = useTransition();
  const base = `rp-${id}`;
  const mcq = type === "mcq";
  const changed = changedFields(content, draft, mcq);
  const fill = (template: string, label: string) => template.replace("{label}", label);

  const finish = (result: QbReportResult, okText: string) => {
    if (result.ok) {
      closeNibir();
      showQbToast(okText);
      router.refresh();
      return;
    }
    const d = l.done;
    showQbToast(result.reason === "missing" ? d.missing : result.reason === "unchanged" ? d.unchanged : result.reason === "permission" ? d.permission : d.failed);
  };

  const startFix = (withNibir: boolean) => {
    setMode("fix");
    if (withNibir) placeNibir(qbNibirTarget(`${base}-explanation`), l.edit.explanation, undefined, true);
  };
  const cancelFix = () => {
    closeNibir();
    setDraft(content);
    setMode("view");
  };
  const save = () => {
    if (changed.length === 0) {
      showQbToast(l.done.unchanged);
      return;
    }
    startTransition(async () => {
      const edits = { text: draft.text, options: draft.options, answer: draft.answer, explanation: draft.explanation };
      finish(await qbReportFix(id, edits, notify), l.done.fixed);
    });
  };
  const send = () => {
    if (!why.trim()) {
      setWhyError(true);
      document.getElementById(`${base}-why`)?.focus();
      return;
    }
    startTransition(async () => finish(await qbReportNoError(id, why), l.done.noError));
  };

  const mark = (field: QbReviewField) =>
    changed.includes(field) && (
      <span className="ml-2 inline-flex items-center rounded-full bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary">{l.edit.changed}</span>
    );

  if (mode === "fix") {
    return (
      <>
        <div className="flex min-w-0 flex-col gap-1.5">
          <span id={`${base}-text-label`} className="text-sm font-semibold">
            {l.edit.question}
            {mark("text")}
          </span>
          <QbRichField
            id={`${base}-text`}
            labelledBy={`${base}-text-label`}
            value={draft.text}
            onChange={(html) => setDraft((value) => ({ ...value, text: html }))}
            name={l.edit.question}
            labels={l.rich}
          />
        </div>
        {mcq && (
          <fieldset className="flex min-w-0 flex-col gap-2">
            <legend className="mb-1.5 text-sm font-semibold">
              {l.edit.options}
              {(changed.includes("options") || changed.includes("answer")) && mark(changed.includes("options") ? "options" : "answer")}
            </legend>
            {draft.options.map((option, index) => {
              const letter = l.letters[index] ?? String(index + 1);
              return (
                <div key={index} className="flex min-w-0 items-start gap-2">
                  <label className="flex min-h-11 shrink-0 cursor-pointer items-center gap-2 rounded-[10px] border px-2.5 font-semibold has-checked:border-success has-checked:bg-success has-checked:text-success-foreground">
                    <input
                      type="radio"
                      name={`${base}-answer`}
                      checked={draft.answer === index}
                      onChange={() => setDraft((value) => ({ ...value, answer: index }))}
                      aria-label={fill(l.edit.correct, letter)}
                      className="size-4 accent-current"
                    />
                    <span aria-hidden="true">{letter}</span>
                  </label>
                  <div className="min-w-0 flex-1">
                    <QbRichField
                      id={`${base}-opt-${index}`}
                      label={fill(l.edit.optionName, letter)}
                      value={option}
                      multiline={false}
                      rows={1}
                      onChange={(html) => setDraft((value) => ({ ...value, options: value.options.map((item, at) => (at === index ? html : item)) }))}
                      labels={l.rich}
                    />
                  </div>
                </div>
              );
            })}
          </fieldset>
        )}
        <div className="flex min-w-0 flex-col gap-1.5">
          <span id={`${base}-explanation-label`} className="text-sm font-semibold">
            {l.edit.explanation}
            {mark("explanation")}
          </span>
          <QbRichField
            id={`${base}-explanation`}
            labelledBy={`${base}-explanation-label`}
            value={draft.explanation}
            rows={3}
            onChange={(html) => setDraft((value) => ({ ...value, explanation: html }))}
            name={l.edit.explanation}
            labels={l.rich}
          />
        </div>
        {changed.length > 0 && (
          <QbChangeView
            type={type}
            before={content}
            after={draft}
            changed={changed}
            letters={l.letters}
            labels={{
              note: l.edit.changesNote,
              now: l.edit.before,
              next: l.edit.after,
              removed: l.edit.removed,
              added: l.edit.added,
              explanation: l.edit.explanation,
              correct: l.edit.correctChip,
            }}
          />
        )}
        {reports}
        <div className="flex flex-col gap-3 border-t pt-4">
          {!direct && <p className="text-[13px] text-muted-foreground">{l.edit.approvalNote}</p>}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <label className="inline-flex min-h-11 min-w-0 cursor-pointer items-center gap-2.5 text-[15px]">
              <input type="checkbox" checked={notify} onChange={(event) => setNotify(event.target.checked)} className="size-5 shrink-0 accent-primary" />
              {l.edit.notify}
            </label>
            <span className="hidden flex-1 sm:block" />
            <div className="flex flex-wrap gap-2">
              <button type="button" className={outlineButton} onClick={cancelFix} disabled={pending}>
                {l.edit.cancel}
              </button>
              <button type="button" className={filledButton} onClick={save} disabled={pending}>
                <CheckIcon aria-hidden="true" className="size-[18px]" />
                {pending ? l.edit.saving : l.edit.save}
              </button>
            </div>
          </div>
        </div>
      </>
    );
  }

  if (mode === "noError") {
    return (
      <>
        {current}
        <fieldset className="flex min-w-0 flex-col gap-2.5 rounded-[10px] border border-primary/40 bg-primary/4 px-3.5 py-3.5">
          <label htmlFor={`${base}-why`} className="text-sm font-semibold">
            {l.why.label} <span className="text-destructive">*</span>
          </label>
          <textarea
            id={`${base}-why`}
            value={why}
            onChange={(event) => {
              setWhy(event.target.value);
              if (event.target.value.trim()) setWhyError(false);
            }}
            rows={2}
            maxLength={300}
            required
            aria-invalid={whyError || undefined}
            aria-describedby={`${base}-why-hint`}
            placeholder={l.why.placeholder}
            className={cn(
              "w-full rounded-[10px] border bg-background px-3 py-2.5 text-[15px] focus-visible:outline-2 focus-visible:outline-primary",
              whyError && "border-destructive"
            )}
          />
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <p id={`${base}-why-hint`} className={cn("min-w-0 flex-[1_1_220px] text-[13px]", whyError ? "text-destructive" : "text-muted-foreground")}>
              {whyError ? l.why.missing : l.why.hint}
            </p>
            <div className="flex flex-wrap gap-2">
              <button type="button" className={outlineButton} onClick={() => setMode("view")} disabled={pending}>
                {l.why.cancel}
              </button>
              <button type="button" className={filledButton} onClick={send} disabled={pending}>
                <SendIcon aria-hidden="true" className="size-[18px]" />
                {pending ? l.why.sending : l.why.send}
              </button>
            </div>
          </div>
        </fieldset>
        {reports}
      </>
    );
  }

  return (
    <>
      {current}
      {reports}
      <div className="flex flex-wrap gap-2">
        <button type="button" className={outlineButton} onClick={() => setMode("noError")}>
          <CircleCheckIcon aria-hidden="true" className="size-[18px]" />
          {l.noError}
        </button>
        {showNibir && (
          <button type="button" className={outlineButton} onClick={() => startFix(true)}>
            <SparklesIcon aria-hidden="true" className="size-[18px]" />
            {l.nibir}
          </button>
        )}
        <span className="hidden flex-1 sm:block" />
        <button type="button" className={filledButton} onClick={() => startFix(false)}>
          <PencilIcon aria-hidden="true" className="size-[18px]" />
          {l.fix}
        </button>
      </div>
    </>
  );
}
