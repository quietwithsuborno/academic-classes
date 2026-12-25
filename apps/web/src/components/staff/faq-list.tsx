"use client";

import { useState } from "react";
import { PlusIcon } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { outlineButton } from "@/components/common/buttons";
import type { Locale } from "@/i18n/config";
import { type FaqRow, newFaq } from "@/lib/course-editor/course-form";
import { isBlank } from "@/lib/course-editor/text";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import { RemoveButton, useRemovable } from "./removable";
import { WordsField } from "./words-field";

// প্রশ্নোত্তরের তালিকা: কোর্সের নিজের (G-23) আর সাইটের (G-25)।
export function FaqList({
  faqs,
  onChange,
  english,
  errorOf,
  max,
}: {
  faqs: FaqRow[];
  onChange: (faqs: FaqRow[]) => void;
  english: boolean;
  errorOf: (row: FaqRow) => string | null;
  max: number;
}) {
  const t = useTranslations("CourseAdmin.content");
  const locale = useLocale() as Locale;
  const [added, setAdded] = useState<string | null>(null);
  const { remove, notice } = useRemovable(faqs, onChange, ({ question, answer }) => isBlank(question) && isBlank(answer), t("faqRemoved"));
  const change = (id: string, next: Partial<FaqRow>) => onChange(faqs.map((row) => (row.id === id ? { ...row, ...next } : row)));
  const add = () => {
    const row = newFaq();
    onChange([...faqs, row]);
    setAdded(row.id);
  };

  return (
    <>
      {faqs.length > 0 && (
        <ul className="flex flex-col gap-4">
          {faqs.map((row, index) => {
            const number = formatNumber(index + 1, locale);
            const error = errorOf(row);
            return (
              <li key={row.id} className="flex flex-col gap-3 rounded-[10px] border p-3.5">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="text-[15px] font-semibold">{t("faqRow", { number })}</h3>
                  <RemoveButton label={t("faqRemove", { number })} onClick={() => remove(row.id)} />
                </div>
                <WordsField
                  label={t("question")}
                  value={row.question}
                  onChange={(question) => change(row.id, { question })}
                  english={english}
                  autoFocus={row.id === added}
                />
                <WordsField label={t("answer")} value={row.answer} onChange={(answer) => change(row.id, { answer })} english={english} rows={4} />
                {error && <p className="text-sm font-medium text-destructive">{error}</p>}
              </li>
            );
          })}
        </ul>
      )}
      {notice}
      <button type="button" onClick={add} disabled={faqs.length >= max} className={cn(outlineButton, "self-start")}>
        <PlusIcon aria-hidden="true" className="size-[18px]" />
        {t("faqAdd")}
      </button>
    </>
  );
}
