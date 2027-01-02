"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { outlineButton } from "@/components/common/buttons";
import { cn } from "@/lib/utils";
import { StaffCard } from "./staff-card";
import type { useHistory } from "./use-history";

/** শুরুতে এই কয়টা, যাতে পাশের account-এর অংশ অনেক নিচে না নামে */
const SHOWN_FIRST = 5;

/** একজনের ইতিহাসের card (G-29, G-32) */
export function HistoryCard({
  title,
  none,
  isMissing,
  history: { rows, more, failed, isPending, showOlder },
}: {
  title: string;
  /** এখনো কিছু না ঘটলে */
  none: string;
  /** প্রথম ভাগটাই আনা যায়নি */
  isMissing: boolean;
  history: ReturnType<typeof useHistory>;
}) {
  const t = useTranslations("MemberAdmin.log");
  const [showsAll, setShowsAll] = useState(false);
  const shown = showsAll ? rows : rows.slice(0, SHOWN_FIRST);
  return (
    <StaffCard title={title}>
      {isMissing && rows.length === 0 ? (
        <p className="text-[15px] font-medium text-destructive">{t("failed")}</p>
      ) : rows.length === 0 ? (
        <p className="text-[15px] text-muted-foreground">{none}</p>
      ) : (
        <ul className="divide-y border-t">
          {shown.map(({ id, when, who, what, reason }) => (
            <li key={id} className="py-2.5 text-[15px] wrap-anywhere">
              {what}
              {reason && <span className="block text-sm text-muted-foreground">{reason}</span>}
              <span className="block text-sm text-muted-foreground">{who ? `${who} · ${when}` : when}</span>
            </li>
          ))}
        </ul>
      )}
      {failed && (
        <p role="alert" className="text-sm font-medium text-destructive">
          {t("olderFailed")}
        </p>
      )}
      {(more || shown.length < rows.length) && (
        <button
          type="button"
          disabled={isPending}
          onClick={() => {
            if (showsAll) showOlder();
            else if (rows.length > SHOWN_FIRST) setShowsAll(true);
          }}
          className={cn(outlineButton, "self-start")}
        >
          {t("older")}
        </button>
      )}
    </StaffCard>
  );
}
