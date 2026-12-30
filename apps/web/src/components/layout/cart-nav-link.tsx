"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ShoppingCartIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { isActivePath } from "./nav-link";

// Login করা অবস্থার header cart icon (D-122): cart-এ কয়টা course তার সংখ্যা (badge), আর `/cart`-এ থাকলে
// pink ভরাট + সাদা icon + `aria-current` (nav link-এর চালু অবস্থার মতো, D-60)। সংখ্যা server-এ হিসাব ও
// চালু ভাষায় লেখা হয়ে আসে (cookie থেকে, D-123), তাই প্রথম render-এই ঠিক; client শুধু URL দেখে।
export function CartNavLink({
  href,
  label,
  countText,
}: {
  href: string;
  /** পড়ার নাম, সংখ্যা-সহ ("কার্ট, ২টি কোর্স") */
  label: string;
  /** Badge-এর লেখা (যেমন "২"); cart ফাঁকা হলে null */
  countText: string | null;
}) {
  const active = isActivePath(usePathname(), href);

  return (
    <Button
      asChild
      variant="outline"
      className={cn(
        "relative size-11 shrink-0",
        active && "border-primary bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground dark:border-primary dark:bg-primary dark:hover:bg-primary/90"
      )}
    >
      <Link href={href} aria-label={label} aria-current={active ? "page" : undefined}>
        <ShoppingCartIcon aria-hidden="true" className="size-[22px]" />
        {countText && (
          <span
            key={countText}
            aria-hidden="true"
            className={cn(
              "motion-safe:animate-pop absolute -top-1.5 -right-1.5 flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-[11px] leading-none font-bold ring-2",
              active ? "bg-card text-primary ring-primary" : "bg-primary text-primary-foreground ring-card"
            )}
          >
            {countText}
          </span>
        )}
      </Link>
    </Button>
  );
}
