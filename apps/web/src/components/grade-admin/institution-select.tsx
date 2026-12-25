"use client";

import { useTranslations } from "next-intl";
import { QbSelect } from "@/components/qb-papers/qb-paper-fields";
import type { StaffGrade } from "@/lib/api/staff-types";

export function InstitutionSelect({ value, onChange }: { value: StaffGrade["institution"]; onChange: (value: StaffGrade["institution"]) => void }) {
  const t = useTranslations("GradeAdmin");
  return (
    <QbSelect
      label={t("institution")}
      value={value}
      onChange={(next) => onChange(next === "school" ? "school" : "college")}
      options={[
        { value: "school", label: t("school") },
        { value: "college", label: t("college") },
      ]}
      className="w-full md:w-[220px]"
    />
  );
}
