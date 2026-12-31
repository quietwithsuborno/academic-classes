"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { QbSelect } from "@/components/qb-papers/qb-paper-fields";
import { StaffSearch } from "@/components/staff/staff-search";
import { routes } from "@/config/site";
import type { PaymentQuery } from "@/lib/api/staff";
import type { PaymentPeriod } from "@/lib/api/staff-types";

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
      <StaffSearch
        value={search}
        onChange={setSearch}
        onGo={() => show({})}
        label={t("search")}
        placeholder={t("searchShort")}
        goLabel={t("go")}
        isPending={isPending}
        className="flex-[1_1_200px]"
      />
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
