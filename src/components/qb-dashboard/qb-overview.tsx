import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ChevronRightIcon, ClipboardCheckIcon, FlagIcon, LibraryIcon, ScanTextIcon, SparklesIcon } from "lucide-react";
import { focusRing, outlineButton } from "@/components/common/buttons";
import { cardHover } from "@/components/common/card";
import { QbStatCard, QbStatGrid } from "@/components/question-bank/qb-stat-card";
import { qbOverviewSettings, routes } from "@/config/site";
import type { Locale } from "@/i18n/config";
import { formatNumber, formatPercent } from "@/lib/format";
import { formatDayMonth } from "@/lib/schedule-format";
import type { QbOverview as QbOverviewData } from "@/lib/types";
import { cn } from "@/lib/utils";

// Q-01 Super Admin-এর ড্যাশবোর্ড (spec ৩.২, wireframe Q01-Home-Admin): পুরো প্রশ্নব্যাংকের সারসংক্ষেপ।
// প্রতিটা অংশ `qbOverviewSettings`-এর flag-এ (D-204)। সংখ্যার card বাদে বাকি card দুই কলামে (lg), ছোট screen-এ এক কলামে।
// বেশিরভাগ শুধু দেখা; AI সাবস্ক্রিপশন card আর কম প্রশ্নের অধ্যায়ের সারি চাপা যায়।

const panel = "flex flex-col gap-3 rounded-[10px] border bg-card p-4 md:p-5";
const panelTitle = "text-lg font-bold";

export async function QbOverview({ data, locale }: { data: QbOverviewData; locale: Locale }) {
  const t = await getTranslations("QbDashboard.overview");
  const td = await getTranslations("QbDashboard");
  const troles = await getTranslations("Staff.roles");
  const s = qbOverviewSettings;
  const n = (value: number) => formatNumber(value, locale);
  const questions = (count: number) => td("questions", { count, countText: n(count) });
  const maxSubject = Math.max(1, ...data.bySubject.map((item) => item.count));
  const totalSubject = data.bySubject.reduce((sum, item) => sum + item.count, 0);
  const low = data.lowChapters.filter((item) => item.count < s.lowChapterLimit);
  const showCards = s.showPending || s.showReports || s.showApproved || s.showAddedThisMonth;

  return (
    <>
      {showCards && (
        <QbStatGrid label={t("countsLabel")}>
          {s.showPending && <QbStatCard href={routes.qbApprovals} icon={ClipboardCheckIcon} value={questions(data.pending)} label={td("pending")} />}
          {s.showReports && <QbStatCard href={routes.qbReports} icon={FlagIcon} value={questions(data.reports)} label={td("reports")} />}
          {s.showApproved && <QbStatCard href={routes.qbQuestions} icon={LibraryIcon} value={questions(data.approved)} label={t("approved")} />}
          {s.showAddedThisMonth && (
            <QbStatCard href={routes.qbQuestions} icon={SparklesIcon} value={questions(data.addedThisMonth)} label={t("addedThisMonth")} />
          )}
        </QbStatGrid>
      )}

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
        {/* AI সাবস্ক্রিপশন: পুরো card link (AI খরচের পাতা Q06-Cost আসা পর্যন্ত Q-06) */}
        {s.showAiUsage && (
          <Link href={routes.qbAiImport} className={cn(panel, cardHover, focusRing)}>
            <span className="flex items-center justify-between gap-2">
              <h2 className={panelTitle}>{t("ai.title")}</h2>
              <ChevronRightIcon aria-hidden="true" className="size-5 text-muted-foreground" />
            </span>
            <span className="text-sm text-muted-foreground">{t("ai.thisMonth")}</span>
            <span
              role="meter"
              aria-label={t("ai.meterLabel")}
              aria-valuenow={data.aiUsage.percent}
              aria-valuemin={0}
              aria-valuemax={100}
              className="relative block h-3 rounded-full bg-muted dark:bg-white/12"
            >
              <span
                className={cn(
                  "absolute inset-y-0 left-0 rounded-full",
                  data.aiUsage.percent >= s.aiWarnPercent ? "bg-destructive" : "bg-primary"
                )}
                style={{ width: `${Math.min(100, data.aiUsage.percent)}%` }}
              />
              {/* সতর্কতার দাগ */}
              <span aria-hidden="true" className="absolute -inset-y-1 w-0.5 rounded-full bg-foreground/60" style={{ left: `${s.aiWarnPercent}%` }} />
            </span>
            <span aria-hidden="true" className="relative block h-4 text-xs text-muted-foreground">
              <span className="absolute left-0">{formatPercent(0, locale)}</span>
              <span className="absolute -translate-x-1/2" style={{ left: `${s.aiWarnPercent}%` }}>
                {formatPercent(s.aiWarnPercent, locale)}
              </span>
              <span className="absolute right-0">{formatPercent(100, locale)}</span>
            </span>
            <span className="text-[15px]">
              <b className="text-xl">{formatPercent(data.aiUsage.percent, locale)}</b>{" "}
              {t("ai.used", { date: formatDayMonth(data.aiUsage.resetsAt, locale) })}
            </span>
            <span className="text-sm text-muted-foreground">{t("ai.warn", { percent: formatPercent(s.aiWarnPercent, locale) })}</span>
          </Link>
        )}

        {s.showPapers && (
          <section aria-labelledby="qb-papers" className={panel}>
            <h2 id="qb-papers" className={panelTitle}>
              {t("papers.title")}
            </h2>
            <p className="text-sm text-muted-foreground">{t("papers.thisMonth")}</p>
            <dl className="grid grid-cols-3 gap-3">
              {[
                [data.papers.papers, t("papers.papers")],
                [data.papers.onlineExams, t("papers.exams")],
                [data.papers.students, t("papers.students")],
              ].map(([value, label]) => (
                <div key={label} className="flex flex-col-reverse gap-0.5">
                  <dt className="text-sm text-muted-foreground">{label}</dt>
                  <dd className="text-2xl font-bold">{n(value as number)}</dd>
                </div>
              ))}
            </dl>
            <p className="text-sm">
              <span className="text-muted-foreground">{t("papers.top")}</span> <b>{data.papers.topChapter}</b>
            </p>
          </section>
        )}

        {s.showBySubject && data.bySubject.length > 0 && (
          <section aria-labelledby="qb-by-subject" className={panel}>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 id="qb-by-subject" className={panelTitle}>
                {t("bySubject.title")}
              </h2>
              <span className="text-sm text-muted-foreground">{t("bySubject.total", { count: totalSubject, countText: n(totalSubject) })}</span>
            </div>
            <ul className="flex flex-col gap-2.5">
              {data.bySubject.map((item) => (
                <li key={item.subjectId} className="grid grid-cols-[minmax(0,120px)_minmax(0,1fr)_44px] items-center gap-2.5 text-sm sm:grid-cols-[minmax(0,170px)_minmax(0,1fr)_52px] sm:gap-3">
                  <span className="truncate" title={item.name}>
                    {item.name}
                  </span>
                  <span aria-hidden="true" className="block h-2.5 rounded-full bg-muted dark:bg-white/12">
                    <span className="block h-full rounded-full bg-primary" style={{ width: `${(item.count / maxSubject) * 100}%` }} />
                  </span>
                  <b className="text-right tabular-nums">{n(item.count)}</b>
                </li>
              ))}
            </ul>
          </section>
        )}

        {s.showLowChapters && low.length > 0 && (
          <section aria-labelledby="qb-low" className={panel}>
            <h2 id="qb-low" className={panelTitle}>
              {t("low.title")}
            </h2>
            <ul className="flex flex-col divide-y">
              {low.map((item) => (
                <li key={item.chapterId}>
                  <Link
                    href={`${routes.qbQuestions}?chapter=${encodeURIComponent(item.chapterId)}`}
                    className={cn("flex min-h-12 items-center gap-3 rounded-md py-2 hover:text-primary", focusRing)}
                  >
                    <span className="flex min-w-0 flex-1 flex-col">
                      <b className="text-[15px]">{item.name}</b>
                      <span className="text-[13px] text-muted-foreground">{item.subject}</span>
                    </span>
                    <span className="shrink-0 font-semibold text-primary">{t("low.count", { countText: n(item.count) })}</span>
                    <ChevronRightIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
                  </Link>
                </li>
              ))}
            </ul>
            <div>
              <Link href={routes.qbAiImport} className={outlineButton}>
                <ScanTextIcon aria-hidden="true" className="size-[18px]" />
                {t("low.addWithAi")}
              </Link>
            </div>
          </section>
        )}

        {s.showContributors && data.contributors.length > 0 && (
          <section aria-labelledby="qb-contributors" className={panel}>
            <h2 id="qb-contributors" className={panelTitle}>
              {t("people.title")}
            </h2>
            <div className="-mx-1 overflow-x-auto px-1">
              <table aria-labelledby="qb-contributors" className="w-full min-w-[280px] text-sm">
                <thead>
                  <tr className="border-b text-left text-muted-foreground">
                    <th scope="col" className="py-2 pr-2 sm:pr-3 font-semibold">
                      {t("people.who")}
                    </th>
                    <th scope="col" className="py-2 pr-2 sm:pr-3 font-semibold">
                      {t("people.role")}
                    </th>
                    <th scope="col" className="py-2 pr-2 sm:pr-3 text-right font-semibold">
                      {t("people.thisMonth")}
                    </th>
                    <th scope="col" className="py-2 text-right font-semibold">
                      {t("people.returned")}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {data.contributors.map((person) => (
                    <tr key={person.id} className="border-b last:border-b-0">
                      <th scope="row" className="py-2.5 pr-2 sm:pr-3 text-left font-semibold">
                        {person.name}
                      </th>
                      <td className="py-2.5 pr-2 sm:pr-3 text-muted-foreground">{troles(person.role)}</td>
                      <td className="py-2.5 pr-2 sm:pr-3 text-right tabular-nums">{t("people.count", { countText: n(person.thisMonth) })}</td>
                      <td className="py-2.5 text-right tabular-nums">{t("people.count", { countText: n(person.returned) })}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {s.showSources && (
          <section aria-labelledby="qb-sources" className={panel}>
            <h2 id="qb-sources" className={panelTitle}>
              {t("sources.title")}
            </h2>
            <p className="text-[15px]">
              <span className="text-muted-foreground">{t("sources.thisMonth")}</span>{" "}
              <b className="text-xl">{formatPercent(data.sources.ai, locale)}</b> {t("sources.ai")}
            </p>
            {/* ভাগের দাগ: AI, হাতে, Excel (নিচের লেখায় সব সংখ্যা আছে, তাই দাগটা শুধু চোখের জন্য) */}
            <span aria-hidden="true" className="flex h-3 overflow-hidden rounded-full bg-muted dark:bg-white/12">
              <span className="bg-primary" style={{ width: `${data.sources.ai}%` }} />
              <span className="bg-primary/55" style={{ width: `${data.sources.manual}%` }} />
              <span className="bg-primary/25" style={{ width: `${data.sources.excel}%` }} />
            </span>
            <p className="text-sm text-muted-foreground">
              {t("sources.rest", { manual: formatPercent(data.sources.manual, locale), excel: formatPercent(data.sources.excel, locale) })}
            </p>
            <dl className="grid grid-cols-3 gap-3 border-t pt-3">
              {[
                [t("sources.days", { count: data.avgApprovalDays, countText: n(data.avgApprovalDays) }), t("sources.avgApproval")],
                [formatPercent(data.returnRate, locale), t("sources.returned")],
                [t("sources.reportsValue", { countText: n(data.openReports) }), t("sources.openReports")],
              ].map(([value, label]) => (
                <div key={label} className="flex flex-col-reverse gap-0.5">
                  <dt className="text-[13px] text-muted-foreground">{label}</dt>
                  <dd className="text-lg font-bold">{value}</dd>
                </div>
              ))}
            </dl>
          </section>
        )}
      </div>
    </>
  );
}
