"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useDraft } from "@/components/staff/draft-status";
import { LeaveGuard } from "@/components/staff/leave-guard";
import { StaffTabs } from "@/components/staff/staff-tabs";
import type { SiteDrafts } from "@/lib/api/staff";
import type { SiteTab } from "@/lib/api/staff-types";
import { isHeld } from "@/lib/site-editor/field-problems";
import { siteRules, type SiteSaver, siteSaver, siteTabs } from "@/lib/site-editor/site-tabs";
import { ContactTab } from "./contact-tab";
import { DisplayTab } from "./display-tab";
import { FaqsTab } from "./faqs-tab";
import { HomeTab, type SiteCourses } from "./home-tab";
import { PoliciesTab } from "./policies-tab";

function useSaver<Tab extends SiteTab>(tab: Tab, drafts: SiteDrafts) {
  const [saver] = useState<SiteSaver<Tab>>(() => siteSaver(tab, drafts[tab]));
  useEffect(() => saver.start(), [saver]);
  const { form, sync } = useDraft(saver);
  const { problems } = siteRules[tab].read(form);
  return { saver, hasProblem: Object.keys(problems).length > 0, isStuck: saver.isUnsaved() && (isHeld(problems) || sync !== "idle") };
}

// G-25 সাইটের লেখা। পাঁচ ট্যাবের লেখা একসাথে এখানে থাকে, তাই ট্যাব বদলালে কিছু হারায় না; প্রতিটা আলাদা করে সাইটে যায়।
export function SiteEditor({ drafts, courses, today }: { drafts: SiteDrafts; courses: SiteCourses; today: string }) {
  const t = useTranslations("SiteAdmin");
  const ta = useTranslations("Admin");
  const home = useSaver("home", drafts);
  const faqs = useSaver("faqs", drafts);
  const policies = useSaver("policies", drafts);
  const contact = useSaver("contact", drafts);
  const display = useSaver("display", drafts);
  const all = { home, faqs, policies, contact, display };
  const asked = useSearchParams().get("tab");
  const tab = siteTabs.find((name) => name === asked) ?? "home";

  return (
    <div className="flex flex-col gap-4 lg:gap-5">
      <h1 className="text-[22px] font-bold lg:text-[30px]">{t("title")}</h1>
      <StaffTabs
        label={t("parts")}
        param="tab"
        current={tab}
        tabs={siteTabs.map((name) => ({ name, label: t(`tabs.${name}`), hasProblem: all[name].hasProblem }))}
      />
      {tab === "home" && <HomeTab saver={home.saver} courses={courses} today={today} />}
      {tab === "faqs" && <FaqsTab saver={faqs.saver} />}
      {tab === "policies" && <PoliciesTab saver={policies.saver} />}
      {tab === "contact" && <ContactTab saver={contact.saver} />}
      {tab === "display" && <DisplayTab saver={display.saver} />}
      <LeaveGuard isStuck={Object.values(all).some(({ isStuck }) => isStuck)}>{ta("leaveText")}</LeaveGuard>
    </div>
  );
}
