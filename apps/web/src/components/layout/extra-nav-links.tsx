"use client";

import { usePathname } from "next/navigation";
import { routes } from "@/config/site";
import { NavLink, navUnderlineClass } from "./nav-link";

type Props = {
  /** দুটোই: Admin বন্ধ রাখলে null; link না দেওয়া থাকলেও */
  books: { href: string; label: string; externalLabel: string } | null;
  ebook: { href: string; label: string } | null;
};

// Desktop menu-র বাড়তি দুটো link: "বই ও স্টেশনারি ↗" আর "ই-বুক" (L-B13, D-72)।
// Home-এ দেখায় না, কারণ সেখানে hero-তেই এই দুটো বড় button আছে; বাকি সব page-এ দেখায়।
// Client component শুধু usePathname-এর জন্য (Home কিনা দেখা)।
export function ExtraNavLinks({ books, ebook }: Props) {
  const pathname = usePathname();
  if (pathname === routes.home) return null;

  return (
    <>
      {/* Client-এর অন্য website: নতুন tab-এ (hero আর spec 2.6-এর মতো) */}
      {books && (
        <a
          href={books.href}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={books.externalLabel}
          className="group transition-colors hover:text-primary"
        >
          <span className={navUnderlineClass(false)}>
            {books.label}
            <span aria-hidden="true"> ↗</span>
          </span>
        </a>
      )}
      {ebook && <NavLink href={ebook.href} label={ebook.label} />}
    </>
  );
}
