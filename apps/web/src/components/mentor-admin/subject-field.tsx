"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { QbSelect } from "@/components/qb-papers/qb-paper-fields";
import type { Locale } from "@/i18n/config";
import type { MentorSubject } from "@/lib/api/staff-types";
import { localize } from "@/lib/localized";
import { NewSubject } from "./new-subject";

const NEW = "new";

/** বিষয় বাছা: আগেরগুলো থেকে, বা এখানেই নতুন */
export function SubjectField({
  subjects,
  value,
  onChange,
  onSubjects,
}: {
  subjects: MentorSubject[];
  value: string | null;
  onChange: (id: string) => void;
  onSubjects: (subjects: MentorSubject[]) => void;
}) {
  const t = useTranslations("MentorAdmin");
  const locale = useLocale() as Locale;
  const [isAdding, setIsAdding] = useState(false);
  const options = [
    ...(value ? [] : [{ value: "", label: t("subjects.choose") }]),
    ...subjects.map(({ id, name }) => ({ value: id, label: localize(name, locale) })),
    { value: NEW, label: t("subjects.new") },
  ];
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <QbSelect
        label={t("subject")}
        value={isAdding ? NEW : (value ?? "")}
        onChange={(chosen) => {
          setIsAdding(chosen === NEW);
          if (chosen && chosen !== NEW) onChange(chosen);
        }}
        options={options}
      />
      {isAdding && (
        <NewSubject
          picks
          subjects={subjects}
          autoFocus
          onAdded={(all, id) => {
            onSubjects(all);
            onChange(id);
            setIsAdding(false);
          }}
        />
      )}
    </div>
  );
}
