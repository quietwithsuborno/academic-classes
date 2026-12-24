"use client";

import { useState } from "react";
import { PlusIcon, Trash2Icon } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { focusRing, outlineButton } from "@/components/common/buttons";
import { StaffCard } from "@/components/staff/staff-card";
import { StaffTextArea, StaffTextField } from "@/components/staff/staff-field";
import type { Locale } from "@/i18n/config";
import { type FaqRow, faqProblem, limits, newFaq, type Problem } from "@/lib/course-editor/course-form";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useEditor } from "./editor-context";

// G-23 "বর্ণনা": বর্ণনা, কোর্সে যা থাকছে, পরিচিতি ভিডিও, কোর্সের নিজের প্রশ্নোত্তর।
export function ContentPanel() {
  const t = useTranslations("CourseAdmin.content");
  const tp = useTranslations("CourseAdmin.problems");
  const { state, view, edit } = useEditor();
  const { description, features, video, faqs } = state.form;
  // আগে থেকে English থাকলে খোলাই থাকে, নইলে চাপলে খোলে
  const [asked, setAsked] = useState(false);
  const hasEnglish = [description, features, ...faqs.flatMap(({ question, answer }) => [question, answer])].some(({ en }) => en.trim() !== "");
  const english = asked || hasEnglish;
  const errorOf = (problem: Problem | undefined) => (problem ? tp(problem === "missing" ? "bangla" : problem) : null);

  return (
    <div className="flex flex-col gap-5">
      <StaffCard>
        <div className={cn("grid gap-4", english && "lg:grid-cols-2")}>
          <StaffTextArea
            label={t("description")}
            value={description.bn}
            onChange={(bn) => edit({ description: { ...description, bn } })}
            error={errorOf(view.problems.description)}
            rows={6}
            lang="bn"
          />
          {english && (
            <StaffTextArea
              label={t("descriptionEn")}
              value={description.en}
              onChange={(en) => edit({ description: { ...description, en } })}
              rows={6}
              lang="en"
            />
          )}
          <StaffTextArea
            label={t("features")}
            value={features.bn}
            onChange={(bn) => edit({ features: { ...features, bn } })}
            hint={t("featuresHint")}
            error={errorOf(view.problems.features)}
            rows={5}
            lang="bn"
          />
          {english && (
            <StaffTextArea
              label={t("featuresEn")}
              value={features.en}
              onChange={(en) => edit({ features: { ...features, en } })}
              hint={t("featuresEnHint")}
              rows={5}
              lang="en"
            />
          )}
        </div>
        <StaffTextField
          label={t("video")}
          value={video}
          onChange={(value) => edit({ video: value })}
          placeholder={t("videoPlaceholder")}
          hint={t("videoHint")}
          error={errorOf(view.problems.video)}
          inputMode="url"
          className="max-w-[560px]"
        />
        {!english && (
          <button type="button" onClick={() => setAsked(true)} className={cn(outlineButton, "self-start")}>
            {t("english")}
          </button>
        )}
      </StaffCard>
      <FaqCard english={english} />
    </div>
  );
}

function FaqCard({ english }: { english: boolean }) {
  const t = useTranslations("CourseAdmin.content");
  const tp = useTranslations("CourseAdmin.problems");
  const locale = useLocale() as Locale;
  const { state, view, edit } = useEditor();
  const { faqs } = state.form;
  const [removed, setRemoved] = useState<{ row: FaqRow; index: number } | null>(null);
  const [added, setAdded] = useState<string | null>(null);

  const change = (id: string, next: Partial<FaqRow>) =>
    edit({ faqs: faqs.map((row) => (row.id === id ? { ...row, ...next } : row)) });
  const add = () => {
    const row = newFaq();
    edit({ faqs: [...faqs, row] });
    setAdded(row.id);
  };
  const remove = (index: number) => {
    const row = faqs[index];
    edit({ faqs: faqs.filter(({ id }) => id !== row.id) });
    const wasEmpty = [row.question, row.answer].every(({ bn, en }) => !bn.trim() && !en.trim());
    setRemoved(wasEmpty ? null : { row, index });
  };
  const bringBack = () => {
    if (removed) edit({ faqs: faqs.toSpliced(removed.index, 0, removed.row) });
    setRemoved(null);
  };
  const errorOf = (row: FaqRow) => {
    const problem = faqProblem(row);
    if (!problem) return null;
    return tp(problem === "missing" ? (state.course.status === "draft" ? "faq" : "faqLive") : problem);
  };

  return (
    <StaffCard title={t("faqTitle")} hint={t("faqHint")}>
      {faqs.length > 0 && (
        <ul className="flex flex-col gap-4">
          {faqs.map((row, index) => {
            const number = formatNumber(index + 1, locale);
            const error = errorOf(row);
            return (
              <li key={row.id} className="flex flex-col gap-3 rounded-[10px] border p-3.5">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="text-[15px] font-semibold">{t("faqRow", { number })}</h3>
                  <button
                    type="button"
                    onClick={() => remove(index)}
                    aria-label={t("faqRemove", { number })}
                    className={cn("grid size-11 shrink-0 place-items-center rounded-[10px] border hover:bg-muted", focusRing)}
                  >
                    <Trash2Icon aria-hidden="true" className="size-[18px]" />
                  </button>
                </div>
                <div className={cn("grid gap-3", english && "lg:grid-cols-2")}>
                  <StaffTextField
                    label={t("question")}
                    value={row.question.bn}
                    onChange={(bn) => change(row.id, { question: { ...row.question, bn } })}
                    autoFocus={row.id === added}
                    lang="bn"
                  />
                  {english && (
                    <StaffTextField
                      label={t("questionEn")}
                      value={row.question.en}
                      onChange={(en) => change(row.id, { question: { ...row.question, en } })}
                      lang="en"
                    />
                  )}
                  <StaffTextArea
                    label={t("answer")}
                    value={row.answer.bn}
                    onChange={(bn) => change(row.id, { answer: { ...row.answer, bn } })}
                    lang="bn"
                  />
                  {english && (
                    <StaffTextArea
                      label={t("answerEn")}
                      value={row.answer.en}
                      onChange={(en) => change(row.id, { answer: { ...row.answer, en } })}
                      lang="en"
                    />
                  )}
                </div>
                {error && <p className="text-sm font-medium text-destructive">{error}</p>}
              </li>
            );
          })}
        </ul>
      )}
      <div role="status" className="empty:hidden">
        {removed && (
          <p className="flex flex-wrap items-center gap-3 text-[15px]">
            {t("faqRemoved")}
            <button type="button" onClick={bringBack} className={outlineButton}>
              {t("faqUndo")}
            </button>
          </p>
        )}
      </div>
      {view.problems.faqs === "tooMany" && <p className="text-sm font-medium text-destructive">{tp("tooMany")}</p>}
      <button type="button" onClick={add} disabled={faqs.length >= limits.rows} className={cn(outlineButton, "self-start")}>
        <PlusIcon aria-hidden="true" className="size-[18px]" />
        {t("faqAdd")}
      </button>
    </StaffCard>
  );
}
