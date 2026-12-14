import Link from "next/link";
import { cn } from "@/lib/utils";
import { PortalIcon } from "@/components/portal/portal-icon";
import type { PortalNavKey } from "@/lib/types";
import { cardHover } from "@/components/common/card";

export type SummaryCard = {
  key: string;
  icon: PortalNavKey;
  href: string;
  /** দেখানো সংখ্যা ("৩", "৭২%", "#১২", তথ্য না থাকলে "–") */
  value: string;
  /** desktop-এর নাম; mobile-এ `shortLabel` থাকলে সেটা (D-B21: "আমার কোর্স") */
  label: string;
  shortLabel?: string;
  /** screen reader-এর পুরো কথা (যেমন "৩৪০ জনের মধ্যে ১২তম"); না দিলে value + label */
  srText?: string;
  /** "আমার চলমান কোর্স": বাকিগুলো থেকে আলাদা (D-B20) */
  highlight?: boolean;
  /** বাকি আছে (সংখ্যা > ০): ঘুরন্ত border (D-B22) */
  pending?: boolean;
};

// ৫টা সারাংশ card (D-B11, D-B20, D-B22), প্রতিটা নিজের page-এর link।
// Mobile: ৩ + ২ সারিতে, মাঝখানে সাজানো ছোট card (D-B21); tablet/desktop: এক সারিতে ৫টা।
// "আমার চলমান কোর্স": মোটা pink border + হালকা pink পটভূমি + ছায়া (wireframe-এর ধূসরের brand রূপ, D-138);
// শুধু রং না, border/ছায়া দিয়েও আলাদা (রং-কানা student)।
export function SummaryCards({ cards, label, className }: { cards: SummaryCard[]; label: string; className?: string }) {
  return (
    <section aria-label={label} className={className}>
      <ul className="grid grid-cols-6 gap-1.5 md:grid-cols-5 md:gap-2.5 lg:flex-1 lg:gap-3">
        {cards.map((card, index) => (
          // Mobile: প্রথম ৩টা ২ কলাম করে, শেষ ২টা ৩ কলাম করে
          <li key={card.key} className={cn("min-w-0 md:col-span-1", index < 3 ? "col-span-2" : "col-span-3")}>
            <SummaryCardLink card={card} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function SummaryCardLink({ card }: { card: SummaryCard }) {
  const content = (
    <>
      <span
        aria-hidden="true"
        className={cn(
          "flex size-7 items-center justify-center rounded-md lg:size-10 lg:rounded-lg",
          card.highlight ? "bg-background/70 text-primary" : "bg-muted"
        )}
      >
        <PortalIcon name={card.icon} className="size-4 lg:size-5" />
      </span>
      <span aria-hidden="true" className="text-lg leading-tight font-bold whitespace-nowrap md:text-[22px] lg:text-[30px]">
        {card.value}
      </span>
      <span aria-hidden="true" className="text-[11.5px] leading-snug text-muted-foreground md:text-[13px] lg:text-sm">
        {card.shortLabel ? (
          <>
            <span className="md:hidden">{card.shortLabel}</span>
            <span className="hidden md:inline">{card.label}</span>
          </>
        ) : (
          card.label
        )}
      </span>
      <span className="sr-only">{card.srText ?? `${card.label}: ${card.value}`}</span>
    </>
  );

  const inner =
    "flex h-full min-w-0 flex-col items-center gap-0.5 rounded-[10px] px-1.5 py-2 text-center md:items-start md:gap-1 md:px-3.5 md:py-3 md:text-left lg:justify-center lg:gap-1.5 lg:px-4 lg:py-4";
  const focus = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";

  if (card.pending) {
    return (
      // ঘুরন্ত border (D-137): পেছনের pink পটভূমি ২px কিনারায় দেখা যায়, তার উপর ঘোরা gradient
      <Link
        href={card.href}
        className={cn(
          "group relative isolate block h-full overflow-hidden rounded-[10px] bg-primary p-[2px] transition-transform hover:-translate-y-0.5 motion-reduce:transition-none",
          focus
        )}
      >
        <span
          aria-hidden="true"
          className="absolute top-1/2 left-1/2 -z-10 aspect-square w-[160%] -translate-1/2 animate-border-spin bg-[conic-gradient(var(--primary)_0deg_70deg,var(--border)_70deg_360deg)] motion-reduce:hidden"
        />
        <span className={cn(inner, "rounded-[8px] bg-card")}>{content}</span>
      </Link>
    );
  }

  return (
    <Link
      href={card.href}
      className={cn(
        inner,
        "border",
        cardHover,
        card.highlight
          ? "border-2 border-primary bg-secondary shadow-[0_3px_10px_rgb(0_0_0/0.10)]"
          : "bg-card",
        focus
      )}
    >
      {content}
    </Link>
  );
}
