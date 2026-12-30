import Link from "next/link";
import { cn } from "@/lib/utils";
import { ClayPicture, type ClayPictureName } from "@/components/common/clay-picture";
import type { PortalNavKey } from "@/lib/types";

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
  /** বাকি আছে (সংখ্যা > ০): ঘুরন্ত border (D-B22) */
  pending?: boolean;
};

// ৫টা সারাংশ card (D-B11, D-B20, D-B22), প্রতিটা নিজের page-এর link।
// Mobile: ৩ + ২ সারিতে, মাঝখানে সাজানো ছোট card (D-B21); tablet/desktop: এক সারিতে ৫টা।
// প্রতিটার নিজের নরম রং আর 3D ছবি (নতুন look, D-303)।
export function SummaryCards({ cards, label, className }: { cards: SummaryCard[]; label: string; className?: string }) {
  return (
    <section aria-label={label} className={className}>
      <ul className="grid grid-cols-6 gap-2.5 md:grid-cols-5 md:gap-2.5 lg:flex-1 lg:gap-3">
        {cards.map((card, index) => (
          // Mobile: প্রথম ৩টা ২ কলাম করে, শেষ ২টা ৩ কলাম করে
          // Tablet/desktop: `before` চওড়ার অনুপাতে সবচেয়ে কম উচ্চতা ধরে রাখে, তাই বড় screen-এও card লম্বাটে (canvas)
          <li
            key={card.key}
            className={cn(
              "min-w-0 md:col-span-1 md:grid md:*:[grid-area:1/1] md:before:pb-[132%] md:before:content-[''] md:before:[grid-area:1/1]",
              index < 3 ? "col-span-2" : "col-span-3"
            )}
          >
            <SummaryCardLink card={card} />
          </li>
        ))}
      </ul>
    </section>
  );
}

/** প্রতিটা card-এর রং আর 3D ছবি (D-303); icon যার, রং তার */
const looks: Partial<Record<PortalNavKey, { picture: ClayPictureName; tint: string }>> = {
  courses: { picture: "book", tint: "bg-tint-blue" },
  homework: { picture: "homework", tint: "bg-tint-yellow" },
  exams: { picture: "practice", tint: "bg-tint-mint" },
  results: { picture: "marks", tint: "bg-tint-violet" },
  leaderboard: { picture: "trophy", tint: "bg-tint-pink" },
};
const plainLook = { picture: "books" as const, tint: "bg-tint-pink" };

function SummaryCardLink({ card }: { card: SummaryCard }) {
  const look = looks[card.icon] ?? plainLook;
  const content = (
    <>
      <ClayPicture name={look.picture} className="size-[58px] md:-ml-1.5 lg:size-[74px]" />
      <span aria-hidden="true" className="font-heading text-[25px] leading-tight font-bold whitespace-nowrap lg:text-[32px]">
        {card.value}
      </span>
      <span aria-hidden="true" className="text-[13px] leading-snug lg:min-h-10 lg:text-[15px]">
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
    "flex h-full min-w-0 flex-col items-center rounded-3xl lg:rounded-[28px] px-1.5 pt-1.5 pb-2.5 text-center md:items-start md:px-3.5 md:text-left lg:justify-center";
  const focus = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";

  if (card.pending) {
    return (
      // ঘুরন্ত border (D-137): পেছনের হালকা pink পটভূমি ৪px কিনারায় দেখা যায়, তার উপর ঘোরা gradient
      <Link
        href={card.href}
        className={cn(
          "group relative isolate block h-full overflow-hidden rounded-3xl lg:rounded-[28px] bg-[color-mix(in_srgb,var(--primary)_30%,var(--card))] p-1 shadow-(--clay-shadow-tint) transition-transform hover:-translate-y-1 motion-reduce:transition-none",
          focus
        )}
      >
        <span
          aria-hidden="true"
          className="absolute top-1/2 left-1/2 -z-10 aspect-square w-[160%] -translate-1/2 animate-border-spin bg-[conic-gradient(var(--primary)_0deg_70deg,color-mix(in_srgb,var(--primary)_30%,var(--card))_70deg_360deg)] motion-reduce:hidden"
        />
        <span className={cn(inner, "rounded-[20px] lg:rounded-3xl", look.tint)}>{content}</span>
      </Link>
    );
  }

  return (
    <Link
      href={card.href}
      className={cn(
        inner,
        "clay-tint neon [--neon-inset:-2px] transition-transform hover:-translate-y-1 motion-reduce:transition-none motion-reduce:hover:translate-y-0",
        look.tint,
        focus
      )}
    >
      {content}
    </Link>
  );
}
