"use client";

import { useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { CheckIcon, PencilIcon, SparklesIcon, Undo2Icon } from "lucide-react";
import { filledButton, focusRing, outlineButton } from "@/components/common/buttons";
import { closeNibir, getNibir, placeNibir } from "@/components/question-bank/nibir-store";
import { showQbToast } from "@/components/question-bank/qb-toast";
import { qbNibirTarget } from "@/components/qb-write/qb-nibir-talk";
import { QbRichField, type QbRichLabels } from "@/components/qb-write/qb-rich-field";
import { qbApproveQuestion, qbReturnQuestion, type QbReviewResult } from "@/lib/mock-data/question-bank-review-actions";
import type { QbQuestionType, QbReviewContent } from "@/lib/types";
import { cn } from "@/lib/utils";

export type QbReviewItemLabels = {
  nibir: string;
  edit: string;
  /** "Editor-কে ফেরত দিন" (role বসানো) */
  returnTo: string;
  approve: string;
  approving: string;
  cancelEdit: string;
  approveEdited: string;
  question: string;
  options: string;
  /** "অপশন {label}" */
  optionName: string;
  /** "{label} সঠিক উত্তর" */
  correct: string;
  /** ব্যাখ্যা / উত্তর (ধরন অনুযায়ী) */
  explanation: string;
  letters: string[];
  ret: {
    title: string;
    reasonsLabel: string;
    reasons: { key: string; label: string }[];
    note: string;
    placeholder: string;
    hint: string;
    cancel: string;
    send: string;
    noteMissing: string;
  };
  /** pendingNibir: নিবিড়ের বদল রাখা/বাতিল না করে অনুমোদন চাপলে */
  done: { approved: string; returned: string; failed: string; missing: string; permission: string; pendingNibir: string };
  rich: QbRichLabels;
};

type Mode = "view" | "edit" | "return";

// Q-04 খোলা সারির কাজ (wireframe Q04-Review/Nibir/Return):
// - দেখা: server-এ বানানো `view` (অপশন, ব্যাখ্যা, আগে-পরে) আর `info`; নিচে চারটা বোতাম।
// - "নিজে ঠিক করুন": Q-03-এর লেখার ঘর (সমীকরণ, ছবি, নিবিড় সব), "ঠিক করে অনুমোদন করুন" বদলসহ পাঠায়।
// - "নিবিড়কে বলুন": একই ঠিক করার অবস্থা, আর ব্যাখ্যার ঘরে নিবিড়ের কথার box খোলা (Q3-6-এর inline নিবিড়)।
// - "…-কে ফেরত দিন": কারণের chip (একাধিক) আর "কী ঠিক করতে হবে" (বাধ্যতামূলক)।
// অনুমোদন/ফেরত হলে toast আর page আবার আঁকা (cookie বদলায়, সারি চলে যায়)।
export function QbReviewItem({
  id,
  type,
  content,
  view,
  info,
  showReasons,
  labels: l,
}: {
  id: string;
  type: QbQuestionType;
  content: QbReviewContent;
  view: ReactNode;
  info: ReactNode;
  showReasons: boolean;
  labels: QbReviewItemLabels;
}) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("view");
  const [draft, setDraft] = useState(content);
  const [why, setWhy] = useState<string[]>([]);
  const [note, setNote] = useState("");
  const [noteError, setNoteError] = useState(false);
  const [pending, startTransition] = useTransition();
  const base = `rv-${id}`;
  const mcq = type === "mcq";

  const finish = (result: QbReviewResult, okText: string) => {
    if (result.ok) {
      closeNibir();
      showQbToast(okText);
      router.refresh();
      return;
    }
    showQbToast(result.reason === "missing" ? l.done.missing : result.reason === "permission" ? l.done.permission : l.done.failed);
  };

  const approve = () => {
    // নিবিড়ের বদল দেখানো অবস্থায় অনুমোদন চাপলে আগের লেখা যেত (রাখা হয়নি বলে) — তাই আগে রাখা/বাতিল করতে বলা
    if (mode === "edit") {
      const waiting = getNibir().pins.find((pin) => pin.proposal && pin.targetId.startsWith(qbNibirTarget(`${base}-`)));
      if (waiting) {
        showQbToast(l.done.pendingNibir);
        document.getElementById(waiting.targetId.slice(qbNibirTarget("").length))?.focus();
        return;
      }
    }
    startTransition(async () => {
      const edits = mode === "edit" ? { text: draft.text, options: draft.options, answer: draft.answer, explanation: draft.explanation } : null;
      finish(await qbApproveQuestion(id, edits), l.done.approved);
    });
  };

  const sendReturn = () => {
    if (!note.trim()) {
      setNoteError(true);
      document.getElementById(`${base}-note`)?.focus();
      return;
    }
    startTransition(async () => finish(await qbReturnQuestion(id, why, note), l.done.returned));
  };

  const startEdit = (withNibir: boolean) => {
    setMode("edit");
    if (withNibir) placeNibir(qbNibirTarget(`${base}-explanation`), l.explanation, undefined, true);
  };
  const cancelEdit = () => {
    closeNibir();
    setDraft(content);
    setMode("view");
  };
  const fill = (template: string, label: string) => template.replace("{label}", label);

  if (mode === "return") {
    return (
      <>
        {view}
        <fieldset className="flex min-w-0 flex-col gap-3 rounded-[10px] border border-primary/40 bg-primary/4 px-3.5 py-3.5">
          <legend className="px-1 font-semibold">{l.ret.title}</legend>
          {showReasons && (
            <div role="group" aria-label={l.ret.reasonsLabel} className="flex flex-wrap gap-2">
              {l.ret.reasons.map((reason) => {
                const on = why.includes(reason.key);
                return (
                  <button
                    key={reason.key}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setWhy((list) => (on ? list.filter((item) => item !== reason.key) : [...list, reason.key]))}
                    className={cn(
                      "inline-flex min-h-11 items-center gap-1.5 rounded-full border px-3.5 text-[15px] transition-colors motion-reduce:transition-none",
                      on ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:border-primary",
                      focusRing
                    )}
                  >
                    {on && <CheckIcon aria-hidden="true" className="size-4" />}
                    {reason.label}
                  </button>
                );
              })}
            </div>
          )}
          <label htmlFor={`${base}-note`} className="text-sm font-semibold">
            {l.ret.note} <span className="text-destructive">*</span>
          </label>
          <textarea
            id={`${base}-note`}
            value={note}
            onChange={(event) => {
              setNote(event.target.value);
              if (event.target.value.trim()) setNoteError(false);
            }}
            rows={2}
            maxLength={300}
            required
            aria-invalid={noteError || undefined}
            aria-describedby={`${base}-note-hint`}
            placeholder={l.ret.placeholder}
            className={cn(
              "w-full rounded-[10px] border bg-background px-3 py-2.5 text-[15px] focus-visible:outline-2 focus-visible:outline-primary",
              noteError && "border-destructive"
            )}
          />
          <p id={`${base}-note-hint`} className={cn("text-[13px]", noteError ? "text-destructive" : "text-muted-foreground")}>
            {noteError ? l.ret.noteMissing : l.ret.hint}
          </p>
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" className={outlineButton} onClick={() => setMode("view")} disabled={pending}>
              {l.ret.cancel}
            </button>
            <button type="button" className={filledButton} onClick={sendReturn} disabled={pending}>
              <Undo2Icon aria-hidden="true" className="size-[18px]" />
              {l.ret.send}
            </button>
          </div>
        </fieldset>
      </>
    );
  }

  if (mode === "edit") {
    return (
      <>
        <div className="flex min-w-0 flex-col gap-1.5">
          <span id={`${base}-text-label`} className="text-sm font-semibold">
            {l.question}
          </span>
          <QbRichField
            id={`${base}-text`}
            labelledBy={`${base}-text-label`}
            value={draft.text}
            onChange={(html) => setDraft((value) => ({ ...value, text: html }))}
            name={l.question}
            labels={l.rich}
          />
        </div>
        {mcq && (
          <fieldset className="flex min-w-0 flex-col gap-2">
            <legend className="mb-1.5 text-sm font-semibold">{l.options}</legend>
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
                      aria-label={fill(l.correct, letter)}
                      className="size-4 accent-current"
                    />
                    <span aria-hidden="true">{letter}</span>
                  </label>
                  <div className="min-w-0 flex-1">
                    <QbRichField
                      id={`${base}-opt-${index}`}
                      label={fill(l.optionName, letter)}
                      value={option}
                      multiline={false}
                      rows={1}
                      onChange={(html) =>
                        setDraft((value) => ({ ...value, options: value.options.map((item, at) => (at === index ? html : item)) }))
                      }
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
            {l.explanation}
          </span>
          <QbRichField
            id={`${base}-explanation`}
            labelledBy={`${base}-explanation-label`}
            value={draft.explanation}
            rows={3}
            onChange={(html) => setDraft((value) => ({ ...value, explanation: html }))}
            name={l.explanation}
            labels={l.rich}
          />
        </div>
        {info}
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" className={outlineButton} onClick={cancelEdit} disabled={pending}>
            {l.cancelEdit}
          </button>
          <button type="button" className={filledButton} onClick={approve} disabled={pending}>
            <CheckIcon aria-hidden="true" className="size-[18px]" />
            {pending ? l.approving : l.approveEdited}
          </button>
        </div>
      </>
    );
  }

  return (
    <>
      {view}
      {info}
      <div className="flex flex-wrap gap-2">
        <button type="button" className={outlineButton} onClick={() => startEdit(true)}>
          <SparklesIcon aria-hidden="true" className="size-[18px]" />
          {l.nibir}
        </button>
        <button type="button" className={outlineButton} onClick={() => startEdit(false)}>
          <PencilIcon aria-hidden="true" className="size-[18px]" />
          {l.edit}
        </button>
        <span className="hidden flex-1 sm:block" />
        <button type="button" className={outlineButton} onClick={() => setMode("return")}>
          <Undo2Icon aria-hidden="true" className="size-[18px]" />
          {l.returnTo}
        </button>
        <button type="button" className={filledButton} onClick={approve} disabled={pending}>
          <CheckIcon aria-hidden="true" className="size-[18px]" />
          {pending ? l.approving : l.approve}
        </button>
      </div>
    </>
  );
}
