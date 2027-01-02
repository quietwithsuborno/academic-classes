"use client";

import { useTranslations } from "next-intl";
import { outlineButton } from "@/components/common/buttons";
import type { HistoryQuery } from "@/lib/api/staff-types";
import { StaffRows } from "@/components/staff/staff-rows";
import { type HistoryPart, useHistory } from "@/components/staff/use-history";
import { historyPart } from "./history-actions";

/** G-30-এর তালিকা (ST-B18): নতুনটা উপরে, শেষে "আরও আগেরগুলো" */
export function HistoryList({ query, first }: { query: NonNullable<HistoryQuery>; first: HistoryPart }) {
  const t = useTranslations("MemberAdmin.log");
  const { rows, more, failed, isPending, showOlder } = useHistory(first, (before) => historyPart({ ...query, before }));
  return (
    <div className="flex flex-col items-start gap-4">
      <StaffRows
        label={t("list")}
        grid="[--columns:minmax(0,3fr)_minmax(0,2fr)_minmax(0,7fr)]"
        rows={rows.map(({ id, when, who, what, reason }) => ({
          id,
          cells: [
            { name: t("when"), value: when },
            { name: t("who"), value: <b>{who}</b> },
            {
              name: t("what"),
              value: (
                <>
                  {what}
                  {reason && <span className="block text-sm text-muted-foreground">{reason}</span>}
                </>
              ),
              isWide: true,
            },
          ],
        }))}
      />
      {failed && (
        <p role="alert" className="text-sm font-medium text-destructive">
          {t("olderFailed")}
        </p>
      )}
      {more && (
        <button type="button" disabled={isPending} onClick={showOlder} className={outlineButton}>
          {t("older")}
        </button>
      )}
    </div>
  );
}
