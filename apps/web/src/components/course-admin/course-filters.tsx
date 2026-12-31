"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { QbSelect } from "@/components/qb-papers/qb-paper-fields";
import { StaffSearch } from "@/components/staff/staff-search";
import { routes } from "@/config/site";
import type { CourseQuery } from "@/lib/api/staff";

type Option = { value: string; label: string };

// G-22-এর খোঁজ আর filter। শ্রেণি বা অবস্থা বাছলেই, আর খোঁজের ঘরে Enter চাপলে বা icon চাপলে তালিকা বদলায়।
export function CourseFilters({ query, grades, statuses }: { query: CourseQuery; grades: Option[]; statuses: Option[] }) {
  const t = useTranslations("CourseAdmin");
  const router = useRouter();
  const [search, setSearch] = useState(query.search ?? "");
  const [isPending, startTransition] = useTransition();

  const show = (change: Partial<Record<keyof CourseQuery, string>>) => {
    const next = Object.entries({ status: query.status, grade: query.grade, search: search.trim(), ...change });
    const params = new URLSearchParams(next.flatMap(([name, value]) => (value ? [[name, value]] : [])));
    startTransition(() => router.replace(params.size > 0 ? `${routes.staffCourses}?${params}` : routes.staffCourses));
  };

  return (
    <div className="flex flex-wrap items-end gap-3">
      <StaffSearch
        value={search}
        onChange={setSearch}
        onGo={() => show({})}
        label={t("search")}
        goLabel={t("searchGo")}
        isPending={isPending}
        className="flex-[1_1_260px]"
      />
      <QbSelect
        label={t("grade")}
        value={query.grade ?? ""}
        onChange={(grade) => show({ grade })}
        options={[{ value: "", label: t("allGrades") }, ...grades]}
        className="flex-[1_1_140px] md:flex-[0_1_180px]"
      />
      <QbSelect
        label={t("statusLabel")}
        value={query.status ?? ""}
        onChange={(status) => show({ status })}
        options={[{ value: "", label: t("allStatuses") }, ...statuses]}
        className="flex-[1_1_140px] md:flex-[0_1_180px]"
      />
    </div>
  );
}
