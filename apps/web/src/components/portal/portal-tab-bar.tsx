"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { Dialog } from "radix-ui";
import { useTheme } from "next-themes";
import {
  BookMarkedIcon,
  EllipsisIcon,
  LogOutIcon,
  MoonIcon,
  ShoppingBagIcon,
  UserRoundIcon,
} from "lucide-react";
import { useLogout } from "@/components/auth/use-logout";
import { cn } from "@/lib/utils";
import { PortalIcon } from "./portal-icon";
import { isPortalLinkActive, type PortalNavLink } from "./portal-sidebar";
import { useNavPathname } from "./use-nav-pathname";

type Props = {
  label: string;
  home: { href: string; label: string };
  /** হোম আর "আরো"-র মাঝের তিনটা tab (কোর্স, রুটিন, পরীক্ষা; D-236) */
  tabs: PortalNavLink[];
  /** হোমওয়ার্ক বাকি থাকলে "আরো"-তে আর তার ভেতরে হোমওয়ার্কের সারিতে সংখ্যা (D-B15, D-236); ০ হলে null */
  homeworkBadge: { text: string; label: string } | null;
  more: {
    label: string;
    title: string;
    description: string;
    /** প্রথম ভাগ: হোমওয়ার্ক, রেজাল্ট, অগ্রগতি, ভুলের খাতা, লিডারবোর্ড */
    pages: PortalNavLink[];
    /** এই তিনটা Admin বন্ধ রাখলে null (G-25) */
    books: { href: string; label: string; externalLabel: string } | null;
    ebook: { href: string; label: string } | null;
    profile: { href: string; label: string };
    darkMode: string | null;
    logout: string;
  };
};

// Mobile/tablet-এর নিচের ভাসমান tab bar (D-B15, D-B16): দুই পাশে ও নিচে ১২px ফাঁক, ২২px গোল কোণা, নরম ছায়া,
// ৫৮px উঁচু; iPhone-এর নিচের দাগের জন্য safe area যোগ (D-133)। চালু tab-এর icon-এর পেছনে হালকা pink pill আর
// গাঢ় লেখা। প্রতিটা tab-এ লেখা থাকে (শুধু icon না)। Tablet-এ ৫৬০px চওড়া, মাঝখানে (D-136)।
// "আরো" চাপলে নিচ থেকে sheet (Radix Dialog: focus ভেতরে, Esc/বাইরে চাপা/নিচে টানলে বন্ধ); bar sheet-এর উপরেই ভাসে।
export function PortalTabBar({ label, home, tabs, homeworkBadge, more }: Props) {
  // link চাপার সাথে সাথে চালু tab বদলায় (D-196)
  const pathname = useNavPathname();
  const [moreOpen, setMoreOpen] = useState(false);
  const moreActive = moreOpen || more.pages.some((page) => isPortalLinkActive(pathname, page.href)) || isPortalLinkActive(pathname, more.profile.href);

  return (
    <Dialog.Root open={moreOpen} onOpenChange={setMoreOpen}>
      <nav
        aria-label={label}
        className={cn(
          "fixed inset-x-3 bottom-[calc(12px+env(safe-area-inset-bottom))] z-[60] flex h-[58px] rounded-[26px] bg-card px-1.5 shadow-[0_14px_28px_-10px_rgb(140_30_90/0.4),inset_0_-4px_0_rgb(140_30_90/0.05)] lg:hidden print:hidden",
          "md:inset-x-auto md:left-1/2 md:w-[560px] md:-translate-x-1/2",
          "dark:shadow-[0_8px_24px_rgb(0_0_0/0.6)]"
        )}
      >
        <TabLink href={home.href} label={home.label} icon="home" active={pathname === home.href} />
        {tabs.map((tab) => (
          <TabLink
            key={tab.key}
            href={tab.href}
            label={tab.label}
            icon={tab.key}
            active={isPortalLinkActive(pathname, tab.href)}
          />
        ))}
        <Dialog.Trigger className={tabClass(moreActive)} aria-current={moreActive && !moreOpen ? "page" : undefined}>
          <TabPill active={moreActive}>
            <EllipsisIcon aria-hidden="true" className="size-[22px]" />
            {homeworkBadge && <TabBadge text={homeworkBadge.text} label={homeworkBadge.label} />}
          </TabPill>
          {more.label}
        </Dialog.Trigger>
      </nav>

      <MoreSheet {...more} homeworkBadge={homeworkBadge} onClose={() => setMoreOpen(false)} />
    </Dialog.Root>
  );
}

function tabClass(active: boolean) {
  return cn(
    "flex min-w-0 flex-1 flex-col items-center justify-center gap-px rounded-[18px] text-[11.5px] leading-tight transition-[scale,color] motion-safe:active:scale-90",
    "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary",
    active ? "font-bold text-foreground" : "font-medium text-muted-foreground"
  );
}

function TabPill({ active, children }: { active: boolean; children: React.ReactNode }) {
  return (
    <span
      className={cn(
        "relative flex h-7 w-[52px] items-center justify-center rounded-full transition-colors",
        active && "bg-secondary text-secondary-foreground"
      )}
    >
      {children}
    </span>
  );
}

function TabLink({
  href,
  label,
  icon,
  active,
}: {
  href: string;
  label: string;
  icon: PortalNavLink["key"] | "home";
  active: boolean;
}) {
  return (
    <Link href={href} aria-current={active ? "page" : undefined} className={tabClass(active)}>
      <TabPill active={active}>
        <PortalIcon name={icon} className="size-[22px]" />
      </TabPill>
      <span className="max-w-full truncate px-0.5">{label}</span>
    </Link>
  );
}

function TabBadge({ text, label }: { text: string; label: string }) {
  return (
    <span className="absolute -top-[3px] right-1.5 flex h-[17px] min-w-[17px] items-center justify-center rounded-full border-[1.5px] border-background bg-primary px-1 text-[11px] font-bold text-primary-foreground">
      <span aria-hidden="true">{text}</span>
      <span className="sr-only">{label}</span>
    </span>
  );
}

/** নিচে কতটা টানলে sheet বন্ধ (px) */
const DRAG_CLOSE_DISTANCE = 80;

function MoreSheet({
  title,
  description,
  pages,
  books,
  ebook,
  profile,
  darkMode,
  logout: logoutLabel,
  homeworkBadge,
  onClose,
}: Props["more"] & { homeworkBadge: Props["homeworkBadge"]; onClose: () => void }) {
  const { resolvedTheme, setTheme } = useTheme();
  const { logout, isPending } = useLogout();
  const contentRef = useRef<HTMLDivElement>(null);
  const dragStart = useRef<number | null>(null);
  const isDark = resolvedTheme === "dark";

  // নিচে টানলে বন্ধ (D-B15): handle-এ আঙুল রেখে টানলে sheet সাথে সাথে নামে (DOM-এ সরাসরি transform, state না —
  // প্রতি frame-এ re-render এড়াতে, D-39); ৮০px-এর বেশি টানলে বন্ধ, কম হলে ফিরে আসে।
  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    dragStart.current = event.clientY;
    event.currentTarget.setPointerCapture(event.pointerId);
    if (contentRef.current) contentRef.current.style.transition = "none";
  };
  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (dragStart.current === null || !contentRef.current) return;
    const distance = Math.max(0, event.clientY - dragStart.current);
    contentRef.current.style.transform = `translateY(${distance}px)`;
  };
  const onPointerEnd = (event: React.PointerEvent<HTMLDivElement>) => {
    if (dragStart.current === null || !contentRef.current) return;
    const distance = event.clientY - dragStart.current;
    dragStart.current = null;
    contentRef.current.style.transition = "transform 200ms ease-out";
    contentRef.current.style.transform = "";
    if (distance > DRAG_CLOSE_DISTANCE) onClose();
  };

  return (
    <Dialog.Portal>
      {/* পেছনে ঝাপসা (D-B15) — backdrop blur, D-57-এর মতো ব্যতিক্রম */}
      <Dialog.Overlay className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px] data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0 motion-reduce:animate-none! lg:hidden" />
      <Dialog.Content
        ref={contentRef}
        className={cn(
          "fixed inset-x-0 bottom-0 z-50 max-h-[calc(100dvh-16px)] overflow-y-auto rounded-t-2xl bg-card px-4 pb-[calc(92px+env(safe-area-inset-bottom))] shadow-[0_-10px_30px_rgb(0_0_0/0.25)] outline-none lg:hidden",
          "md:inset-x-auto md:left-1/2 md:w-[600px] md:-translate-x-1/2",
          "duration-200 data-[state=closed]:animate-out data-[state=closed]:slide-out-to-bottom data-[state=open]:animate-in data-[state=open]:slide-in-from-bottom motion-reduce:animate-none!"
        )}
      >
        <Dialog.Title className="sr-only">{title}</Dialog.Title>
        <Dialog.Description className="sr-only">{description}</Dialog.Description>
        {/* টানার handle: ৩২px উঁচু জায়গা, মাঝে ছোট দাগ (wireframe-এর ৪০×৪px) */}
        <div
          aria-hidden="true"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerEnd}
          onPointerCancel={onPointerEnd}
          className="flex h-8 cursor-grab touch-none items-center justify-center"
        >
          <span className="h-1 w-10 rounded-full bg-border" />
        </div>

        {/* ৫টা page দুই কলামে, যাতে ছোট phone-এও পুরো sheet ধরে (D-236) */}
        <ul className="grid grid-cols-2 gap-x-2">
          {pages.map((page) => (
            <li key={page.key}>
              <Dialog.Close asChild>
                <Link href={page.href} className={rowClass}>
                  <PortalIcon name={page.key} className={iconClass} />
                  <span className="min-w-0 flex-1 leading-tight">{page.label}</span>
                  {page.key === "homework" && homeworkBadge && (
                    <span className="flex h-[22px] min-w-6 items-center justify-center rounded-full bg-primary px-1.5 text-[13px] font-bold text-primary-foreground">
                      <span aria-hidden="true">{homeworkBadge.text}</span>
                      <span className="sr-only">{homeworkBadge.label}</span>
                    </span>
                  )}
                </Link>
              </Dialog.Close>
            </li>
          ))}
        </ul>
        <ul className={cn(groupClass, "empty:hidden")}>
          {books && (
            <li>
              <a href={books.href} target="_blank" rel="noopener noreferrer" aria-label={books.externalLabel} className={rowClass}>
                <ShoppingBagIcon aria-hidden="true" className={iconClass} />
                <span className="flex-1">{books.label}</span>
                <span aria-hidden="true">↗</span>
              </a>
            </li>
          )}
          {ebook && (
            <li>
              <Dialog.Close asChild>
                <Link href={ebook.href} className={rowClass}>
                  <BookMarkedIcon aria-hidden="true" className={iconClass} />
                  <span className="flex-1">{ebook.label}</span>
                </Link>
              </Dialog.Close>
            </li>
          )}
        </ul>
        <ul className={groupClass}>
          <li>
            <Dialog.Close asChild>
              <Link href={profile.href} className={rowClass}>
                <UserRoundIcon aria-hidden="true" className={iconClass} />
                <span className="flex-1">{profile.label}</span>
              </Link>
            </Dialog.Close>
          </li>
          {darkMode && (
            <li>
              {/* ডার্ক মোড on/off switch: sheet খোলার পরেই render হয়, তাই theme জানা — hydration-এর অমিল নেই */}
              <button
                type="button"
                role="switch"
                aria-checked={isDark}
                onClick={() => setTheme(isDark ? "light" : "dark")}
                className={cn(rowClass, "w-full text-left")}
              >
                <MoonIcon aria-hidden="true" className={iconClass} />
                <span className="flex-1">{darkMode}</span>
                <span
                  aria-hidden="true"
                  className={cn(
                    "relative h-[26px] w-11 shrink-0 rounded-full transition-colors",
                    isDark ? "bg-primary" : "bg-input"
                  )}
                >
                  <span
                    className={cn(
                      "absolute top-[3px] left-[3px] size-5 rounded-full bg-white shadow-sm transition-transform motion-reduce:transition-none",
                      isDark && "translate-x-[18px]"
                    )}
                  />
                </span>
              </button>
            </li>
          )}
          <li>
            <button
              type="button"
              disabled={isPending}
              onClick={logout}
              className={cn(rowClass, "w-full text-left disabled:opacity-60")}
            >
              <LogOutIcon aria-hidden="true" className={iconClass} />
              <span className="flex-1">{logoutLabel}</span>
            </button>
          </li>
        </ul>
      </Dialog.Content>
    </Dialog.Portal>
  );
}

const rowClass =
  "flex min-h-[52px] items-center gap-3.5 rounded-lg px-1.5 text-base font-medium transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary";
const iconClass = "size-5 shrink-0 text-muted-foreground";
const groupClass = "mt-1.5 border-t pt-1.5";
