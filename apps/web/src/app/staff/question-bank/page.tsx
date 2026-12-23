import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { ClipboardCheckIcon, FilePenLineIcon, FlagIcon, UndoIcon, PencilLineIcon, ScanTextIcon } from "lucide-react";
import { filledButton, outlineButton } from "@/components/common/buttons";
import { QbAiJobs } from "@/components/qb-dashboard/qb-ai-jobs";
import { QbMyQuestions } from "@/components/qb-dashboard/qb-my-questions";
import { QbOverview } from "@/components/qb-dashboard/qb-overview";
import { QbStatCard, QbStatGrid } from "@/components/question-bank/qb-stat-card";
import { routes } from "@/config/site";
import { defaultLocale, isLocale } from "@/i18n/config";
import { formatNumber } from "@/lib/format";
import { getMockQbCatalog, getMockQbDrafts, getMockQbMyCounts, getMockQbOverview, getMockQbReturned } from "@/lib/mock-data/question-bank";
import { getMockQbAiJobs } from "@/lib/mock-data/question-bank-ai";
import { hasQbPermission, requireStaff, savesDirectly } from "@/lib/mock-data/staff";

export const instant = false; // কে login করা তা API থেকে জানা পর্যন্ত page অপেক্ষা করে (D-142)

// Q-01 প্রশ্নব্যাংকের ড্যাশবোর্ড (spec 3)। Shell `layout.tsx`-এ (QB-2)।
// Editor, Teacher, Sub Admin: শিরোনামের সারি, সংখ্যার ৪টা card, "AI-এর কাজ" (QB-3), ফেরত/খসড়া জায়গায় ঠিক করা (QB-4)।
// Super Admin: একই শিরোনামের সারি, তারপর পুরো প্রশ্নব্যাংকের overview (QB-5, spec ৩.২)।
export async function generateMetadata() {
  const t = await getTranslations("QuestionBank");
  return { title: `${t("nav.dashboard")} | ${t("title")} | Academic Classes` };
}

export default async function QuestionBankPage() {
  const user = await requireStaff();
  const rawLocale = await getLocale();
  const locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const t = await getTranslations("QbDashboard");
  const tq = await getTranslations("QuestionBank");
  const canAdd = hasQbPermission(user, "addQuestion");
  const canAi = hasQbPermission(user, "aiImport");

  // শিরোনামের সারি: বাঁয়ে h1, ডানে মূল কাজ (spec 2.2); permission না থাকলে button নেই
  const header = (
    <div className="flex flex-wrap items-center gap-3">
      <h1 className="text-[22px] font-bold lg:text-[30px]">{tq("nav.dashboard")}</h1>
      <span className="flex-1" />
      {canAdd && (
        <Link href={routes.qbWrite} className={outlineButton}>
          <PencilLineIcon aria-hidden="true" className="size-[18px]" />
          {tq("nav.write")}
        </Link>
      )}
      {canAi && (
        <Link href={routes.qbAiImport} className={filledButton}>
          <ScanTextIcon aria-hidden="true" className="size-[18px]" />
          {tq("nav.aiImport")}
        </Link>
      )}
    </div>
  );

  if (user.role === "superAdmin") {
    return (
      <div className="flex flex-col gap-6">
        {header}
        <QbOverview data={await getMockQbOverview(user)} locale={locale} />
      </div>
    );
  }

  const [counts, jobs, returned, drafts, catalog] = await Promise.all([
    getMockQbMyCounts(user),
    getMockQbAiJobs(user).then((list) => list.filter((job) => job.status === "reading" || job.status === "review")),
    getMockQbReturned(user),
    getMockQbDrafts(user),
    getMockQbCatalog(),
  ]);
  const questions = (count: number) => t("questions", { count, countText: formatNumber(count, locale) });
  return (
    <div className="flex flex-col gap-6">
      {header}

      <QbStatGrid label={t("countsLabel")}>
        <QbStatCard href="#qb-returned" icon={UndoIcon} value={questions(counts.returned)} label={t("returned")} />
        <QbStatCard href="#qb-drafts" icon={FilePenLineIcon} value={questions(counts.drafts)} label={t("drafts")} />
        <QbStatCard href={routes.qbQuestions} icon={ClipboardCheckIcon} value={questions(counts.pending)} label={t("pending")} />
        <QbStatCard href={routes.qbReports} icon={FlagIcon} value={questions(counts.reports)} label={t("reports")} />
      </QbStatGrid>

      <QbAiJobs jobs={jobs} locale={locale} />

      <QbMyQuestions returned={returned} drafts={drafts} catalog={catalog} direct={savesDirectly(user)} locale={locale} />
    </div>
  );
}
