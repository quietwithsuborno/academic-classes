"use client";

import { useState } from "react";
import { Trash2Icon } from "lucide-react";
import { useTranslations } from "next-intl";
import { focusRing, outlineButton } from "@/components/common/buttons";
import { cn } from "@/lib/utils";

/** তালিকা থেকে সরানো: আগে জিজ্ঞেস না করে সাথে সাথে, আর ভুল হলে "ফিরিয়ে আনুন"। ফাঁকা সারিতে ফেরানোর কিছু নেই। */
export function useRemovable<Row extends { id: string }>(
  rows: Row[],
  onChange: (rows: Row[]) => void,
  isEmpty: (row: Row) => boolean,
  removedText: string,
) {
  const t = useTranslations("CourseAdmin.content");
  const [removed, setRemoved] = useState<{ row: Row; index: number } | null>(null);
  const remove = (id: string) => {
    const index = rows.findIndex((row) => row.id === id);
    if (index < 0) return;
    onChange(rows.toSpliced(index, 1));
    setRemoved(isEmpty(rows[index]) ? null : { row: rows[index], index });
  };
  const bringBack = () => {
    if (removed) onChange(rows.toSpliced(removed.index, 0, removed.row));
    setRemoved(null);
  };
  const notice = (
    <div role="status" className="empty:hidden">
      {removed && (
        <p className="flex flex-wrap items-center gap-3 text-[15px]">
          {removedText}
          <button type="button" onClick={bringBack} className={outlineButton}>
            {t("faqUndo")}
          </button>
        </p>
      )}
    </div>
  );
  return { remove, notice };
}

export function RemoveButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className={cn("grid size-11 shrink-0 place-items-center rounded-[10px] border hover:bg-muted", focusRing)}
    >
      <Trash2Icon aria-hidden="true" className="size-[18px]" />
    </button>
  );
}
