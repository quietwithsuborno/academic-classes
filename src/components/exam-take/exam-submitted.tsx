import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { CheckIcon, InfoIcon } from "lucide-react";
import { FocusHeader } from "@/components/common/focus-header";
import { filledButtonLg, outlineButtonLg } from "@/components/common/buttons";
import { examSubmittedSettings, routes } from "@/config/site";
import type { Locale } from "@/i18n/config";
import { formatNumber } from "@/lib/format";
import { localize } from "@/lib/localized";
import { formatClock } from "@/lib/schedule-format";
import type { LiveExam } from "@/lib/types";
import { cn } from "@/lib/utils";

// D-08 জমার পরের page (XM-B12, B13)। শুধু MCQ: নম্বর সাথে সাথে, সঠিক/ভুল/দাওনি; সমাধান ও মেধাক্রম window শেষের পর।
// MCQ + CQ: MCQ-এর নম্বর এখনই, CQ "[৩] পাতা জমা · খাতা দেখা হবে" (Client 24 Nov, UI-79); খাতা না দিলে "CQ-তে শূন্য"।
// শুধু CQ: "খাতা দেখা হবে"। খাতা দিলে "জমা দেওয়া খাতা দেখো"।
// স্থির: "জমা হয়েছে", কখন, ফেরার পথ। বাকি সব `examSubmittedSettings`-এ (D-204)।

type Submission = NonNullable<LiveExam["submission"]>;

export async function ExamSubmitted({ exam, submission, locale }: { exam: LiveExam; submission: Submission; locale: Locale }) {
  const t = await getTranslations("ExamTake.done");
  const n = (value: number) => formatNumber(value, locale);
  const time = formatClock(submission.submittedAt, locale);
  const { mcqScore, mcqBreakdown, cqResultInDays } = submission;
  const settings = examSubmittedSettings;

  const score = mcqScore && settings.showScore && (
    <p className="text-[48px] leading-none font-bold md:text-[56px]">
      {n(mcqScore.score)}
      <small className="text-[22px] font-semibold text-muted-foreground md:text-[26px]">/{n(mcqScore.total)}</small>
    </p>
  );

  const tiles = mcqBreakdown && settings.showBreakdown && [
    { value: mcqBreakdown.correct, label: t("correct", { marks: n(mcqBreakdown.correct * mcqBreakdown.markPerCorrect) }) },
    {
      value: mcqBreakdown.wrong,
      label:
        mcqBreakdown.negativePerWrong > 0 && mcqBreakdown.wrong > 0
          ? t("wrongCut", { marks: n(mcqBreakdown.wrong * mcqBreakdown.negativePerWrong) })
          : t("wrong"),
    },
    { value: mcqBreakdown.skipped, label: t("skipped") },
  ];

  const cqOnly = !mcqScore && cqResultInDays;
  const { cqPages } = submission;
  // খাতা না দিলে CQ-তে শূন্য (XM-B06); পাতার সংখ্যা জানা না থাকলে শুধু "CQ"
  const cqBox = cqResultInDays && (
    <CqBox
      label={cqPages === null ? t("cq") : cqPages > 0 ? t("cqPages", { count: n(cqPages) }) : t("cqNoScript")}
      review={cqPages === 0 ? t("cqZero") : t("cqReview")}
      daysText={cqPages === 0 ? null : t("cqDays", { min: n(cqResultInDays.min), max: n(cqResultInDays.max) })}
    />
  );

  return (
    <div className="flex min-h-dvh flex-col">
      <FocusHeader title={localize(exam.title, locale)} subtitle={t("back")} backHref={routes.liveExams} backLabel={t("back")} />
      <main className="mx-auto w-full max-w-[760px] flex-1 px-4 py-6 md:p-6">
        <section
          aria-labelledby="submitted-title"
          className="flex flex-col items-center gap-[18px] text-center md:rounded-[10px] md:border md:bg-card md:p-9"
        >
          <span className="flex size-16 items-center justify-center rounded-full bg-primary text-primary-foreground">
            <CheckIcon aria-hidden="true" className="size-8" strokeWidth={2.5} />
          </span>
          <div>
            <h1 id="submitted-title" className="text-[22px] font-bold lg:text-[30px]">
              {t("title")}
            </h1>
            <p className="text-sm text-muted-foreground">
              {submission.autoSubmitted ? t("autoSubmittedAt", { time }) : t("submittedAt", { time })}
            </p>
          </div>

          {cqResultInDays && mcqScore ? (
            // MCQ + CQ: দুই অংশ পাশাপাশি
            <div className="grid w-full gap-2.5 md:grid-cols-2">
              <div className="flex flex-col items-center justify-center gap-1.5 rounded-lg bg-muted px-4 py-4">
                <span className="text-sm text-muted-foreground">{t("mcqScored")}</span>
                {score || <b className="text-lg">{t("mcqDone")}</b>}
              </div>
              {cqBox}
            </div>
          ) : cqOnly ? (
            cqBox
          ) : (
            <>
              {score}
              {tiles && (
                <dl className="grid w-full grid-cols-3 gap-2.5">
                  {tiles.map((tile) => (
                    <div key={tile.label} className="flex flex-col-reverse rounded-lg bg-muted px-1.5 py-2.5">
                      <dt className="text-[13px] text-muted-foreground">{tile.label}</dt>
                      <dd className="text-[22px] leading-tight font-bold">{n(tile.value)}</dd>
                    </div>
                  ))}
                </dl>
              )}
            </>
          )}

          {settings.showResultNote && (
            <p className="flex w-full items-start gap-2.5 rounded-lg bg-muted px-3.5 py-3 text-left text-[15px]">
              <InfoIcon aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
              {cqResultInDays ? t("notify") : t("solutionLater", { time: formatClock(exam.endsAt, locale) })}
            </p>
          )}

          <div className="flex w-full flex-col gap-3 sm:flex-row">
            <Link href={routes.liveExams} className={cn(filledButtonLg, "sm:flex-1")}>
              {t("back")}
            </Link>
            {cqPages ? (
              <Link href={routes.submittedScript(exam.examId)} className={cn(outlineButtonLg, "sm:flex-1")}>
                {t("viewScript")}
              </Link>
            ) : (
              <Link href={routes.results} className={cn(outlineButtonLg, "sm:flex-1")}>
                {t("viewResult")}
              </Link>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}

function CqBox({ label, review, daysText }: { label: string; review: string; daysText: string | null }) {
  return (
    <div className="flex w-full flex-col items-center justify-center gap-1 rounded-lg bg-muted px-4 py-4">
      <span className="text-sm text-muted-foreground">{label}</span>
      <b className="text-lg">{review}</b>
      {examSubmittedSettings.showCqDays && daysText && <span className="text-sm text-muted-foreground">{daysText}</span>}
    </div>
  );
}
