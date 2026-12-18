"use client";

import Link from "next/link";
import { isActivePath } from "@/components/layout/nav-link";
import { useNavPathname } from "@/components/portal/use-nav-pathname";
import { focusRing } from "@/components/common/buttons";
import { routes } from "@/config/site";
import { cn } from "@/lib/utils";
import { QbIcon } from "./qb-icon";
import type { QbNavLink } from "./qb-nav";

/** চালু page: ড্যাশবোর্ড শুধু নিজের path-এ (নইলে প্রশ্নব্যাংকের সব page-এ চালু দেখাত) */
function isQbLinkActive(pathname: string, href: string) {
  return href === routes.questionBank ? pathname === href : isActivePath(pathname, href);
}

// প্রশ্নব্যাংকের menu-র তালিকা: desktop-এর sidebar আর mobile/tablet-এর ☰ sheet দুটোতেই একই (portal sidebar-এর মতো,
// D-138: চালু = pink ভরাট + সাদা লেখা, aria-current)। বাকির সংখ্যা ডানে ছোট pill-এ।
// `wrapItem`: sheet-এ link চাপলে sheet বন্ধ করতে SheetClose দিয়ে মোড়ানো।
export function QbNavList({
  items,
  wrapItem = (node) => node,
}: {
  items: QbNavLink[];
  wrapItem?: (node: React.ReactElement) => React.ReactNode;
}) {
  const pathname = useNavPathname();

  return (
    <ul className="flex flex-col gap-1">
      {items.map((item) => {
        const active = isQbLinkActive(pathname, item.href);
        return (
          <li key={item.key}>
            {wrapItem(
              <Link
                href={item.href}
                aria-label={item.ariaLabel}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-h-[46px] items-center gap-3 rounded-lg px-3.5 text-base transition-colors",
                  focusRing,
                  active ? "bg-primary font-bold text-primary-foreground" : "font-medium hover:bg-accent hover:text-accent-foreground"
                )}
              >
                <QbIcon name={item.key} className="size-5 shrink-0" />
                <span className="flex-1">{item.label}</span>
                {item.countText && (
                  <span
                    aria-hidden="true"
                    className={cn(
                      "flex h-6 min-w-6 items-center justify-center rounded-full px-1.5 text-xs font-bold",
                      active ? "bg-background text-primary" : "bg-primary text-primary-foreground"
                    )}
                  >
                    {item.countText}
                  </span>
                )}
              </Link>
            )}
          </li>
        );
      })}
    </ul>
  );
}
