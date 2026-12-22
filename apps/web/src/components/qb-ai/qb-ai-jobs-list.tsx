import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { filledButton, outlineButton } from "@/components/common/buttons";
import { ProgressBar } from "@/components/common/progress-bar";
import { QbRow, QbRows } from "@/components/question-bank/qb-rows";
import { qbAiSettings, routes } from "@/config/site";
import type { Locale } from "@/i18n/config";
import { formatNumber } from "@/lib/format";
import type { QbAiJob, QbBatchCheck, QbBatchItem } from "@/lib/types";
import { daysFromToday } from "@/lib/schedule-format";

/** কাজের নাম: "[বইয়ের নাম].pdf · পাতা ৪৫–৫০" / "৪টি স্ক্রিনশট" / "ফোনে স্ক্যান · ৩ পাতা" */
export async function qbAiJobTitle(job: QbAiJob, locale: Locale): Promise<string> {
  const t = await getTranslations("QbAi");
  const n = (value: number) => formatNumber(value, locale);
  const pages = job.pageTo - job.pageFrom + 1;
  if (job.source === "images") return t("images", { n: n(pages) });
  if (job.source === "scan") return t("scanned", { n: n(pages) });
  return t("file", { name: job.fileName, from: n(job.pageFrom), to: n(job.pageTo) });
}

// Q-06 "আগের কাজ" (wireframe Q06-Give): প্রতিটা কাজ এক সারি, জায়গায় খোলে (spec ২.৩)।
// পড়া চলছে → অগ্রগতি; দেখা বাকি → কয়টা ঠিক / কয়টা দেখতে হবে আর কোনগুলো কেন; শেষ → কয়টা সেভ/পাঠানো।
export async function QbAiJobsList({
  jobs,
  doubts,
  locale,
}: {
  jobs: QbAiJob[];
  /** কাজ ধরে "দেখতে হবে"-র প্রশ্ন (খোলা সারিতে কেন) */
  doubts: Record<string, Pick<QbBatchItem, "no" | "checks">[]>;
  locale: Locale;
}) {
  if (jobs.length === 0) return null;
  const t = await getTranslations("QbAi.give.jobs");
  const tc = await getTranslations("QbReview.batch.checks");
  const tm = await getTranslations("QbDashboard.mine");
  const n = (value: number) => formatNumber(value, locale);
  const letters = [tm("opt.0"), tm("opt.1"), tm("opt.2"), tm("opt.3")];
  const why = (check: QbBatchCheck) =>
    check.kind === "blurry" || check.kind === "answerMismatch" ? tc(check.kind, { option: letters[check.option] }) : tc(check.kind);
  const when = (iso: string) => {
    const days = -daysFromToday(iso);
    return days <= 0 ? t("today") : days === 1 ? t("yesterday") : t("daysAgo", { n: n(days) });
  };
  const titles = await Promise.all(jobs.map((job) => qbAiJobTitle(job, locale)));

  return (
    <section aria-labelledby="qb-ai-jobs" className="flex flex-col gap-3">
      <h2 id="qb-ai-jobs" className="text-lg font-bold">
        {t("title")}
      </h2>
      <QbRows label={t("label")}>
        {jobs.map((job, index) => {
          const pages = job.pageTo - job.pageFrom + 1;
          const href = `${routes.qbAiImport}?job=${job.id}`;
          const meta = qbAiSettings.showJobBy ? t("by", { name: job.by.name, when: when(job.at) }) : null;
          const aside =
            job.status === "reading"
              ? t("reading", { total: n(pages), done: n(job.pagesDone) })
              : job.status === "saved" || job.status === "sent"
                ? t(job.status, { n: n(job.result?.saved ?? 0) })
                : job.unread.length > 0
                  ? t("unread", { n: n(job.unread.length) })
                  : t("review", { n: n(job.okCount + job.checkCount) });
          return (
            <QbRow key={job.id} id={`ai-job-${job.id}`} title={titles[index]} meta={meta} aside={aside}>
              {job.status === "reading" ? (
                <>
                  <ProgressBar value={(job.pagesDone / pages) * 100} label={t("pagesRead", { n: n(job.pagesDone) })} className="max-w-md" />
                  <div className="flex flex-wrap gap-2">
                    <Link href={href} className={outlineButton}>
                      {t("seeProgress")}
                    </Link>
                    {job.questionsMade > 0 && (
                      <Link href={`${href}&view=studio`} className={outlineButton}>
                        {t("seeMade")}
                      </Link>
                    )}
                  </div>
                </>
              ) : job.status === "review" ? (
                <>
                  <ul className="flex flex-wrap gap-x-6 gap-y-1 text-[15px]">
                    <li>{t("ok", { n: n(job.okCount) })}</li>
                    <li className="font-semibold text-primary">{t("check", { n: n(job.checkCount) })}</li>
                    <li className="text-muted-foreground">{t("pagesRead", { n: n(job.pagesDone) })}</li>
                  </ul>
                  {(doubts[job.id]?.length ?? 0) > 0 && (
                    <ul className="flex flex-col gap-1 text-sm text-muted-foreground">
                      {doubts[job.id].map((item) => (
                        <li key={item.no}>
                          {t("doubtLine", {
                            n: n(item.no),
                            why: item.checks
                              .filter((check) => !check.ok)
                              .map(why)
                              .join(", "),
                          })}
                        </li>
                      ))}
                    </ul>
                  )}
                  <div className="flex flex-wrap gap-2">
                    {job.unread.length > 0 ? (
                      <Link href={href} className={filledButton}>
                        {t("seeUnread")}
                      </Link>
                    ) : (
                      <Link href={href} className={filledButton}>
                        {t("openStudio")}
                      </Link>
                    )}
                  </div>
                </>
              ) : (
                <ul className="flex flex-wrap gap-x-6 gap-y-1 text-[15px]">
                  <li>{t(job.status, { n: n(job.result?.saved ?? 0) })}</li>
                  {(job.result?.removed ?? 0) > 0 && <li className="text-muted-foreground">{t("removed", { n: n(job.result?.removed ?? 0) })}</li>}
                </ul>
              )}
            </QbRow>
          );
        })}
      </QbRows>
    </section>
  );
}
