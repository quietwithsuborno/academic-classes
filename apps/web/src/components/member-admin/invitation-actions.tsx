"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { outlineButton } from "@/components/common/buttons";
import { StaffConfirm } from "@/components/staff/staff-confirm";
import { api } from "@/lib/api/client";
import { answerTime, ask } from "@/lib/api/staff-call";
import type { Invitation } from "@/lib/api/staff-types";
import { resultOf } from "@/lib/member-form";
import { AddMemberDialog } from "./add-member";
import { SendInvitation } from "./send-invitation";

/** আমন্ত্রণের সারির বোতাম (ST-B04): চালু থাকলে পাঠানো আর বাতিল, সময় শেষ হলে আবার দেওয়া আর মোছা */
export function InvitationActions({ invitation, ownId }: { invitation: Invitation; ownId: string }) {
  const t = useTranslations("MemberAdmin");
  const role = useTranslations("Staff.roles");
  const ta = useTranslations("Admin");
  const router = useRouter();
  const [open, setOpen] = useState<"first" | "cancel" | null>(null);
  const { id, email, phone, address, expired } = invitation;
  const close = () => setOpen(null);

  const cancel = async () => {
    const answer = await ask(api.POST("/api/v1/staff-invitations/{id}/cancel", { params: { path: { id } }, signal: answerTime() }));
    // NOT_FOUND: এর মাঝে কেউ বাতিল করেছেন, বা তিনি login করে ফেলেছেন। নতুন তালিকাতেই দেখা যাবে।
    if (!answer.ok && answer.code !== "NOT_FOUND") return ta(`results.${resultOf(answer)}`);
    router.refresh();
    return null;
  };

  const kind = expired ? "old" : "open";
  const first = t(`actions.${kind}.first`);
  const second = t(`actions.${kind}.cancel`);
  return (
    <span className="flex flex-wrap gap-2 py-1">
      <button type="button" onClick={() => setOpen("first")} aria-label={`${first}: ${email}`} className={outlineButton}>
        {first}
      </button>
      <button type="button" onClick={() => setOpen("cancel")} aria-label={`${second}: ${email}`} className={outlineButton}>
        {second}
      </button>
      {open === "first" && !expired && <SendInvitation invitation={invitation} onClose={close} />}
      {open === "first" && expired && (
        <AddMemberDialog ownId={ownId} first={{ email, phone: phone ?? "", address: address ?? "", role: invitation.role }} onClose={close} />
      )}
      {open === "cancel" && (
        <StaffConfirm
          title={t(`cancel.${kind}.title`, { email })}
          confirmLabel={t(`cancel.${kind}.confirm`)}
          cancelLabel={t("cancel.no")}
          onConfirm={cancel}
          onClose={close}
        >
          <p>{t(`cancel.${kind}.text`, { email, role: role(invitation.role) })}</p>
        </StaffConfirm>
      )}
    </span>
  );
}
