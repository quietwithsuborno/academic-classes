"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircleIcon, SearchIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { focusRing } from "@/components/common/buttons";
import { qbInputClass, QbSelect } from "@/components/qb-papers/qb-paper-fields";
import { routes } from "@/config/site";
import type { CourseQuery } from "@/lib/api/staff";
import { cn } from "@/lib/utils";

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
      <form
        role="search"
        className="relative min-w-0 flex-[1_1_260px]"
        onSubmit={(event) => {
          event.preventDefault();
          show({});
        }}
      >
        <input
          type="search"
          value={search}
          maxLength={100}
          onChange={(event) => setSearch(event.target.value)}
          aria-label={t("search")}
          placeholder={t("search")}
          className={cn(qbInputClass, "pr-12")}
        />
        <button type="submit" aria-label={t("searchGo")} className={cn("absolute top-0 right-0 grid size-11 place-items-center rounded-[10px]", focusRing)}>
          {isPending ? (
            <LoaderCircleIcon aria-hidden="true" className="size-5 animate-spin motion-reduce:animate-none" />
          ) : (
            <SearchIcon aria-hidden="true" className="size-5" />
          )}
        </button>
      </form>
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
