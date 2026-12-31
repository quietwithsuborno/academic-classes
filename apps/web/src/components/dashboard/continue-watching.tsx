import Image from "next/image";
import Link from "next/link";
import { CirclePlayIcon } from "lucide-react";
import { ProgressBar } from "@/components/common/progress-bar";
import { cn } from "@/lib/utils";
import { SectionHeading } from "./section-heading";
import { filledButton } from "@/components/common/buttons";
import { cardHover } from "@/components/common/card";

export type ContinueCard = {
  courseSlug: string;
  href: string;
  courseName: string;
  imageUrl: string;
  /** "অধ্যায় ৩ · গতির সমীকরণ" */
  lecture: string;
  progressPercent: number;
  /** "৩৫%" */
  percentText: string;
  /** "কোর্সের ৩৫% · ১২:৩০ থেকে" */
  progressText: string;
  /** Button-এর লেখা: ০%-এ "দেখা শুরু করো", একটু দেখলেই "তোমার সর্বশেষ দেখা লেকচার" (D-235) */
  buttonLabel: string;
  /** "<button-এর লেখা>: …" — mobile-এর পুরো card link আর desktop button-এর পড়ার নাম */
  actionLabel: string;
};

// "চালিয়ে যাও" (D-B04): প্রতি চলমান কোর্সে একটা, সম্প্রতি দেখা আগে; চাপলে ঠিক সেই লেকচারের সেই মুহূর্ত থেকে।
// Tablet/desktop: চ্যাপ্টা সারি + button (লেখা অগ্রগতি দেখে, D-235)। Mobile: ২টা card পাশাপাশি (বিজোড় হলে শেষটা পুরো চওড়া), পুরো card চাপা যায় (D-B21)।
// প্রথম ৩টা; বেশি হলে "সব কোর্স দেখো" (আমার কোর্স)।
export function ContinueWatching({
  title,
  items,
  progressLabel,
  more,
  className,
}: {
  title: string;
  items: ContinueCard[];
  progressLabel: string;
  more: { href: string; label: string } | null;
  className?: string;
}) {
  if (items.length === 0) return null;

  return (
    <section aria-labelledby="continue-title" className={cn("flex flex-col gap-2 lg:gap-3", className)}>
      <SectionHeading id="continue-title" title={title} link={more ?? undefined} />

      {/* ---------- Mobile: ২টা card পাশাপাশি ---------- */}
      <ul className="grid grid-cols-2 gap-3 md:hidden">
        {items.map((item) => (
          <li key={item.courseSlug} className="min-w-0 last:odd:col-span-2">
            <Link
              href={item.href}
              aria-label={item.actionLabel}
              className={cn(
                "group/card flex h-full flex-col gap-1.5 clay border bg-card p-2.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
                cardHover
              )}
            >
              <Thumbnail src={item.imageUrl} sizes="(max-width: 767px) 92vw, 1px" className="h-[92px]" />
              <span className="truncate text-[13px] text-muted-foreground">{item.courseName}</span>
              <span className="line-clamp-2 text-[15px] leading-snug font-bold">{item.lecture}</span>
              <span className="flex items-center gap-1.5">
                <ProgressBar value={item.progressPercent} label={progressLabel} className="h-2.5 flex-1" />
                <span className="text-[13px] text-muted-foreground">{item.percentText}</span>
              </span>
              {/* দেখতে button, কিন্তু পুরো card-ই link */}
              <span className={cn(filledButton, "mt-auto px-2 py-1.5 text-center text-sm leading-tight whitespace-normal")}>{item.buttonLabel}</span>
            </Link>
          </li>
        ))}
      </ul>

      {/* ---------- Tablet / desktop: সারি ---------- */}
      <ul className="hidden flex-col gap-3 md:flex">
        {items.map((item) => (
          <li key={item.courseSlug}>
            <article className="flex items-center gap-[18px] clay border bg-card py-3 pr-[22px] pl-3">
              <Link href={item.href} tabIndex={-1} aria-hidden="true" className="w-[148px] shrink-0">
                <Thumbnail src={item.imageUrl} sizes="148px" className="h-[92px]" />
              </Link>
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="truncate text-[15px] text-muted-foreground">{item.courseName}</span>
                <h3 className="truncate text-[19px] font-bold">{item.lecture}</h3>
                <span className="flex max-w-[360px] items-center gap-2.5">
                  <ProgressBar value={item.progressPercent} label={progressLabel} className="h-3 flex-1" />
                  <span className="text-sm whitespace-nowrap text-muted-foreground">{item.progressText}</span>
                </span>
              </div>
              <Link
                href={item.href}
                aria-label={item.actionLabel}
                className={cn(filledButton, "shrink-0")}
              >
                {item.buttonLabel}
              </Link>
            </article>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** ছোট ছবি (উচ্চতা `className`-এ), মাঝে play icon */
function Thumbnail({ src, sizes, className }: { src: string; sizes: string; className: string }) {
  return (
    <span className={cn("relative block overflow-hidden rounded-[20px] bg-muted", className)}>
      <Image src={src} alt="" fill sizes={sizes} className="object-cover" />
      <span aria-hidden="true" className="absolute inset-0 flex items-center justify-center bg-black/25">
        <CirclePlayIcon className="size-7 text-white drop-shadow" />
      </span>
    </span>
  );
}
