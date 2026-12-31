"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { filledButton, outlineButton } from "@/components/common/buttons";
import { QbAiDialog } from "@/components/qb-ai/qb-ai-dialog";
import { StaffTextArea } from "@/components/staff/staff-field";
import { defaultLocale, isLocale } from "@/i18n/config";
import type { Invitation } from "@/lib/api/staff-types";
import { whatsappMessageUrl } from "@/lib/member-form";
import { formatDayMonthOf } from "@/lib/schedule-format";

export type InvitationToSend = Pick<Invitation, "email" | "phone" | "role" | "expiresAt">;

/** ST-B07: লেখাটা তৈরি, বদলানো যায়; "Send" চাপেন Super Admin নিজে, WhatsApp-এ */
export function SendInvitation({ invitation: { email, phone, role, expiresAt }, onClose }: { invitation: InvitationToSend; onClose: () => void }) {
  const t = useTranslations("MemberAdmin.send");
  const roleName = useTranslations("Staff.roles");
  const ta = useTranslations("Admin");
  const locale = useLocale();
  const [message, setMessage] = useState(() =>
    t("message", {
      email,
      role: roleName(role),
      site: window.location.origin,
      date: formatDayMonthOf(expiresAt, isLocale(locale) ? locale : defaultLocale),
    }),
  );
  return (
    <QbAiDialog open onClose={onClose} title={t("title", { email })} closeLabel={ta("close")}>
      <StaffTextArea label={t("label", { email })} value={message} onChange={setMessage} hint={phone ? t("hint", { phone }) : t("hintNoPhone")} rows={5} />
      <div className="flex flex-wrap justify-end gap-2.5">
        <button type="button" onClick={onClose} className={outlineButton}>
          {t("later")}
        </button>
        <a href={whatsappMessageUrl(phone, message)} target="_blank" rel="noreferrer" onClick={onClose} className={filledButton}>
          {t("go")}
        </a>
      </div>
    </QbAiDialog>
  );
}
