"use client";

import { useEffect, useEffectEvent } from "react";
import { useTranslations } from "next-intl";
import { HistoryCard } from "@/components/staff/history-card";
import { type HistoryPart, useHistory } from "@/components/staff/use-history";
import { historyPart } from "./history-actions";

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
  first: HistoryPart | null;
}) {
  const t = useTranslations("MemberAdmin.log");
  const history = useHistory(first ?? { rows: [], more: false }, (before) => historyPart({ userId: id, before }));
  const onChanged = useEffectEvent(() => void history.reload());
  useEffect(() => {
    const listen = () => onChanged();
    window.addEventListener(CHANGED, listen);
    return () => window.removeEventListener(CHANGED, listen);
  }, []);
  return <HistoryCard title={t("titleOf", { who: isOwn ? "you" : "other", name })} none={t("none")} isMissing={!first} history={history} />;
}
