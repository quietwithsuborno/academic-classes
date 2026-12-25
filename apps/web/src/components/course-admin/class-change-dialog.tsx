"use client";

import { useEffect, useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { filledButton, outlineButton } from "@/components/common/buttons";
import { QbAiDialog } from "@/components/qb-ai/qb-ai-dialog";
import { QbSelect } from "@/components/qb-papers/qb-paper-fields";
import { showQbToast } from "@/components/question-bank/qb-toast";
import type { Locale } from "@/i18n/config";
import { api } from "@/lib/api/client";
import { answerTime, ask } from "@/lib/api/staff-call";
import type { ClassChangePlan } from "@/lib/api/staff-types";
import { localize } from "@/lib/localized";
import { useEditor } from "./editor-context";

/** বিষয় ধরে সিদ্ধান্ত: নতুন বিষয়ের id, null মানে সরানো, undefined মানে এখনো ঠিক হয়নি */
type Decisions = Record<string, string | null | undefined>;

// G-23 খসড়া কোর্সের শ্রেণি বদল (AS-B07)। API নাম দেখে বিষয়গুলো মিলিয়ে দেয়; যেটা মেলেনি সেটাই মানুষ ঠিক করেন।
export function ClassChangeDialog({ gradeId, gradeName, onClose }: { gradeId: string; gradeName: string; onClose: () => void }) {
  const t = useTranslations("CourseAdmin.classChange");
  const tc = useTranslations("CourseAdmin");
  const ta = useTranslations("Admin");
  const locale = useLocale() as Locale;
  const { saver, state, can, explain } = useEditor();
  const { id } = state.course;
  const [plan, setPlan] = useState<ClassChangePlan | null>(null);
  const [decisions, setDecisions] = useState<Decisions>({});
  const [error, setError] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    let isOpen = true;
    void (async () => {
      // আগে সব লেখা জমা, নইলে পুরোনো সিলেবাস ধরে হিসাব হতো
      await saver.save();
      const answer = await ask(
        api.GET("/api/v1/staff/courses/{id}/class-change", { params: { path: { id }, query: { gradeId } }, signal: answerTime() }),
      );
      if (!isOpen) return;
      if (!answer.ok) return setError(t(answer.reached ? "loadFailed" : "offline"));
      setPlan(answer.data);
      setDecisions(
        Object.fromEntries(
          answer.data.subjects.map(({ id, suggestion, lectures, chapters }) => [
            id,
            // খালি বিষয়ে হারানোর কিছু নেই
            suggestion ?? (can.remove && chapters + lectures === 0 ? null : undefined),
          ]),
        ),
      );
    })();
    return () => {
      isOpen = false;
    };
  }, [saver, id, gradeId, can.remove, tries, t]);

  const used = Object.values(decisions).filter((one) => typeof one === "string");
  const isRepeated = new Set(used).size < used.length;
  const isDecided = plan?.subjects.every((subject) => decisions[subject.id] !== undefined) ?? false;

  const change = () =>
    startTransition(async () => {
      if (!plan) return;
      const body = {
        version: plan.version,
        outlineVersion: plan.outlineVersion,
        gradeId,
        subjects: plan.subjects.map((subject) => ({ id: subject.id, replacement: decisions[subject.id] ?? null })),
      };
      const result = await saver.act(() =>
        ask<unknown>(api.POST("/api/v1/staff/courses/{id}/class-change", { params: { path: { id } }, body, signal: answerTime() })),
      );
      if (result === "done") {
        showQbToast(t("done"));
        return onClose();
      }
      setError(explain(result));
      // এর মাঝে সিলেবাস বদলেছে: হিসাব নতুন করে
      if (result === "VERSION_CONFLICT" || result === "SUBJECTS_UNDECIDED") {
        setPlan(null);
        setTries((count) => count + 1);
      }
    });

  return (
    <QbAiDialog open onClose={() => !isPending && onClose()} title={t("title", { grade: gradeName })} closeLabel={ta("close")}>
      {!plan && !error && <p role="status">{t("loading")}</p>}
      {plan && plan.subjects.length === 0 && <p className="text-[15px]">{t("empty")}</p>}
      {plan && plan.subjects.length > 0 && (
        <>
          <p className="text-[15px]">{t("text")}</p>
          <ul className="flex flex-col gap-3.5">
            {plan.subjects.map((subject) => {
              const decision = decisions[subject.id];
              const decide = (next: string | null) => setDecisions((now) => ({ ...now, [subject.id]: next }));
              const isEmpty = subject.chapters + subject.lectures === 0;
              const firstFree = plan.choices.find((choice) => !used.includes(choice.id)) ?? plan.choices[0];
              return (
                <li key={subject.id}>
                  <fieldset className="flex min-w-0 flex-col rounded-[10px] border px-3.5 pt-1 pb-3">
                    <legend className="px-1 text-[15px] font-bold">{localize(subject.name, locale)}</legend>
                    <p className="text-sm text-muted-foreground">
                      {isEmpty ? t("emptySubject") : t("inside", { chapters: subject.chapters, lectures: subject.lectures })}
                    </p>
                    {plan.choices.length > 0 && (
                      <Choice name={subject.id} checked={typeof decision === "string"} onChange={() => decide(subject.suggestion ?? firstFree.id)}>
                        {t("replace")}
                      </Choice>
                    )}
                    {typeof decision === "string" && (
                      <QbSelect
                        label={t("newSubject")}
                        value={decision}
                        onChange={decide}
                        options={plan.choices.map((choice) => ({ value: choice.id, label: localize(choice.name, locale) }))}
                        className="mb-1 pl-7.5"
                      />
                    )}
                    <Choice name={subject.id} checked={decision === null} disabled={!can.remove} onChange={() => decide(null)}>
                      {t("remove")}
                    </Choice>
                    {!can.remove && <p className="pl-7.5 text-sm text-muted-foreground">{t("cannotRemove")}</p>}
                  </fieldset>
                </li>
              );
            })}
          </ul>
          <p className="text-sm text-muted-foreground">{t("teachers")}</p>
        </>
      )}
      {isRepeated && <p className="text-[15px] font-medium text-destructive">{t("repeated")}</p>}
      {error && (
        <p role="alert" className="text-[15px] font-medium text-destructive">
          {error}
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-2.5">
        <button type="button" disabled={isPending} onClick={onClose} className={outlineButton}>
          {ta("cancel")}
        </button>
        {!plan && error ? (
          <button
            type="button"
            onClick={() => {
              setError(null);
              setTries((count) => count + 1);
            }}
            className={filledButton}
          >
            {tc("retry")}
          </button>
        ) : (
          <button type="button" disabled={!isDecided || isRepeated || isPending} onClick={change} className={filledButton}>
            {t("change")}
          </button>
        )}
      </div>
    </QbAiDialog>
  );
}

function Choice({ name, checked, disabled = false, onChange, children }: { name: string; checked: boolean; disabled?: boolean; onChange: () => void; children: string }) {
  return (
    <label className={`flex min-h-11 items-center gap-2.5 text-[15px] ${disabled ? "text-muted-foreground" : "cursor-pointer"}`}>
      <input type="radio" name={name} checked={checked} disabled={disabled} onChange={onChange} className="size-5 shrink-0 accent-primary" />
      {children}
    </label>
  );
}
