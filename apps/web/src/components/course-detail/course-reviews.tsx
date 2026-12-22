import Image from "next/image";
import { ShieldCheckIcon, StarIcon } from "lucide-react";
import { courseDetailSettings } from "@/config/site";
import { cn } from "@/lib/utils";
import { CourseDescription } from "./course-description";
import { ShowMore } from "./show-more";
import { showMoreItemClass } from "./show-more-item";

/** রিভিউ tab-এর সব লেখা server-এ চালু ভাষায় তৈরি (D-32) */
export type CourseReviewsData = {
  /** "৪.৮" */
  average: string;
  averageStars: number;
  /** "৩২০টি রিভিউ" */
  countText: string;
  /** ৫ থেকে ১: লেবেল ("৫"), শতাংশ (০–১০০), screen reader-এর লেখা */
  breakdown: { stars: string; percent: number; label: string }[];
  reviews: {
    id: string;
    studentName: string;
    avatarUrl: string | null;
    initial: string;
    /** "এসএসসি · ৩ দিন আগে" */
    meta: string;
    rating: number;
    ratingLabel: string;
    text: string;
  }[];
  labels: {
    summary: string;
    averageStars: string;
    onlyEnrolled: string;
    readMore: string;
    readLess: string;
    moreMobile: string;
    moreDesktop: string;
    less: string;
  };
};

const MAX_STARS = 5;

function Stars({ count, label, className }: { count: number; label: string; className?: string }) {
  return (
    <span role="img" aria-label={label} className={cn("flex shrink-0 gap-px", className)}>
      {Array.from({ length: MAX_STARS }, (_, index) => (
        <StarIcon
          key={index}
          aria-hidden="true"
          className={cn(
            "size-3.5",
            index < count ? "fill-amber-400 text-amber-400" : "fill-transparent text-muted-foreground/40"
          )}
        />
      ))}
    </span>
  );
}

// রিভিউ tab-এর ভেতর (C-B18; wireframe 04, 10): সারাংশ (গড়, তারা, মোট, ৫→১ bar), কে রিভিউ দিতে পারে,
// রিভিউর card (mobile এক কলাম, desktop দুই কলাম; লেখা ৩ লাইনের পর "আরো পড়ুন"), "সব রিভিউ দেখুন (+N)"।
// রিভিউ না থাকলে page এখানে আসে না, "এখনো কোনো রিভিউ নেই" দেখায়।
export function CourseReviews({ data, mine }: { data: CourseReviewsData; mine?: React.ReactNode }) {
  const preview = courseDetailSettings.reviewPreview;
  return (
    <>
      {/* সারাংশ */}
      <div
        role="group"
        aria-label={data.labels.summary}
        className="flex items-center gap-4 rounded-[10px] border bg-card p-3.5 lg:gap-6 lg:p-5"
      >
        <div className="flex shrink-0 flex-col items-center gap-0.5">
          <span className="text-4xl leading-tight font-bold">{data.average}</span>
          <Stars count={data.averageStars} label={data.labels.averageStars} />
          <span className="text-xs text-muted-foreground">{data.countText}</span>
        </div>
        <ul className="flex min-w-0 flex-1 flex-col gap-1 text-xs">
          {data.breakdown.map((row) => (
            <li key={row.stars} className="flex items-center gap-1.5">
              <span className="sr-only">{row.label}</span>
              <span aria-hidden="true" className="flex w-6 shrink-0 items-center gap-0.5">
                {row.stars}
                <StarIcon className="size-3 fill-amber-400 text-amber-400" />
              </span>
              <span aria-hidden="true" className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                <span className="block h-full rounded-full bg-primary" style={{ width: `${row.percent}%` }} />
              </span>
            </li>
          ))}
        </ul>
      </div>

      <p className="mt-2 mb-3 flex items-center gap-1.5 text-[13px] text-muted-foreground">
        <ShieldCheckIcon aria-hidden="true" className="size-4 shrink-0" />
        {data.labels.onlyEnrolled}
      </p>

      {/* D-17: নিজের রিভিউ সবার আগে (RV-B07) */}
      {mine && <div className="mb-3">{mine}</div>}

      <ShowMore
        labels={{ moreMobile: data.labels.moreMobile, moreDesktop: data.labels.moreDesktop, less: data.labels.less }}
        hiddenCount={{
          mobile: Math.max(0, data.reviews.length - preview.mobile),
          desktop: Math.max(0, data.reviews.length - preview.desktop),
        }}
      >
        <ul className="grid gap-2.5 lg:grid-cols-2 lg:gap-3">
          {data.reviews.map((review, index) => (
            <li key={review.id} className={showMoreItemClass(index, preview)}>
              <article className="flex h-full flex-col gap-2 rounded-[10px] border bg-card p-3.5">
                <div className="flex items-center gap-2.5">
                  {review.avatarUrl ? (
                    <Image
                      src={review.avatarUrl}
                      alt=""
                      width={40}
                      height={40}
                      className="size-10 shrink-0 rounded-full object-cover"
                    />
                  ) : (
                    <span
                      aria-hidden="true"
                      className="flex size-10 shrink-0 items-center justify-center rounded-full bg-secondary font-semibold text-secondary-foreground"
                    >
                      {review.initial}
                    </span>
                  )}
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-[15px] font-semibold">{review.studentName}</span>
                    <span className="text-xs text-muted-foreground">{review.meta}</span>
                  </span>
                  <Stars count={review.rating} label={review.ratingLabel} />
                </div>
                <CourseDescription
                  text={review.text}
                  labels={{ more: data.labels.readMore, less: data.labels.readLess }}
                  className="[&>p]:text-[15px] [&>p]:leading-relaxed [&>p]:text-foreground"
                />
              </article>
            </li>
          ))}
        </ul>
      </ShowMore>
    </>
  );
}
