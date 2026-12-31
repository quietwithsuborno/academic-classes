"use client";

import { useEffect, useEffectEvent, useState } from "react";
import { useTranslations } from "next-intl";
import { outlineButton } from "@/components/common/buttons";
import { StaffCard } from "@/components/staff/staff-card";
import { cn } from "@/lib/utils";
import type { HistoryRow } from "./history-rows";
import { useHistory } from "./use-history";

/** শুরুতে এই কয়টা, যাতে পাশের account-এর অংশ অনেক নিচে না নামে */
const SHOWN_FIRST = 5;

const CHANGED = "staff-history-changed";
/** Switch চাপলে page নতুন করে আসে না, তাই ইতিহাসকে আলাদা করে জানানো */
export const tellHistory = () => window.dispatchEvent(new Event(CHANGED));

/** G-29 "[নাম]-এর ইতিহাস": তাঁর account-এ কী কী বদলেছে */
export function MemberHistory({
  member: { id, name },
  isOwn,
  first,
}: {
  member: { id: string; name: string };
  isOwn: boolean;
  first: { rows: HistoryRow[]; more: boolean } | null;
}) {
  const t = useTranslations("MemberAdmin.log");
  const { rows, more, failed, isPending, showOlder, reload } = useHistory({ userId: id }, first ?? { rows: [], more: false });
  const [showsAll, setShowsAll] = useState(false);
  const onChanged = useEffectEvent(() => void reload());
  useEffect(() => {
    const listen = () => onChanged();
    window.addEventListener(CHANGED, listen);
    return () => window.removeEventListener(CHANGED, listen);
  }, []);

  const shown = showsAll ? rows : rows.slice(0, SHOWN_FIRST);
  return (
    <StaffCard title={t("titleOf", { who: isOwn ? "you" : "other", name })}>
      {!first && rows.length === 0 ? (
        <p className="text-[15px] font-medium text-destructive">{t("failed")}</p>
      ) : rows.length === 0 ? (
        <p className="text-[15px] text-muted-foreground">{t("none")}</p>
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
