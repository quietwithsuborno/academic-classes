import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ArrowRightIcon } from "lucide-react";
import { FocusHeader } from "@/components/common/focus-header";
import { filledButtonLg, outlineButtonLg } from "@/components/common/buttons";
import { focusRing } from "@/components/purchase/purchase-parts";
import { practiceResultSettings, routes } from "@/config/site";
import type { Locale } from "@/i18n/config";
import { formatNumber } from "@/lib/format";
import { mockRetryPractice } from "@/lib/mock-data/practice-actions";
import { cn } from "@/lib/utils";

// D-08 প্র্যাকটিসের ফল (XM-B14): নম্বর, আগের সর্বোচ্চের সাথে তুলনা, সঠিক/ভুল/দাওনি; "সমাধান দেখো" সাথে সাথে,
// "আবার দাও", ফেরার পথ। ভুলে কাটা নেই। স্থির: নম্বর, "আবার দাও", ফেরা; বাকি `practiceResultSettings`-এ (D-204)।

type Props = {
  practiceKey: string;
  /** "অধ্যায় ৩ · লেকচার ২: নাম" বা নিজে বাছার বিবরণ */
  line: string;
  result: { score: number; total: number; correct: number; wrong: number; skipped: number };
  /** এই জমার আগের সর্বোচ্চ; প্রথমবার হলে null */
  prevBest: number | null;
  /** ফেরার জায়গা (লেকচার বা প্র্যাকটিসের তালিকা) আর তার লেখা */
  back: { href: string; label: string };
  locale: Locale;
};

export async function PracticeResult({ practiceKey, line, result, prevBest, back, locale }: Props) {
  const t = await getTranslations("ExamTake.practice");
  const n = (value: number) => formatNumber(value, locale);
  const settings = practiceResultSettings;
  const best = prevBest === null ? result.score : Math.max(prevBest, result.score);
  const compare =
    prevBest === null
      ? t("firstTry")
      : result.score > prevBest
        ? t("newBest", { best: n(prevBest) })
        : t("best", { best: n(best) });
  const tiles = [
    { value: result.correct, label: t("correct") },
    { value: result.wrong, label: t("wrong") },
    { value: result.skipped, label: t("skipped") },
  ];

  return (
    <div className="flex min-h-dvh flex-col">
      <FocusHeader title={t("title")} subtitle={back.label} backHref={back.href} backLabel={back.label} />
      <main className="mx-auto w-full max-w-[760px] flex-1 px-4 py-6 md:p-6">
        <section
          aria-labelledby="practice-score"
          className="flex flex-col items-center gap-[18px] text-center md:rounded-[10px] md:border md:bg-card md:p-9"
        >
          <p className="text-sm text-muted-foreground">{line}</p>
          <h1 id="practice-score" className="text-[52px] leading-none font-bold md:text-[60px]">
            {n(result.score)}
            <small className="text-[24px] font-semibold text-muted-foreground md:text-[28px]">/{n(result.total)}</small>
          </h1>
          {settings.showBestCompare && <b className="text-base text-primary">{compare}</b>}

          {settings.showBreakdown && (
            <dl className="grid w-full grid-cols-3 gap-2.5">
              {tiles.map((tile) => (
                <div key={tile.label} className="flex flex-col-reverse rounded-lg bg-muted px-1.5 py-2.5">
                  <dt className="text-[13px] text-muted-foreground">{tile.label}</dt>
                  <dd className="text-[22px] leading-tight font-bold">{n(tile.value)}</dd>
                </div>
              ))}
            </dl>
          )}

          <div className="flex w-full flex-col gap-3 sm:flex-row">
            {settings.showSolution && (
              <Link href={routes.practiceSolution(practiceKey)} className={cn(filledButtonLg, "sm:flex-1")}>
                {t("solution")}
              </Link>
            )}
            <form action={mockRetryPractice.bind(null, practiceKey)} className="flex flex-col sm:flex-1">
              <button type="submit" className={cn(settings.showSolution ? outlineButtonLg : filledButtonLg, "w-full")}>
                {t("again")}
              </button>
            </form>
          </div>

          <Link
            href={back.href}
            className={cn("flex min-h-11 items-center gap-1.5 rounded-md px-2 text-[15px] font-semibold text-primary", focusRing)}
          >
            {back.label}
            <ArrowRightIcon aria-hidden="true" className="size-[18px]" />
          </Link>
        </section>
      </main>
    </div>
  );
}
