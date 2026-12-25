"use client";

import { useTranslations } from "next-intl";
import { FaqList } from "@/components/staff/faq-list";
import { StaffCard } from "@/components/staff/staff-card";
import { useEnglish } from "@/components/staff/words-field";
import { maxFaqs } from "@/lib/site-editor/site-tabs";
import { TabFrame, type TabProps, useTab } from "./tab-frame";

// G-25 "সাধারণ প্রশ্ন" (AS-B20)
export function FaqsTab({ saver }: TabProps<"faqs">) {
  const t = useTranslations("SiteAdmin");
  const { form, problems, errorOf } = useTab("faqs", saver);
  const { english, button } = useEnglish(form.faqs.flatMap(({ question, answer }) => [question, answer]));
  return (
    <TabFrame tab="faqs" saver={saver} problems={problems}>
      <StaffCard title={t("tabs.faqs")} hint={t("faqs.hint")}>
        <FaqList
          faqs={form.faqs}
          onChange={(faqs) => saver.edit({ faqs })}
          english={english}
          errorOf={({ id }) => (problems[id] === "missing" ? t("faqs.half") : errorOf(id))}
          max={maxFaqs}
        />
        {form.faqs.length > 0 && button}
      </StaffCard>
    </TabFrame>
  );
}
