"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { outlineButton } from "@/components/common/buttons";
import { FaqList } from "@/components/staff/faq-list";
import { StaffCard } from "@/components/staff/staff-card";
import { StaffTextArea, StaffTextField } from "@/components/staff/staff-field";
import { type FaqRow, faqProblem, limits, type Problem } from "@/lib/course-editor/course-form";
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
  const { state, view, edit } = useEditor();
  const errorOf = (row: FaqRow) => {
    const problem = faqProblem(row);
    if (!problem) return null;
    return tp(problem === "missing" ? (state.course.status === "draft" ? "faq" : "faqLive") : problem);
  };
  return (
    <StaffCard title={t("faqTitle")} hint={t("faqHint")}>
      <FaqList faqs={state.form.faqs} onChange={(faqs) => edit({ faqs })} english={english} errorOf={errorOf} max={limits.rows} />
      {view.problems.faqs === "tooMany" && <p className="text-sm font-medium text-destructive">{tp("tooMany")}</p>}
    </StaffCard>
  );
}
