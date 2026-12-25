"use client";

import { useState } from "react";
import { PlusIcon } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { outlineButton } from "@/components/common/buttons";
import { QbSelect, QbTick } from "@/components/qb-papers/qb-paper-fields";
import { RemoveButton, useRemovable } from "@/components/staff/removable";
import { StaffCard } from "@/components/staff/staff-card";
import { useEnglish, WordsField } from "@/components/staff/words-field";
import type { Locale } from "@/i18n/config";
import { formatNumber } from "@/lib/format";
import { isBlankSection, maxSections, moveLinks, newSection, type PolicyForm, policyKeys, type SectionRow } from "@/lib/site-editor/policy-form";
import type { PolicyKey } from "@/lib/types";
import { cn } from "@/lib/utils";
import { TabFrame, type TabProps, useTab } from "./tab-frame";

// G-25 "নীতিমালা" (AS-B20): তিনটা নীতি এক খসড়ায়, একবারে একটা দেখা যায়।
export function PoliciesTab({ saver }: TabProps<"policies">) {
  const t = useTranslations("SiteAdmin.policies");
  const { form, problems, errorOf } = useTab("policies", saver);
  const [policy, setPolicy] = useState<PolicyKey>("privacy");
  const showProblem = () => {
    const wrong = policyKeys.filter((key) => Object.keys(problems).some((field) => field.startsWith(`${key}.`)));
    if (!wrong.includes(policy)) setPolicy(wrong[0]);
  };
  return (
    <TabFrame tab="policies" saver={saver} problems={problems} onProblems={showProblem}>
      <QbSelect
        label={t("which")}
        value={policy}
        onChange={(next) => setPolicy(policyKeys.find((key) => key === next) ?? "privacy")}
        options={policyKeys.map((key) => ({ value: key, label: t(`names.${key}`) }))}
        className="max-w-[420px]"
      />
      <PolicyFields
        key={policy}
        form={form[policy]}
        onChange={(change) => saver.edit({ [policy]: { ...form[policy], ...change } })}
        errorOf={(field) => errorOf(`${policy}.${field}`)}
      />
    </TabFrame>
  );
}

function PolicyFields({
  form,
  onChange,
  errorOf,
}: {
  form: PolicyForm;
  onChange: (change: Partial<PolicyForm>) => void;
  errorOf: (field: string) => string | null;
}) {
  const t = useTranslations("SiteAdmin.policies");
  const { isPublished, summary, sections } = form;
  const locale = useLocale() as Locale;
  const [added, setAdded] = useState<string | null>(null);
  const setSections = (next: SectionRow[]) => onChange({ sections: next });
  const { remove, notice } = useRemovable(sections, setSections, isBlankSection, t("removed"));
  const { english, button } = useEnglish([summary, ...sections.flatMap(({ title, text }) => [title, text])]);
  const change = (id: string, next: Partial<SectionRow>) => setSections(sections.map((row) => (row.id === id ? { ...row, ...next } : row)));
  const add = () => {
    const row = newSection();
    setSections([...sections, row]);
    setAdded(row.id);
  };

  return (
    <>
      <StaffCard>
        <div className="flex flex-col">
          <QbTick checked={isPublished} onChange={(shown) => onChange({ isPublished: shown })}>
            {t("show")}
          </QbTick>
          <p className="text-sm text-muted-foreground">{t("showHint")}</p>
          {errorOf("sections") && <p className="text-sm font-medium text-destructive">{errorOf("sections")}</p>}
        </div>
        <WordsField
          label={t("summary")}
          value={summary}
          onChange={(next) => onChange({ summary: next })}
          english={english}
          hint={t("linesHint")}
          englishHint={t("linesEnHint")}
          error={errorOf("summary")}
          rows={4}
        />
        {button}
      </StaffCard>
      <ul className="flex flex-col gap-4 empty:hidden">
        {sections.map((row, index) => {
          const number = formatNumber(index + 1, locale);
          return (
            <li key={row.id}>
              <StaffCard>
                <div className="flex items-center justify-between gap-3">
                  <h2 className="text-base font-semibold">{t("section", { number })}</h2>
                  <RemoveButton label={t("remove", { number })} onClick={() => remove(row.id)} />
                </div>
                <WordsField
                  label={t("sectionTitle")}
                  value={row.title}
                  onChange={(title) => change(row.id, { title })}
                  english={english}
                  error={errorOf(`${row.id}.title`)}
                  autoFocus={row.id === added}
                />
                <WordsField
                  label={t("text")}
                  value={row.text}
                  onChange={(text) => change(row.id, { text, links: moveLinks(row.text.bn, text.bn, row.links) })}
                  english={english}
                  hint={t("linesHint")}
                  englishHint={t("linesEnHint")}
                  error={errorOf(`${row.id}.text`)}
                  rows={5}
                />
                {row.links.map(
                  (link, line) =>
                    link && (
                      <p key={line} className="text-sm text-muted-foreground">
                        {t("link", { line: formatNumber(line + 1, locale), name: t(`names.${link}`) })}
                      </p>
                    ),
                )}
              </StaffCard>
            </li>
          );
        })}
      </ul>
      {notice}
      <button type="button" onClick={add} disabled={sections.length >= maxSections} className={cn(outlineButton, "self-start")}>
        <PlusIcon aria-hidden="true" className="size-[18px]" />
        {t("add")}
      </button>
      <p className="text-sm text-muted-foreground">{t("record")}</p>
    </>
  );
}
