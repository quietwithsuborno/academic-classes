import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { filledButton, outlineButton } from "@/components/common/buttons";
import { ProgressBar } from "@/components/common/progress-bar";
import { QbRow, QbRows } from "@/components/question-bank/qb-rows";
import { routes } from "@/config/site";
import type { Locale } from "@/i18n/config";
import { formatNumber } from "@/lib/format";
import type { QbAiJob } from "@/lib/types";

// Q-01 "AI-এর কাজ" (spec 3.1, wireframe Main): প্রতিটা কাজ এক সারি — ফাইল · পাতা, ডানে অবস্থা।
// সারি খুললে: পড়া শেষ হলে কয়টা ঠিক / কয়টা দেখতে হবে আর স্টুডিও; পড়া চললে অগ্রগতি আর তৈরিগুলো দেখা।
// কাজ না থাকলে পুরো অংশ নেই।
export async function QbAiJobs({ jobs, locale }: { jobs: QbAiJob[]; locale: Locale }) {
  if (jobs.length === 0) return null;
  const t = await getTranslations("QbDashboard.aiJobs");
  const n = (value: number) => formatNumber(value, locale);

  return (
    <section aria-labelledby="qb-ai-jobs" className="flex flex-col gap-3">
      <h2 id="qb-ai-jobs" className="text-lg font-bold">
        {t("title")}
      </h2>
      <QbRows label={t("title")}>
        {jobs.map((job) => {
          const pages = job.pageTo - job.pageFrom + 1;
          const title = job.source === "images" ? t("images", { n: n(pages) }) : t("file", { name: job.fileName, from: n(job.pageFrom), to: n(job.pageTo) });
          if (job.status === "reading") {
            return (
              <QbRow
                key={job.id}
                id={job.id}
                title={title}
                aside={t("reading", { total: n(pages), done: n(job.pagesDone) })}
              >
                <ProgressBar value={(job.pagesDone / pages) * 100} label={t("progress")} className="max-w-md" />
                <p className="text-[15px]">{t("madeSoFar", { count: job.questionsMade, countText: n(job.questionsMade) })}</p>
                <p className="text-sm text-muted-foreground">{t("keepsRunning")}</p>
                <div className="flex flex-wrap gap-2">
                  <Link href={`${routes.qbAiImport}?job=${job.id}&view=studio`} className={outlineButton}>
                    {t("seeMade")}
                  </Link>
                </div>
              </QbRow>
            );
          }
          return (
            <QbRow
              key={job.id}
              id={job.id}
              title={title}
              aside={t("review", { count: job.questionsMade, countText: n(job.questionsMade) })}
            >
              <ul className="flex flex-wrap gap-x-6 gap-y-1 text-[15px]">
                <li>{t("ok", { count: job.okCount, countText: n(job.okCount) })}</li>
                <li className="font-semibold text-primary">{t("check", { count: job.checkCount, countText: n(job.checkCount) })}</li>
              </ul>
              <div className="flex flex-wrap gap-2">
                <Link href={`${routes.qbAiImport}?job=${job.id}`} className={filledButton}>
                  {t("openStudio")}
                </Link>
              </div>
            </QbRow>
          );
        })}
      </QbRows>
    </section>
  );
}
