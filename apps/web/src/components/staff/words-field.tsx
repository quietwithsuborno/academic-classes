"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { outlineButton } from "@/components/common/buttons";
import { isBlank, type Words } from "@/lib/course-editor/text";
import { cn } from "@/lib/utils";
import { StaffTextArea, StaffTextField } from "./staff-field";

/** বাংলা ঘর, আর `english` হলে পাশে English। `rows` দিলে বড় লেখার ঘর। */
export function WordsField({
  label,
  value,
  onChange,
  english,
  hint,
  englishHint,
  error,
  rows,
  autoFocus,
}: {
  label: string;
  value: Words;
  onChange: (value: Words) => void;
  english: boolean;
  hint?: string;
  englishHint?: string;
  error?: string | null;
  rows?: number;
  autoFocus?: boolean;
}) {
  const t = useTranslations("Admin");
  const field = (language: "bn" | "en") => {
    const props = {
      label: language === "bn" ? label : t("inEnglish", { label }),
      value: value[language],
      onChange: (text: string) => onChange({ ...value, [language]: text }),
      hint: language === "bn" ? hint : englishHint,
      error: language === "bn" ? error : null,
      autoFocus: autoFocus && language === "bn",
      lang: language,
    };
    return rows ? <StaffTextArea {...props} rows={rows} /> : <StaffTextField {...props} />;
  };
  return (
    <div className={cn("grid min-w-0 gap-3.5", english && "lg:grid-cols-2")}>
      {field("bn")}
      {english && field("en")}
    </div>
  );
}

/** English ঘর লুকানো থাকে, চাপলে খোলে; আগে থেকে English থাকলে খোলাই (D-290) */
export function useEnglish(texts: Words[]) {
  const t = useTranslations("CourseAdmin.content");
  const [asked, setAsked] = useState(false);
  const english = asked || texts.some((text) => !isBlank({ bn: "", en: text.en }));
  const button = english ? null : (
    <button type="button" onClick={() => setAsked(true)} className={cn(outlineButton, "self-start")}>
      {t("english")}
    </button>
  );
  return { english, button };
}
