"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { StaffTextField } from "@/components/staff/staff-field";
import type { ContactProblem } from "@/lib/member-form";

/** ফোন আর ঠিকানার ঘর; নতুন staff যোগে আর পরে বদলানোয় একই */
export function ContactFields({
  phone,
  address,
  problem,
  onChange,
}: {
  phone: string;
  address: string;
  problem: ContactProblem | null;
  onChange: (change: { phone?: string; address?: string }) => void;
}) {
  const t = useTranslations("MemberAdmin.add");
  // লেখার মাঝখানে ভুল ধরা হয় না, ঘর থেকে বেরোলে
  const [leftPhone, setLeftPhone] = useState(false);
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <StaffTextField
        label={t("phone")}
        value={phone}
        onChange={(value) => onChange({ phone: value })}
        onBlur={() => setLeftPhone(true)}
        error={leftPhone && phone && problem === "phone" ? t("phoneError") : null}
        inputMode="tel"
      />
      <StaffTextField
        label={t("address")}
        value={address}
        onChange={(value) => onChange({ address: value })}
        error={problem === "address" ? t("addressError") : null}
      />
    </div>
  );
}
