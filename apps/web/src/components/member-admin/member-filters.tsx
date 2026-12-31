"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { QbSelect } from "@/components/qb-papers/qb-paper-fields";
import { StaffSearch } from "@/components/staff/staff-search";
import { routes } from "@/config/site";
import { type MemberFilter, memberFilterParams, memberRoles } from "@/lib/member-search";

/** G-28-এর খোঁজ, login আর role (ST-B03), tab-এর সারিতে ডানে। সব ঠিকানায় থাকে। */
export function MemberFilters({ filter, waitingLabel }: { filter: MemberFilter; waitingLabel: string }) {
  const t = useTranslations("MemberAdmin.filter");
  const role = useTranslations("Staff.roles");
  const router = useRouter();
  const [search, setSearch] = useState(filter.search ?? "");
  const [isPending, startTransition] = useTransition();
  const show = (change: Partial<MemberFilter>) => {
    const next = { ...filter, search: search.trim(), ...change };
    startTransition(() => router.replace(`${routes.staffMembers}${memberFilterParams(next)}`));
  };
  return (
    <div className="flex min-w-[min(100%,300px)] flex-[0_1_660px] flex-wrap justify-end gap-2 pt-1 pb-1.5">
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
        label={t("login")}
        hideLabel
        value={filter.waiting ? "waiting" : ""}
        onChange={(value) => show({ waiting: value === "waiting" })}
        options={[
          { value: "", label: t("loggedIn") },
          { value: "waiting", label: waitingLabel },
        ]}
        className="flex-[1_1_190px] md:max-w-[220px]"
      />
      <QbSelect
        label={t("role")}
        hideLabel
        value={filter.role ?? ""}
        onChange={(value) => show({ role: memberRoles.find((one) => one === value) })}
        options={[{ value: "", label: t("allRoles") }, ...memberRoles.map((value) => ({ value, label: role(value) }))]}
        className="flex-[1_1_120px] md:max-w-[150px]"
      />
    </div>
  );
}
