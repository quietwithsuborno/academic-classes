"use client";

import Link from "next/link";
import { isActivePath } from "@/components/layout/nav-link";
import { routes } from "@/config/site";
import type { PortalNavKey } from "@/lib/types";
import { cn } from "@/lib/utils";
import { PortalIcon } from "./portal-icon";
import { useNavPathname } from "./use-nav-pathname";

export type PortalNavLink = { key: PortalNavKey; href: string; label: string };

/** চালু page: ড্যাশবোর্ড শুধু নিজের path-এ (নইলে portal-এর সব page-এ চালু দেখাত), বাকিরা ভেতরের page-সহ */
export function isPortalLinkActive(pathname: string, href: string) {
  return href === routes.dashboard ? pathname === href : isActivePath(pathname, href);
}

// Desktop-এর বাম sidebar (D-B02, wireframe D-01/D-02): ৯টা page, চালু page pink ভরাট + সাদা লেখা
// (wireframe-এর গাঢ় ধূসরের brand রূপ, D-138), aria-current। Scroll করলে আটকে থাকে (উপরের বারের ঠিক নিচে)।
// Client component শুধু চালু path-এর জন্য (link চাপার সাথে সাথে বদলায়, D-196); লেখা server থেকে।
export function PortalSidebar({ items, label }: { items: PortalNavLink[]; label: string }) {
  const pathname = useNavPathname();

  return (
    <nav aria-label={label} className="hidden w-[230px] shrink-0 border-r px-3.5 py-5 lg:block print:hidden">
      <ul className="sticky top-[93px] flex flex-col gap-1">
        {items.map((item) => {
          const active = isPortalLinkActive(pathname, item.href);
          return (
            <li key={item.key}>
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-h-[46px] items-center gap-3 rounded-lg px-3.5 text-base transition-colors",
                  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
                  active
                    ? "bg-primary font-bold text-primary-foreground"
                    : "font-medium hover:bg-accent hover:text-accent-foreground"
                )}
              >
                <PortalIcon name={item.key} className="size-5 shrink-0" />
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
