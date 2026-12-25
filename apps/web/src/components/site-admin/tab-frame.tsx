"use client";

import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { DraftButtons, DraftSync, useDraft } from "@/components/staff/draft-status";
import type { SiteTab } from "@/lib/api/staff-types";
import { isHeld, type Problems } from "@/lib/site-editor/field-problems";
import { finishSite, type SiteForms, siteRules, type SiteSaver } from "@/lib/site-editor/site-tabs";

export type TabProps<Tab extends SiteTab> = { saver: SiteSaver<Tab> };

/** একটা ট্যাবের form, আর কোন ঘরে কী সমস্যা */
export function useTab<Tab extends SiteTab>(tab: Tab, saver: SiteSaver<Tab>) {
  const ta = useTranslations("Admin");
  const form: SiteForms[Tab] = useDraft(saver).form;
  const { problems } = siteRules[tab].read(form);
  const errorOf = (field: string) => (problems[field] ? ta(`problems.${problems[field]}`) : null);
  return { form, problems, errorOf };
}

/** ট্যাবের উপরে লেখা কোথায় আছে আর "সাইটে দিন", নিচে তার ঘরগুলো */
export function TabFrame<Tab extends SiteTab>({
  tab,
  saver,
  problems,
  onProblems,
  children,
}: {
  tab: Tab;
  saver: SiteSaver<Tab>;
  problems: Problems;
  /** সাইটে দেওয়া গেল না; সমস্যার ঘরটা না দেখা গেলে সেখানে নেওয়া */
  onProblems?: () => void;
  children: ReactNode;
}) {
  const t = useTranslations("CourseAdmin");
  const problem = Object.keys(problems).length > 0 ? t("applyFirst") : null;
  return (
    <div className="flex flex-col gap-4 lg:gap-5">
      <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <DraftSync saver={saver} isHeld={isHeld(problems)} />
        <DraftButtons saver={saver} problem={problem} onProblem={onProblems} finish={(what) => finishSite(saver, tab, what)} />
      </div>
      {children}
    </div>
  );
}
