import { getTranslations } from "next-intl/server";
import type { ReportLabels } from "./report-button";

/** "প্রশ্নে ভুল জানাও"-র লেখা, সমাধান আর ভুলের খাতা দুই জায়গার জন্য */
export async function getReportLabels(): Promise<ReportLabels> {
  const t = await getTranslations("QuestionReport");
  return {
    button: t("button"),
    reported: t("reported"),
    title: t("title"),
    reasonLabel: t("reasonLabel"),
    reasons: {
      answer: t("reasons.answer"),
      question: t("reasons.question"),
      explanation: t("reasons.explanation"),
      other: t("reasons.other"),
    },
    note: t("note"),
    placeholder: t("placeholder"),
    cancel: t("cancel"),
    send: t("send"),
    sending: t("sending"),
    failed: t("failed"),
    sentTitle: t("sentTitle"),
    sentText: t("sentText"),
    ok: t("ok"),
  };
}
