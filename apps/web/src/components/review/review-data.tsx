import { getTranslations } from "next-intl/server";
import { StarIcon } from "lucide-react";
import { openQuestionConfig, routes } from "@/config/site";
import type { Locale } from "@/i18n/config";
import { getNumberLocale } from "@/lib/format";
import type { ReviewEligibility } from "@/lib/mock-data/reviews";
import { formatTimeAgo } from "@/lib/time-ago";
import type { MyCourseReview } from "@/lib/types";
import { cn } from "@/lib/utils";
import { ReviewManager, type ReviewLabels } from "./review-manager";

// D-17: রিভিউয়ের সব লেখা server-এ (D-32); D-09-এর card আর P-03-এর নিজের রিভিউ — দুই জায়গা এখান থেকে।

export async function getReviewLabels(): Promise<ReviewLabels> {
  const t = await getTranslations("Review");
  const stars = [1, 2, 3, 4, 5];
  return {
    askTitle: t("askTitle"),
    askText: t("askText"),
    give: t("give"),
    starButtons: stars.map((count) => t("starButton", { stars: count })),
    starWords: stars.map((count) => t(`starWords.${count}`)),
    mineTitle: t("mineTitle"),
    edit: t("edit"),
    delete: t("delete"),
    formTitle: t("formTitle"),
    editTitle: t("editTitle"),
    starsQuestion: t("starsQuestion"),
    starsRequired: t("starsRequired"),
    textLabel: t("textLabel"),
    optional: t("optional"),
    textPlaceholder: t("textPlaceholder"),
    anonymous: t("anonymous"),
    anonymousHint: t("anonymousHint"),
    send: t("send"),
    save: t("save"),
    retry: t("retry"),
    failTitle: t("failTitle"),
    failText: t("failText"),
    deleteFail: t("deleteFail"),
    doneTitle: t("doneTitle"),
    doneText: t("doneText"),
    viewReview: t("viewReview"),
    backToClass: t("backToClass"),
    deleteTitle: t("deleteTitle"),
    deleteText: t("deleteText"),
    keep: t("keep"),
    close: t("close"),
  };
}

/** পাঁচ তারা, ভরাট `count`টা */
export function ReviewStars({ count, label, className }: { count: number; label: string; className?: string }) {
  return (
    <span role="img" aria-label={label} className={cn("flex shrink-0 gap-px", className)}>
      {Array.from({ length: 5 }, (_, index) => (
        <StarIcon
          key={index}
          aria-hidden="true"
          className={cn("size-4", index < count ? "fill-amber-400 text-amber-400" : "fill-transparent text-muted-foreground/40")}
        />
      ))}
    </span>
  );
}

/** D-09-এর ডানে/নামের নিচে: রিভিউ না থাকলে "কোর্সটা কেমন লাগছে?", থাকলে "তোমার রিভিউ" + বদলাও/মুছে ফেলো (RV-B01, B05) */
export async function CourseReviewCard({
  courseSlug,
  locale,
  mine,
  eligibility,
  className,
}: {
  courseSlug: string;
  locale: Locale;
  mine: MyCourseReview | null;
  eligibility: ReviewEligibility;
  className?: string;
}) {
  if (eligibility.status === "not-enrolled") return null;
  const t = await getTranslations("Review");
  const labels = await getReviewLabels();

  const mineCard = mine && (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-base font-bold">{t("mineTitle")}</span>
        <span className="text-xs text-muted-foreground">{formatTimeAgo(mine.updatedAt, locale)}</span>
      </div>
      <ReviewStars count={mine.rating} label={t("starsLabel", { stars: mine.rating })} />
      {mine.text && <p className="text-[15px] leading-relaxed whitespace-pre-line">{mine.text}</p>}
      {mine.anonymous && <p className="text-xs text-muted-foreground">{t("anonymousNote")}</p>}
    </div>
  );

  return (
    <div className={className}>
      <ReviewManager
        courseSlug={courseSlug}
        mine={mine && { rating: mine.rating, text: mine.text, anonymous: mine.anonymous }}
        mineCard={mineCard}
        tooEarlyText={
          eligibility.status === "too-early"
            ? t("tooEarly", { required: eligibility.required, remaining: eligibility.remaining })
            : null
        }
        variant="card"
        viewHref={`${routes.courseDetail(courseSlug)}#reviews`}
        maxLength={openQuestionConfig.reviewMaxLength}
        numberLocale={getNumberLocale(locale)}
        labels={labels}
      />
    </div>
  );
}
