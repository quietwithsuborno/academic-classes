import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { cardHover } from "@/components/common/card";
import { focusRing } from "@/components/common/buttons";
import { cn } from "@/lib/utils";

// প্রশ্নব্যাংকের সংখ্যার card (wireframe Q-01, spec 3.1): আইকন + "২টি প্রশ্ন" + "ফেরত এসেছে"।
// জায়গা থাকলে এক লাইনে, না থাকলে সংখ্যা আর নাম দুই লাইনে (flex-wrap)। পুরো card একটা link (ভেতরে আলাদা
// "দেখুন" নেই), তাই `cardHover` (D-227)।
export function QbStatCard({
  href,
  icon: Icon,
  value,
  label,
}: {
  href: string;
  icon: LucideIcon;
  /** "২টি প্রশ্ন" (চালু ভাষায়, server-এ) */
  value: string;
  label: string;
}) {
  return (
    <Link
      href={href}
      className={cn("flex min-h-[84px] items-center gap-3.5 rounded-[10px] border bg-card px-4 py-3.5 text-card-foreground", cardHover, focusRing)}
    >
      <span className="flex size-11 shrink-0 items-center justify-center rounded-[10px] bg-secondary text-primary">
        <Icon aria-hidden="true" className="size-[22px]" />
      </span>
      <span className="flex min-w-0 flex-wrap gap-x-1.5 leading-snug">
        <b className="text-lg whitespace-nowrap">{value}</b>
        <span className="text-base">{label}</span>
      </span>
    </Link>
  );
}

/** ৪টা card-এর সারি: সংখ্যা জানা, তাই নির্দিষ্ট কলাম (auto-fit না) */
export function QbStatGrid({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <section aria-label={label} className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 xl:grid-cols-4">
      {children}
    </section>
  );
}
