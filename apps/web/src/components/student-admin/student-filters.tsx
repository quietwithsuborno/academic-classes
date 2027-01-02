"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { QbSelect } from "@/components/qb-papers/qb-paper-fields";
import { StaffSearch } from "@/components/staff/staff-search";
import { routes } from "@/config/site";
import { type StudentFilter, studentFilterParams } from "@/lib/student-search";

/** G-31-এর খোঁজ আর "Account বন্ধ" filter (SU-B07)। দুটোই ঠিকানায় থাকে। */
export function StudentFilters({ filter }: { filter: StudentFilter }) {
  const t = useTranslations("StudentAdmin.filter");
  const router = useRouter();
  const [search, setSearch] = useState(filter.search ?? "");
  const [isPending, startTransition] = useTransition();
  const show = (change: Partial<StudentFilter>) => {
    const next = { ...filter, search: search.trim(), ...change };
    startTransition(() => router.replace(`${routes.staffStudents}${studentFilterParams(next)}`));
  };
  return (
    <div className="flex flex-wrap gap-2">
      <StaffSearch
        value={search}
        onChange={setSearch}
        onGo={() => show({})}
        label={t("search")}
        placeholder={t("searchShort")}
        goLabel={t("go")}
        isPending={isPending}
        className="flex-[1_1_240px] md:max-w-[420px]"
      />
      <QbSelect
        label={t("account")}
        hideLabel
        value={filter.onlyClosed ? "closed" : ""}
        onChange={(value) => show({ onlyClosed: value === "closed" })}
        options={[
          { value: "", label: t("all") },
          { value: "closed", label: t("closed") },
        ]}
        className="flex-[1_1_160px] md:max-w-[200px]"
      />
    </div>
  );
}
