"use client";

import { useTranslations } from "next-intl";
import { StaffCard } from "@/components/staff/staff-card";
import { StaffTextField } from "@/components/staff/staff-field";
import { useEnglish, WordsField } from "@/components/staff/words-field";
import { linkFields } from "@/lib/site-editor/contact-form";
import { TabFrame, type TabProps, useTab } from "./tab-frame";

const pair = "grid items-start gap-3.5 md:grid-cols-2";

// G-25 "যোগাযোগ ও link" (AS-B20)। বদলালে footer, যোগাযোগের page আর WhatsApp-এর সব button-এ একসাথে বদলায়।
export function ContactTab({ saver }: TabProps<"contact">) {
  const t = useTranslations("SiteAdmin.contact");
  const { form, problems, errorOf } = useTab("contact", saver);
  const { english, button } = useEnglish([form.address, form.officeHours]);
  const text = (field: "whatsapp" | "phone" | "email" | "tradeLicenseNumber" | (typeof linkFields)[number]) => ({
    label: t(field),
    value: form[field],
    onChange: (value: string) => saver.edit({ [field]: value }),
    error: errorOf(field),
  });
  return (
    <TabFrame tab="contact" saver={saver} problems={problems}>
      <StaffCard title={t("title")} hint={t("emptyHint")}>
        <div className={pair}>
          <StaffTextField {...text("whatsapp")} inputMode="numeric" />
          <StaffTextField {...text("phone")} inputMode="numeric" />
          <StaffTextField {...text("email")} />
          <StaffTextField {...text("tradeLicenseNumber")} />
        </div>
        <WordsField label={t("address")} value={form.address} onChange={(address) => saver.edit({ address })} english={english} error={errorOf("address")} />
        <WordsField
          label={t("officeHours")}
          value={form.officeHours}
          onChange={(officeHours) => saver.edit({ officeHours })}
          english={english}
          error={errorOf("officeHours")}
        />
        {button}
      </StaffCard>
      <StaffCard title={t("links")} hint={t("emptyHint")}>
        <div className={pair}>
          {linkFields.map((field) => (
            <StaffTextField key={field} {...text(field)} inputMode="url" />
          ))}
        </div>
      </StaffCard>
    </TabFrame>
  );
}
