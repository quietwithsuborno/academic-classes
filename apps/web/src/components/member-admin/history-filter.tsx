"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { QbSelect } from "@/components/qb-papers/qb-paper-fields";
import { routes } from "@/config/site";

/** "কে করেছেন"; বাছাই ঠিকানায় থাকে (`?by=`) */
export function HistoryFilter({ by, people }: { by: string; people: { value: string; label: string }[] }) {
  const t = useTranslations("MemberAdmin.log");
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  return (
    <div aria-busy={isPending} className="flex min-w-[min(100%,220px)] flex-[0_1_260px] pt-1 pb-1.5">
      <QbSelect
        label={t("who")}
        hideLabel
        value={by}
        onChange={(value) => startTransition(() => router.replace(value ? `${routes.staffHistory}?by=${value}` : routes.staffHistory))}
        options={[{ value: "", label: t("everyone") }, ...people]}
        className="w-full"
      />
    </div>
  );
}
