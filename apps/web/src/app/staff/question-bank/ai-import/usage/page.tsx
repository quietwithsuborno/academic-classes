import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { getLocale, getTranslations } from "next-intl/server";
import { SparklesIcon } from "lucide-react";
import { outlineButton } from "@/components/common/buttons";
import { qbAiSettings, routes } from "@/config/site";
import { defaultLocale, isLocale } from "@/i18n/config";
import { formatNumber, formatPercent } from "@/lib/format";
import { getMockQbAiUsage } from "@/lib/mock-data/question-bank-ai";
import { requireStaff } from "@/lib/mock-data/staff";
import { formatDayMonth } from "@/lib/schedule-format";
import { cn } from "@/lib/utils";

export const instant = false; // কে login করা তা API থেকে জানা পর্যন্ত page অপেক্ষা করে (D-142)

// Q-06 AI-এর ব্যবহার (wireframe Q06-Cost, spec §৮.৬, Super Admin): এ মাসের সীমার কতটা গেল (৮০%-এ দাগ), বাকি,
// কত পাতা পড়া / প্রশ্ন তৈরি / সেভ, আর কে কতটা ব্যবহার করেছেন। সীমা শেষে AI থামে, হাতে লেখা আর Excel চলে।
export async function generateMetadata() {
  const t = await getTranslations("QbAiUsage");
  const tq = await getTranslations("QuestionBank");
  return { title: `${t("title")} | ${tq("title")} | Academic Classes` };
}

export default function QbAiUsagePage() {
  return (
    <Suspense>
      <QbAiUsageContent />
    </Suspense>
  );
}

async function QbAiUsageContent() {
  await requireStaff("aiUsage");
  await connection();
  const rawLocale = await getLocale();
  const locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const t = await getTranslations("QbAiUsage");
  const troles = await getTranslations("Staff.roles");
  const usage = await getMockQbAiUsage();
  const n = (value: number) => formatNumber(value, locale);
  const p = (value: number) => formatPercent(Math.round(value), locale);
  const used = Math.min(100, Math.max(0, usage.usedPercent));
  const warn = qbAiSettings.warnPercent;
  const over = used >= warn;

  const cards = [
    { label: t("left"), value: p(100 - used) },
    { label: t("pages"), value: t("countN", { n: n(usage.pagesRead) }) },
    { label: t("made"), value: t("countN", { n: n(usage.questionsMade) }) },
    { label: t("saved"), value: t("countN", { n: n(usage.questionsSaved) }) },
  ];

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h1 className="text-[22px] font-bold lg:text-[30px]">{t("title")}</h1>
        <Link href={routes.qbAiImport} className={outlineButton}>
          <SparklesIcon aria-hidden="true" className="size-[18px]" />
          {t("add")}
        </Link>
      </div>

      <section aria-labelledby="qb-ai-plan" className="flex flex-col gap-4 rounded-[10px] border bg-card px-4 py-4 md:px-6 md:py-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="qb-ai-plan" className="text-lg font-bold">
            {t("subscription")} <span className="font-normal text-muted-foreground">· {usage.plan}</span>
          </h2>
          <p className="text-sm text-muted-foreground">{t("resets", { date: formatDayMonth(usage.resetsAt, locale) })}</p>
        </div>
        <div className="flex flex-wrap items-baseline gap-x-2">
          <span className={cn("text-3xl font-bold", over && "text-primary")}>{p(used)}</span>
          <span className="text-[15px] text-muted-foreground">{t("used")}</span>
        </div>
        <div>
          <span
            role="meter"
            aria-label={t("meterLabel")}
            aria-valuenow={Math.round(used)}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuetext={p(used)}
            className="relative block h-3 rounded-full bg-muted dark:bg-white/12"
          >
            <span className={cn("absolute inset-y-0 left-0 rounded-full", over ? "bg-destructive" : "bg-primary")} style={{ width: `${used}%` }} />
            <span aria-hidden="true" className="absolute -top-1 -bottom-1 w-0.5 bg-foreground" style={{ left: `${warn}%` }} />
          </span>
          <div aria-hidden="true" className="relative mt-1.5 h-5 text-xs text-muted-foreground">
            <span className="absolute left-0">{p(0)}</span>
            <span className="absolute -translate-x-1/2 font-semibold text-foreground" style={{ left: `${warn}%` }}>
              {p(warn)}
            </span>
            <span className="absolute right-0">{p(100)}</span>
          </div>
        </div>
        <ul className="flex flex-col gap-1 text-[15px]">
          <li>{t("warn", { p: p(warn) })}</li>
          <li className="text-muted-foreground">{t("stopNote")}</li>
        </ul>
      </section>

      <ul aria-label={t("cardsLabel")} className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {cards.map((card) => (
          <li key={card.label} className="flex flex-col gap-1 rounded-[10px] border bg-card px-4 py-3.5">
            <span className="text-2xl font-bold">{card.value}</span>
            <span className="text-sm text-muted-foreground">{card.label}</span>
          </li>
        ))}
      </ul>

      <section aria-labelledby="qb-ai-people" className="flex flex-col gap-3">
        <h2 id="qb-ai-people" className="text-lg font-bold">
          {t("peopleTitle")}
        </h2>
        <div tabIndex={0} className="overflow-x-auto rounded-[10px] border bg-card focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
          <table className="w-full min-w-[560px] border-collapse text-left text-[15px]">
            <thead className="bg-muted/60 text-sm">
              <tr>
                <th scope="col" className="px-4 py-2.5 font-semibold">
                  {t("name")}
                </th>
                <th scope="col" className="px-4 py-2.5 font-semibold">
                  {t("role")}
                </th>
                <th scope="col" className="px-4 py-2.5 text-right font-semibold">
                  {t("pagesCol")}
                </th>
                <th scope="col" className="px-4 py-2.5 text-right font-semibold">
                  {t("questionsCol")}
                </th>
                <th scope="col" className="px-4 py-2.5 font-semibold">
                  {t("percentCol")}
                </th>
              </tr>
            </thead>
            <tbody>
              {usage.people.map((person) => (
                <tr key={person.id} className="border-t">
                  <th scope="row" className="px-4 py-3 font-semibold">
                    {person.name}
                  </th>
                  <td className="px-4 py-3">{troles(person.role)}</td>
                  <td className="px-4 py-3 text-right">{n(person.pages)}</td>
                  <td className="px-4 py-3 text-right">{n(person.questions)}</td>
                  <td className="px-4 py-3">
                    <span className="flex items-center gap-2">
                      <span aria-hidden="true" className="relative block h-2 w-24 overflow-hidden rounded-full bg-muted dark:bg-white/12">
                        <span className="absolute inset-y-0 left-0 rounded-full bg-primary" style={{ width: `${person.percent}%` }} />
                      </span>
                      {p(person.percent)}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
