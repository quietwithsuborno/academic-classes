"use client";

import Link from "next/link";
import { isActivePath } from "@/components/layout/nav-link";
import { routes } from "@/config/site";
import type { PortalNavKey } from "@/lib/types";
import { sideNavFrame, sideNavLink, sideNavPanel } from "@/components/common/side-nav";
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
    <nav aria-label={label} className={sideNavFrame}>
      <ul className={cn(sideNavPanel, "flex flex-col gap-1")}>
        {items.map((item) => {
          const active = isPortalLinkActive(pathname, item.href);
          return (
            <li key={item.key}>
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={sideNavLink(active, true)}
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
