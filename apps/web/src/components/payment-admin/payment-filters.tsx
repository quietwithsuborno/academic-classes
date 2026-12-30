"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircleIcon, SearchIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { focusRing } from "@/components/common/buttons";
import { qbInputClass, QbSelect } from "@/components/qb-papers/qb-paper-fields";
import { routes } from "@/config/site";
import type { PaymentQuery } from "@/lib/api/staff";
import type { PaymentPeriod } from "@/lib/api/staff-types";
import { cn } from "@/lib/utils";

const periods: PaymentPeriod[] = ["today", "thisMonth", "lastMonth", "all"];

/** G-27-এর খোঁজ, কোর্স আর সময় (AP-B17), tab-এর সারিতে ডানে। সব ঠিকানায় থাকে। */
export function PaymentFilters({ query, courses }: { query: PaymentQuery; courses: { value: string; label: string }[] }) {
  const t = useTranslations("PaymentAdmin.filter");
  const router = useRouter();
  const [search, setSearch] = useState(query.search ?? "");
  const [isPending, startTransition] = useTransition();
  const show = (change: { course?: string; period?: string }) => {
    const next = { search: search.trim(), course: query.courseId, period: query.period, ...change };
    const params = new URLSearchParams(
      Object.entries(next).flatMap(([name, value]) => (value && value !== "thisMonth" ? [[name, value]] : [])),
    );
    startTransition(() => router.replace(params.size > 0 ? `${routes.staffPaymentsDone}?${params}` : routes.staffPaymentsDone));
  };
  return (
    <div className="flex min-w-[min(100%,300px)] flex-[0_1_620px] flex-wrap justify-end gap-2 pt-1 pb-1.5">
      <form
        role="search"
        className="relative min-w-0 flex-[1_1_200px]"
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
          placeholder={t("searchShort")}
          className={cn(qbInputClass, "pr-12")}
        />
        <button type="submit" aria-label={t("go")} className={cn("absolute top-0 right-0 grid size-11 place-items-center rounded-[10px]", focusRing)}>
          {isPending ? (
            <LoaderCircleIcon aria-hidden="true" className="size-5 animate-spin motion-reduce:animate-none" />
          ) : (
            <SearchIcon aria-hidden="true" className="size-5" />
          )}
        </button>
      </form>
      <QbSelect
        label={t("course")}
        hideLabel
        value={query.courseId ?? ""}
        onChange={(course) => show({ course })}
        options={[{ value: "", label: t("allCourses") }, ...courses]}
        className="flex-[1_1_130px] md:max-w-[190px]"
      />
      <QbSelect
        label={t("period")}
        hideLabel
        value={query.period ?? "thisMonth"}
        onChange={(period) => show({ period })}
        options={periods.map((period) => ({ value: period, label: t(`periods.${period}`) }))}
        className="flex-[1_1_110px] md:max-w-[140px]"
      />
    </div>
  );
}
