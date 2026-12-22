"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

/**
 * চালু page কি এই link-এর? নিজের path বা তার ভেতরের page (যেমন /courses/ssc-physics
 * হলে "কোর্সসমূহ" চালু)। "/mentor-x"-এর মতো শুধু শুরু মিলে যাওয়া path ধরা হয় না।
 */
export function isActivePath(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

/**
 * লেখার নিচের pink দাগ (D-60): চালু হলে পুরো, নইলে hover/focus-এ মাঝ থেকে ছড়ায়।
 * Link-এ `group` class লাগে। Header-এর বাইরের link-এও (যেমন "বই ও স্টেশনারি ↗") একই চেহারা।
 */
export function navUnderlineClass(active: boolean) {
  return cn(
    "relative after:absolute after:inset-x-0 after:-bottom-1 after:h-0.5 after:origin-center after:rounded-full after:bg-primary after:transition-transform after:duration-200 after:ease-out motion-reduce:after:transition-none",
    active
      ? "after:scale-x-100"
      : "after:scale-x-0 group-hover:after:scale-x-100 group-focus-visible:after:scale-x-100"
  );
}

type Props = {
  href: string;
  label: string;
  className?: string;
};

// Header-এর nav link (tablet ও desktop), D-60।
// চালু page-এর link: pink, একটু মোটা, নিচে pink দাগ, aria-current="page"।
// অন্য link-এ hover/focus করলে একই দাগ বাম-ডানে ছড়িয়ে আসে (শুধু transform, D-39)।
// Client component শুধু usePathname-এর জন্য; লেখা server থেকে আসে।
export function NavLink({ href, label, className }: Props) {
  const pathname = usePathname();
  const active = isActivePath(pathname, href);

  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "group transition-colors hover:text-primary",
        active && "font-semibold text-primary",
        className
      )}
    >
      {/* দাগটা লেখার নিচে বসে, link-এর পুরো ৪৪px বাক্সের নিচে না, তাই ভেতরের span-এ */}
      <span className={navUnderlineClass(active)}>
        {label}
      </span>
    </Link>
  );
}
