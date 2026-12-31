"use client";

import { useState } from "react";
import { LockIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { QbSelect } from "@/components/qb-papers/qb-paper-fields";
import { focusRing } from "@/components/common/buttons";
import { StaffCard } from "@/components/staff/staff-card";
import { StaffSwitch } from "@/components/staff/staff-switch";
import type { SiteValue } from "@/lib/api/staff-types";
import { cn } from "@/lib/utils";
import { TabFrame, type TabProps, useTab } from "./tab-frame";

type Page = keyof SiteValue<"display">;
const pages = ["everyPage", "home", "courseList", "course", "mentor", "contact"] as const satisfies Page[];

// G-25 "যা দেখাবে" (AS-B21)। কী কী বন্ধ করা যায় তা API-র তালিকা থেকে; যা বন্ধ করা যায় না তার কারণসহ নাম শুধু এখানে।
export function DisplayTab({ saver }: TabProps<"display">) {
  const t = useTranslations("SiteAdmin.display");
  const { form, problems } = useTab("display", saver);
  const [page, setPage] = useState<Page>("everyPage");
  const switches = Object.entries(form[page]) as [string, boolean][];
  const always = t.raw(`pages.${page}.always`) as { name: string; why: string }[];
  const auto = t.raw(`pages.${page}.auto`) as string[];
  const set = (name: string, shown: boolean) => saver.edit({ [page]: { ...form[page], [name]: shown } });

  return (
    <TabFrame tab="display" saver={saver} problems={problems}>
      <div className="grid items-start gap-5 lg:grid-cols-[240px_minmax(0,1fr)]">
        <QbSelect
          label={t("everyone")}
          value={page}
          onChange={(next) => setPage(pages.find((one) => one === next) ?? "everyPage")}
          options={pages.map((one) => ({ value: one, label: t(`pages.${one}.title`) }))}
          className="lg:hidden"
        />
        <nav aria-label={t("pageList")} className="hidden lg:block">
          <h2 className="px-4 pb-1.5 text-sm font-semibold text-muted-foreground">{t("everyone")}</h2>
          <ul className="flex flex-col gap-1">
            {pages.map((one) => (
              <li key={one}>
                <button
                  type="button"
                  aria-pressed={one === page}
                  onClick={() => setPage(one)}
                  className={cn("min-h-11 w-full rounded-full px-4 text-left text-[15px]", one === page ? "bg-card font-bold text-primary shadow-(--clay-shadow-soft)" : "hover:bg-card", focusRing)}
                >
                  {t(`pages.${one}.title`)}
                </button>
              </li>
            ))}
          </ul>
        </nav>
        <div className="flex min-w-0 flex-col gap-5">
          <StaffCard title={t("can")} hint={page === "course" ? t("courseNote") : undefined}>
            <ul className="divide-y">
              {switches.map(([name, shown]) => (
                <li key={name}>
                  <StaffSwitch checked={shown} onChange={(next) => set(name, next)}>
                    {t(`pages.${page}.flags.${name}`)}
                  </StaffSwitch>
                </li>
              ))}
            </ul>
          </StaffCard>
          <StaffCard title={t("always")}>
            <ul className="flex flex-col gap-3">
              {always.map(({ name, why }) => (
                <li key={name} className="flex items-start gap-2.5 text-[15px]">
                  <LockIcon aria-hidden="true" className="mt-1 size-4 shrink-0 text-muted-foreground" />
                  <span>
                    <b className="font-semibold">{name}</b>
                    <span className="block text-sm text-muted-foreground">{why}</span>
                  </span>
                </li>
              ))}
            </ul>
          </StaffCard>
          {auto.length > 0 && (
            <StaffCard title={t("auto")}>
              <ul className="flex list-disc flex-col gap-1.5 pl-5 text-[15px]">
                {auto.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </StaffCard>
          )}
        </div>
      </div>
    </TabFrame>
  );
}
