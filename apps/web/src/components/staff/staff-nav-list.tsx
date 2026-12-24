"use client";

import Link from "next/link";
import { isActivePath } from "@/components/layout/nav-link";
import { useNavPathname } from "@/components/portal/use-nav-pathname";
import { focusRing } from "@/components/common/buttons";
import { cn } from "@/lib/utils";
import type { StaffNavLink } from "./staff-nav";

// Staff-এর menu-র তালিকা (প্রশ্নব্যাংক আর admin): desktop-এর sidebar আর mobile/tablet-এর ☰ sheet দুটোতেই একই (portal sidebar-এর মতো,
// D-138: চালু = pink ভরাট + সাদা লেখা, aria-current)। বাকির সংখ্যা ডানে ছোট pill-এ।
// `wrapItem`: sheet-এ link চাপলে sheet বন্ধ করতে SheetClose দিয়ে মোড়ানো।
export function StaffNavList({
  items,
  wrapItem = (node) => node,
}: {
  items: StaffNavLink[];
  wrapItem?: (node: React.ReactElement) => React.ReactNode;
}) {
  const pathname = useNavPathname();

  return (
    <ul className="flex flex-col gap-1">
      {items.map((item) => {
        const active = item.exact ? pathname === item.href : isActivePath(pathname, item.href);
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
                <span className="shrink-0 [&_svg]:size-5">{item.icon}</span>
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
