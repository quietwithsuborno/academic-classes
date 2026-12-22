"use client";

import { useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { PlusIcon, Trash2Icon } from "lucide-react";
import { filledButton, focusRing, outlineButton } from "@/components/common/buttons";
import { QbAiDialog } from "@/components/qb-ai/qb-ai-dialog";
import { fillText } from "@/components/qb-ai/qb-ai-text";
import { QbPaperSortable } from "@/components/qb-papers/qb-paper-sortable";
import { focusAfterQbAction } from "@/components/qb-questions/qb-delete";
import { showQbToast } from "@/components/question-bank/qb-toast";
import { qbAddType, qbDeleteType, qbOrderTypes, qbToggleType } from "@/lib/mock-data/question-bank-catalog-actions";
import { cn } from "@/lib/utils";
import { qbTopicError, type QbTopicText } from "./qb-topic-text";

// Q-08 প্রশ্নের ধরন (spec §১০, wireframe Q08-Types)। হাতল টেনে ক্রম, চালু/বন্ধ switch, প্রশ্ন নেই এমন ধরনে "মুছুন"।
// বন্ধ ধরন Q-03-এ প্রশ্ন লেখার সময় দেখায় না; প্রশ্ন আছে এমন ধরন শুধু বন্ধ করা যায়।
// "ধরন যোগ করুন" dialog-এ নাম আর ছাঁচ। Switch-এর বদল সাথে সাথে দেখায় (optimistic), server না মানলে ফেরত যায় (refresh)।

export type QbTypeView = { id: string; name: string; template: string; custom: boolean; enabled: boolean; count: number; countText: string };

export function QbTypeBoard({
  heading,
  rows,
  showTemplates,
  text,
}: {
  /** শিরোনাম আর ছোট লেখা (server-এ বানানো); ডানে "ধরন যোগ করুন" (wireframe) */
  heading: ReactNode;
  rows: QbTypeView[];
  showTemplates: boolean;
  text: QbTopicText;
}) {
  const router = useRouter();
  const [order, setOrder] = useState(() => rows.map((row) => row.id));
  const [enabled, setEnabled] = useState(() => new Set(rows.filter((row) => row.enabled).map((row) => row.id)));
  const [adding, setAdding] = useState(false);
  const [isPending, startTransition] = useTransition();
  const byId = new Map(rows.map((row) => [row.id, row]));
  const ty = text.types;

  const move = (from: number, to: number) => {
    const next = [...order];
    const [id] = next.splice(from, 1);
    next.splice(to, 0, id);
    setOrder(next);
    startTransition(async () => {
      showQbToast(qbTopicError(await qbOrderTypes(next), text) ?? text.toast.ordered);
      router.refresh();
    });
  };

  const toggle = (row: QbTypeView) => {
    const on = !enabled.has(row.id);
    const next = new Set(enabled);
    if (on) next.add(row.id);
    else next.delete(row.id);
    setEnabled(next);
    startTransition(async () => {
      const problem = qbTopicError(await qbToggleType(row.id, on), text);
      if (problem) setEnabled(enabled);
      showQbToast(problem ?? fillText(on ? text.toast.typeOn : text.toast.typeOff, { name: row.name }));
      router.refresh();
    });
  };

  const remove = (row: QbTypeView) => {
    startTransition(async () => {
      const problem = qbTopicError(await qbDeleteType(row.id), text);
      showQbToast(problem ?? fillText(text.toast.typeDeleted, { name: row.name }));
      if (!problem) focusAfterQbAction();
      router.refresh();
    });
  };

  return (
    <div aria-busy={isPending} className="flex flex-col gap-3">
      <div className="mb-2 flex flex-wrap items-end justify-between gap-4">
        {heading}
        <button type="button" onClick={() => setAdding(true)} className={filledButton}>
          <PlusIcon aria-hidden="true" className="size-[18px]" />
          {ty.add}
        </button>
      </div>
      <div className="overflow-hidden rounded-[10px] border bg-card">
        <div aria-hidden="true" className="flex items-center gap-2 border-b bg-muted/60 py-2.5 pr-3 pl-12 text-sm font-semibold sm:gap-3">
          <span className="min-w-0 flex-[1_1_160px]">{ty.colType}</span>
          {showTemplates && <span className="hidden min-w-0 flex-[1.4_1_200px] md:block">{ty.colTemplate}</span>}
          <span className="w-10 text-right sm:w-20">{text.colQuestions}</span>
          <span className="w-12 text-center sm:w-14">{ty.colOn}</span>
          <span className="w-11 sm:w-[104px]" />
        </div>
        <QbPaperSortable
          ids={order}
          onMove={move}
          handleLabel={(index) => fillText(text.handle, { name: byId.get(order[index])?.name ?? "" })}
          className="divide-y"
          rowClassName="items-center gap-1 py-1.5 pr-3 pl-2"
          render={(id) => {
            const row = byId.get(id);
            if (!row) return null;
            const on = enabled.has(id);
            return (
              <div className={cn("flex min-w-0 flex-1 items-center gap-2 sm:gap-3", !on && "text-muted-foreground")}>
                <div className="flex min-w-0 flex-[1_1_160px] flex-col py-1.5">
                  <span className="font-semibold">
                    {row.name}
                    {row.custom && <span className="ml-2 rounded-full bg-muted px-2 py-0.5 text-xs font-semibold text-muted-foreground">{ty.custom}</span>}
                  </span>
                  {/* ফোনে ছাঁচ নামের নিচে */}
                  {showTemplates && row.template && <span className="text-[13px] text-muted-foreground md:hidden">{row.template}</span>}
                </div>
                {showTemplates && <span className="hidden min-w-0 flex-[1.4_1_200px] text-[15px] text-muted-foreground md:block">{row.template}</span>}
                <span className="w-10 shrink-0 text-right text-[15px] tabular-nums sm:w-20">{row.countText}</span>
                <span className="flex w-12 shrink-0 justify-center sm:w-14">
                  <button
                    type="button"
                    role="switch"
                    aria-checked={on}
                    aria-label={fillText(ty.switchLabel, { name: row.name })}
                    onClick={() => toggle(row)}
                    className={cn("flex h-11 w-12 items-center justify-center rounded-md sm:w-14", focusRing)}
                  >
                    <span aria-hidden="true" className={cn("relative h-[26px] w-11 rounded-full transition-colors motion-reduce:transition-none", on ? "bg-primary" : "bg-input")}>
                      <span
                        className={cn(
                          "absolute top-[3px] left-[3px] size-5 rounded-full bg-white shadow-sm transition-transform motion-reduce:transition-none",
                          on && "translate-x-[18px]"
                        )}
                      />
                    </span>
                  </button>
                </span>
                <span className="flex w-11 shrink-0 justify-end sm:w-[104px]">
                  {row.count === 0 && (
                    <button
                      type="button"
                      onClick={() => remove(row)}
                      aria-label={fillText(text.deleteLabel, { name: row.name })}
                      className={cn(outlineButton, "w-11 px-0 sm:w-auto sm:px-3")}
                    >
                      <Trash2Icon aria-hidden="true" className="size-[18px]" />
                      <span className="max-sm:sr-only">{text.delete}</span>
                    </button>
                  )}
                </span>
              </div>
            );
          }}
        />
      </div>
      <p className="text-[13px] text-muted-foreground">{ty.note}</p>

      {adding && <QbTypeAdd text={text} onClose={() => setAdding(false)} />}
    </div>
  );
}

function QbTypeAdd({ text, onClose }: { text: QbTopicText; onClose: () => void }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [template, setTemplate] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const ty = text.types;
  const field =
    "min-h-11 w-full rounded-[10px] border border-input bg-background px-3 text-[15px] outline-none focus-visible:border-primary focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary aria-invalid:border-destructive";

  const submit = () => {
    startTransition(async () => {
      const problem = qbTopicError(await qbAddType(name, template), text);
      if (problem) {
        setError(problem);
        return;
      }
      onClose();
      showQbToast(fillText(text.toast.typeAdded, { name: name.trim() }));
      router.refresh();
    });
  };

  return (
    <QbAiDialog open onClose={onClose} title={ty.addTitle} description={ty.addDesc} closeLabel={text.remove.close}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
        className="flex flex-col gap-4"
      >
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-semibold">
            {ty.name} <span aria-hidden="true" className="text-primary">*</span>
          </span>
          <input
            // dialog খুললেই নাম লেখা যায়
            autoFocus
            value={name}
            required
            maxLength={80}
            placeholder={ty.namePh}
            aria-invalid={error ? true : undefined}
            onChange={(event) => {
              setName(event.target.value);
              setError(null);
            }}
            className={field}
          />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-semibold">{ty.template}</span>
          <input value={template} maxLength={120} placeholder={ty.templatePh} onChange={(event) => setTemplate(event.target.value)} className={field} />
        </label>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" onClick={onClose} className={outlineButton}>
            {ty.cancel}
          </button>
          <button type="submit" disabled={isPending} className={filledButton}>
            <PlusIcon aria-hidden="true" className="size-[18px]" />
            {isPending ? text.saving : ty.submit}
          </button>
        </div>
      </form>
    </QbAiDialog>
  );
}
