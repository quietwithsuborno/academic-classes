"use client";

import { useTranslations } from "next-intl";
import { HistoryCard } from "@/components/staff/history-card";
import { type HistoryPart, useHistory } from "@/components/staff/use-history";
import { studentHistoryPart } from "./student-actions";

/** G-32 "[নাম]-এর ইতিহাস" (SU-B16) */
export function StudentHistoryCard({ student: { id, name }, first }: { student: { id: string; name: string }; first: HistoryPart | null }) {
  const t = useTranslations("StudentAdmin.history");
  const history = useHistory(first ?? { rows: [], more: false }, (before) => studentHistoryPart(id, name, before));
  return <HistoryCard title={t("title", { name })} none={t("none")} isMissing={!first} history={history} />;
}
