"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { StaffConfirm } from "@/components/staff/staff-confirm";
import { StaffTextArea } from "@/components/staff/staff-field";
import { defaultLocale, isLocale } from "@/i18n/config";
import { daysFromNow, formatDayMonth } from "@/lib/schedule-format";
import type { AttemptRow } from "./payment-rows";

/** যাচাইয়ের পরে শিক্ষার্থী এই কয়দিন আবার তথ্য দিতে পারে (API-র নিয়ম) */
const DAYS_TO_ANSWER = 3;

/** AP-B12: শিক্ষার্থী যা দেখবে, আগে থেকে লেখা, বদলানো যায় */
export function RejectDialog({ row, onReject, onClose }: { row: AttemptRow; onReject: (reason: string) => Promise<string | null>; onClose: () => void }) {
  const t = useTranslations("PaymentAdmin");
  const ta = useTranslations("Admin");
  const rawLocale = useLocale();
  const [reason, setReason] = useState(() => t(row.transactionId ? "reject.textId" : "reject.textSender", { taka: row.price }));
  const [until] = useState(() => formatDayMonth(daysFromNow(DAYS_TO_ANSWER), isLocale(rawLocale) ? rawLocale : defaultLocale));
  const length = reason.trim().length;
  const problem = length < 3 ? ta("problems.missing") : length > 500 ? ta("problems.tooLong") : null;
  return (
    <StaffConfirm
      title={t("reject.title")}
      confirmLabel={t("reject.send")}
      cancelLabel={ta("cancel")}
      onConfirm={async () => problem ?? onReject(reason.trim())}
      onClose={onClose}
    >
      <StaffTextArea label={t("reject.label")} value={reason} onChange={setReason} hint={t("reject.until", { date: until })} error={problem} />
    </StaffConfirm>
  );
}
