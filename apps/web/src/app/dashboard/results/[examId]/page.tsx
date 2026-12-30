import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { getLocale, getTranslations } from "next-intl/server";
import { ChevronLeftIcon } from "lucide-react";
import { Logo } from "@/components/layout/logo";
import { filledButton, outlineButton } from "@/components/common/buttons";
import { PrintButton } from "@/components/results/print-button";
import { AnswerBar, AverageCompare, ScoreRing } from "@/components/results/score-visuals";
import { marksheetSettings, mistakesSettings, routes, siteConfig } from "@/config/site";
import { defaultLocale, isLocale, type Locale } from "@/i18n/config";
import { formatNumber, formatPercent } from "@/lib/format";
import { localize } from "@/lib/localized";
import { requireDemoStudent } from "@/lib/mock-data/auth";
import { getMockCourses } from "@/lib/mock-data/courses";
import { getMockMistakes } from "@/lib/mock-data/mistakes";
import { getMockMarksheet } from "@/lib/mock-data/results";
import { formatDayMonth } from "@/lib/schedule-format";
import { cn } from "@/lib/utils";

type Props = { params: Promise<{ examId: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { examId } = await params;
  // মার্কশিটের mock তারিখ এখনকার সময় থেকে (D-96)
  await connection();
  const t = await getTranslations("Marksheet");
  const rawLocale = await getLocale();
  const locale: Locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const sheet = await getMockMarksheet(examId);
  const title = sheet ? t("title", { exam: localize(sheet.title, locale) }) : t("pageTitle");
  return { title: `${title} | ${siteConfig.name}` };
}

// Portal-এর page-এর ভেতরের navigation-ও cookie-নির্ভর আর blocking (D-142)
export const instant = false;

// URL-এর examId পড়া অংশ Suspense-এর ভেতরে (cacheComponents, D-78)
export default function MarksheetPage({ params }: Props) {
  return (
    <Suspense fallback={<div aria-busy="true" className="h-[480px] animate-pulse rounded-[10px] border bg-card motion-reduce:animate-none" />}>
      <MarksheetContent params={params} />
    </Suspense>
  );
}

const sectionClass = "rounded-[10px] border bg-card p-4 print:break-inside-avoid";
const thHead = "px-3 py-2 text-[13px] font-semibold text-muted-foreground border-b";
const rowCell = "px-3 py-[9px] text-[15px] border-b border-border/60";
const totalCell = "px-3 py-2.5 text-base font-bold bg-muted";

// D-06 মার্কশিট (spec RS-B05, wireframe 02/04): "← রেজাল্ট", শিরোনাম ও তথ্য, "PDF ডাউনলোড" + "সমাধান দেখো";
// MCQ অংশ (সঠিক/ভুল/উত্তর দাওনি, ভুলে কাটা), CQ অংশ (প্রশ্ন ধরে, শিক্ষকের মন্তব্য, দাগানো খাতা), আর মোট নম্বরের box —
// desktop-এ ডানে, mobile-এ সবার উপরে। গোল চাকা, রঙিন দাগ, সবার গড় আর "ভুল ২টা আবার করো" (D-238) `marksheetSettings`-এ। শুধু MCQ বা শুধু CQ হলে অন্য অংশ নেই। শুধু প্রকাশিত পরীক্ষার; নইলে 404।
async function MarksheetContent({ params }: Props) {
  await requireDemoStudent();
  const { examId } = await params;
  // পরীক্ষার তারিখ আজ থেকে গোনা (D-96)
  await connection();
  const sheet = await getMockMarksheet(examId);
  if (!sheet) notFound();

  const rawLocale = await getLocale();
  const locale: Locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const t = await getTranslations("Marksheet");
  const tr = await getTranslations("Results");
  const n = (value: number) => formatNumber(value, locale);
  const outOf = (score: number, total: number) => tr("outOf", { score: n(score), total: n(total) });
  const examName = localize(sheet.title, locale);
  const courseName = getMockCourses().find((course) => course.slug === sheet.courseSlug);
  const percentOf = (score: number) => Math.round((score / sheet.totalMarks) * 100);
  const percent = formatPercent(percentOf(sheet.score), locale);
  const settings = marksheetSettings;
  // এই পরীক্ষার যে ভুলগুলো এখনো ভুলের খাতায় (D-19) আছে; সব ঠিক করা হলে button নেই
  const mistakeCount =
    settings.showRetryMistakes && mistakesSettings.enabled
      ? (await getMockMistakes()).filter((item) => item.sources.some((source) => source.id === sheet.examId)).length
      : 0;
  const gap = Math.round((sheet.score - sheet.averageScore) * 10) / 10;

  const { mcq, cq } = sheet;
  const totalBox = (
    <section
      aria-labelledby="marksheet-total"
      className="flex flex-col gap-1 rounded-[10px] border-[1.5px] border-primary bg-card p-[18px] shadow-[0_6px_18px_rgb(0_0_0/0.10)] dark:shadow-[0_6px_18px_rgb(0_0_0/0.45)] print:shadow-none lg:sticky lg:top-[100px]"
    >
      <h2 id="marksheet-total" className="text-sm font-normal text-muted-foreground">
        {t("totalTitle")}
      </h2>
      <div className="mb-2 flex items-center gap-4">
        {settings.showScoreRing && <ScoreRing percent={percentOf(sheet.score)} text={percent} />}
        <div className="min-w-0">
          <p className="text-[36px] leading-[1.1] font-bold">
            {n(sheet.score)}
            <span className="text-xl font-semibold text-muted-foreground">/{n(sheet.totalMarks)}</span>
          </p>
          <p className="text-[15px]">
            <span className={cn(settings.showScoreRing && "sr-only")}>{percent}</span>
            {mcq && cq && (
              <>
                {!settings.showScoreRing && " · "}
                {t("split", { mcq: n(mcq.score), cq: n(cq.score) })}
              </>
            )}
          </p>
        </div>
      </div>
      {settings.showClassAverage && (
        <AverageCompare
          mine={{ label: t("you"), value: n(sheet.score), percent: percentOf(sheet.score) }}
          average={{ label: t("average"), value: n(sheet.averageScore), percent: percentOf(sheet.averageScore) }}
          summary={
            gap > 0 ? t("aboveAverage", { gap: n(gap) }) : gap < 0 ? t("belowAverage", { gap: n(-gap) }) : t("sameAsAverage")
          }
        />
      )}
      <dl className="flex flex-col text-[15px]">
        <div className="flex justify-between gap-2 border-t py-2">
          <dt className="text-muted-foreground">{t("rank")}</dt>
          <dd className="font-bold">
            <Link href={routes.examLeaderboard(sheet.examId)} className="hover:text-primary hover:underline">
              {t("rankValue", { rank: n(sheet.rank), participants: n(sheet.participants) })}
            </Link>
          </dd>
        </div>
        <div className="flex justify-between gap-2 border-t py-2">
          <dt className="text-muted-foreground">{t("highest")}</dt>
          <dd className="font-bold">{n(sheet.highestScore)}</dd>
        </div>
        <div className="flex justify-between gap-2 border-t py-2">
          <dt className="text-muted-foreground">{t("published")}</dt>
          <dd className="font-bold">{formatDayMonth(sheet.publishedAt, locale)}</dd>
        </div>
      </dl>
    </section>
  );

  return (
    <div className="flex flex-col gap-3 lg:gap-4">
      {/* Print-এ (PDF) উপরে প্রতিষ্ঠানের logo ও নাম (RS-B06) */}
      <div className="hidden items-center gap-3 border-b pb-3 print:flex">
        <Logo className="[&_img]:h-10" />
        <span className="text-lg font-bold">{siteConfig.name}</span>
      </div>

      <Link
        href={routes.results}
        className="-ml-1 flex min-h-10 items-center gap-1 self-start rounded-md pr-2 text-[15px] font-semibold hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary print:hidden"
      >
        <ChevronLeftIcon aria-hidden="true" className="size-5" />
        {t("back")}
      </Link>

      <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between md:gap-4">
        <div className="flex flex-col gap-1.5">
          <h1 className="text-[22px] font-bold lg:text-[30px]">{t("title", { exam: examName })}</h1>
          <p className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5 text-sm text-muted-foreground">
            <span className="rounded bg-muted px-2 py-px text-xs text-foreground">{tr(`format.${sheet.format}`)}</span>
            {courseName && <span>{localize(courseName.title, locale)}</span>}
            <span>{t("examDate", { date: formatDayMonth(sheet.examDate, locale) })}</span>
            <span>{sheet.studentName}</span>
          </p>
        </div>
        <div className="grid shrink-0 grid-cols-2 gap-2 md:flex print:hidden">
          <PrintButton text={t("pdf")} label={t("pdfLabel")} />
          <Link
            href={routes.solution(sheet.examId)}
            className={outlineButton}
          >
            {tr("solution")}
          </Link>
        </div>
      </div>

      <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,1fr)_300px] lg:items-start lg:gap-5 xl:grid-cols-[minmax(0,1fr)_340px] print:grid print:grid-cols-[minmax(0,1fr)_260px]">
        {/* Mobile-এ মোট নম্বর সবার উপরে, desktop-এ ডানে (CSS order) */}
        <div className="lg:order-2 print:order-2">{totalBox}</div>

        <div className="flex flex-col gap-4 lg:order-1 print:order-1">
          {mcq && (
            <section className={sectionClass}>
              <h2 className="pb-2 text-[17px] font-bold">{t("mcqTitle")}</h2>
              {settings.showAnswerBar && (
                <AnswerBar
                  parts={(["correct", "wrong", "skipped"] as const).map((key) => ({
                    key,
                    count: mcq[key],
                    label: `${t(key)} ${n(mcq[key])}`,
                  }))}
                />
              )}
              <table className="w-full border-collapse">
                <caption className="sr-only">{t("mcqTitle")}</caption>
                <thead>
                  <tr>
                    <td className={thHead} />
                    <th scope="col" className={cn(thHead, "text-right")}>
                      {t("count")}
                    </th>
                    <th scope="col" className={cn(thHead, "text-right")}>
                      {t("marks")}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {[
                    { label: t("correct"), count: mcq.correct, marks: `+${n(mcq.correct * mcq.markPerCorrect)}` },
                    {
                      label: t("wrong"),
                      count: mcq.wrong,
                      marks: mcq.negativePerWrong > 0 && mcq.wrong > 0 ? `−${n(mcq.wrong * mcq.negativePerWrong)}` : n(0),
                    },
                    { label: t("skipped"), count: mcq.skipped, marks: n(0) },
                  ].map((row) => (
                    <tr key={row.label}>
                      <th scope="row" className={cn(rowCell, "text-left font-medium")}>
                        {row.label}
                      </th>
                      <td className={cn(rowCell, "text-right font-semibold")}>{t("countText", { countText: n(row.count) })}</td>
                      <td className={cn(rowCell, "text-right font-semibold")}>{row.marks}</td>
                    </tr>
                  ))}
                  <tr>
                    <th scope="row" className={cn(totalCell, "text-left")}>
                      {t("mcqTotal")}
                    </th>
                    <td className={cn(totalCell, "text-right")}>{t("questionsText", { countText: n(mcq.questionCount) })}</td>
                    <td className={cn(totalCell, "text-right")}>{outOf(mcq.score, mcq.totalMarks)}</td>
                  </tr>
                </tbody>
              </table>
              <p className="mt-2 text-[13px] text-muted-foreground">
                {mcq.negativePerWrong > 0 ? t("negative", { value: n(mcq.negativePerWrong) }) : t("noNegative")}
              </p>
              {mistakeCount > 0 && (
                <Link href={routes.examMistakes(sheet.examId)} className={cn(filledButton, "mt-3 print:hidden")}>
                  {t("retryMistakes", { countText: n(mistakeCount) })}
                </Link>
              )}
            </section>
          )}

          {cq && (
            <section className={cn(sectionClass, "flex flex-col gap-3")}>
              <table className="w-full border-collapse">
                <caption className="pb-2 text-left text-[17px] font-bold">{t("cqTitle")}</caption>
                <thead>
                  <tr>
                    <td className={thHead} />
                    <th scope="col" className={cn(thHead, "text-right")}>
                      {t("marks")}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {cq.questions.map((question) => (
                    <tr key={question.number}>
                      <th scope="row" className={cn(rowCell, "text-left font-medium")}>
                        {t("question", { numberText: n(question.number) })}
                      </th>
                      <td className={cn(rowCell, "text-right font-semibold")}>{outOf(question.score, question.totalMarks)}</td>
                    </tr>
                  ))}
                  <tr>
                    <th scope="row" className={cn(totalCell, "text-left")}>
                      {t("cqTotal")}
                    </th>
                    <td className={cn(totalCell, "text-right")}>{outOf(cq.score, cq.totalMarks)}</td>
                  </tr>
                </tbody>
              </table>
              {cq.teacherComment && (
                <p className="text-[15px]">
                  <b>{t("teacherComment")}</b> &ldquo;{cq.teacherComment}&rdquo;
                </p>
              )}
              {cq.hasAnnotatedScript && (
                <Link
                  href={routes.answerScript(sheet.examId)}
                  className={cn(outlineButton, "self-start print:hidden")}
                >
                  {t("annotated")}
                </Link>
              )}
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
