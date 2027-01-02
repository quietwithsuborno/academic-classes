"use client";

import { type ReactNode, useState } from "react";
import { useTranslations } from "next-intl";
import { isReason } from "@/lib/member-form";
import { StaffConfirm } from "./staff-confirm";
import { StaffTextArea } from "./staff-field";

/** যে কাজে কারণ লিখতেই হয়; তার আগে বোতাম বন্ধ */
export function ReasonDialog({
  title,
  reasonLabel,
  whoSees,
  confirmLabel,
  cancelLabel,
  onConfirm,
  onClose,
  children,
}: {
  title: string;
  reasonLabel: string;
  /** কারণটা কারা দেখবেন */
  whoSees: string;
  confirmLabel: string;
  cancelLabel: string;
  /** কাজ হলে null, না হলে কেন হলো না */
  onConfirm: (reason: string) => Promise<string | null>;
  onClose: () => void;
  children: ReactNode;
}) {
  const t = useTranslations("Admin");
  const [reason, setReason] = useState("");
  const isTooLong = reason.trim().length > 3 && !isReason(reason);
  return (
    <StaffConfirm
      title={title}
      confirmLabel={confirmLabel}
      cancelLabel={cancelLabel}
      canConfirm={isReason(reason)}
      onConfirm={() => onConfirm(reason.trim())}
      onClose={onClose}
    >
      {children}
      <StaffTextArea label={reasonLabel} value={reason} onChange={setReason} hint={whoSees} error={isTooLong ? t("problems.tooLong") : null} rows={3} />
    </StaffConfirm>
  );
}
