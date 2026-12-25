"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import {
  BookOpenIcon,
  CirclePlayIcon,
  ClockIcon,
  GraduationCapIcon,
  LayoutDashboardIcon,
  LogInIcon,
  MonitorPlayIcon,
  ShoppingCartIcon,
  TrophyIcon,
  VideoIcon,
  type LucideIcon,
} from "lucide-react";
import { useOpenLoginFor, type AfterLoginHref } from "@/components/auth/login-dialog";
import { SocialIcon } from "@/components/layout/social-icon";
import { useVideoDialog, type VideoRequest } from "@/components/video/video-dialog";
import { cn } from "@/lib/utils";
import type { QuickActionKey } from "@/lib/types";
import { setDockLoginVisible } from "./dock-login-state";

export type FloatingDockAction = {
  key: QuickActionKey;
  /** null = link না, button */
  href: string | null;
  /** true = চাপলে login popup (A-03); visitor-এর "লগইন", "কার্ট" (DEC-01), P-03-এর কেনার button */
  opensLogin?: boolean;
  /** Login-এর পর: string = সেই page, null = একই page-এ থাকা, না দিলে সাধারণ login (D-118) */
  afterLoginHref?: AfterLoginHref;
  /** শুধু client-এ বসানো (server থেকে function আসে না), যেমন P-03-এর "এখনই কিনুন" → cart-এ যোগ */
  onClick?: () => void;
  emphasis: "primary" | "outline";
  label: string;
  /** থাকলে icon-এর জায়গায় বড় করে দাম (P-03-এর "৳দাম এখনই কিনুন", wireframe 06) */
  priceText?: string;
  /** দাম থাকলে পুরো button-এর পড়ার নাম ("৳১,৫০০, এখনই কিনুন") */
  ariaLabel?: string;
  /** থাকলে চাপলে page-এর popup player-এ ভিডিও (P-03, `VideoDialogProvider`-এর ভেতরে) */
  video?: VideoRequest;
};

/**
 * কখন দেখা দেবে:
 * - `region` (home: "stats"): সেই section থেকে footer পর্যন্ত এলাকা screen-এর উপরের ৬০%-এ এলে (D-55)
 * - `scroll` (P-02): প্রথমবার একটু scroll করলেই (L-B08, D-71)
 * - `controlled` (P-03): বাইরে থেকে বলা — কেনার card পার হলে (`PurchaseCardWatch`, C-B04)
 */
export type FloatingDockTrigger =
  | { type: "region"; id: string }
  | { type: "scroll" }
  | { type: "controlled"; visible: boolean };

// Icon component server থেকে পাঠানো যায় না (function), তাই key দেখে এখানেই বাছা হয়
const icons: Record<QuickActionKey, LucideIcon> = {
  login: LogInIcon,
  courses: MonitorPlayIcon,
  cart: ShoppingCartIcon,
  dashboard: LayoutDashboardIcon,
  enrolledCourses: BookOpenIcon,
  examLeaderboard: TrophyIcon,
  buyNow: ShoppingCartIcon,
  howToBuyGuide: VideoIcon,
  freeClass: CirclePlayIcon,
  freeEnroll: GraduationCapIcon,
  viewCart: ShoppingCartIcon,
  startClass: CirclePlayIcon,
  paymentStatus: ClockIcon,
};

// Button-এর সংখ্যা জানা (১–৩), তাই নির্দিষ্ট কলাম (ফ্রি লেকচার না থাকলে ২টা হতে পারে)
const columns = { 1: "grid-cols-1", 2: "grid-cols-2", 3: "grid-cols-3" } as const;

export function FloatingDock({
  trigger,
  actions,
  size,
  navLabel,
  whatsapp,
}: {
  trigger: FloatingDockTrigger;
  /** ফাঁকা: Admin তিন button বন্ধ রেখেছেন, তখন শুধু WhatsApp */
  actions: FloatingDockAction[];
  /** md = ৬০px (visitor), lg = ৬৪px (student, আর P-03-এর সব অবস্থা — wireframe 03/04, 06/07) */
  size: "md" | "lg";
  navLabel: string;
  /** নম্বর না থাকলে null */
  whatsapp: { href: string; label: string } | null;
}) {
  // Server আর browser দুই জায়গায় শুরুতে লুকানো, তাই hydration mismatch নেই
  const [visible, setVisible] = useState(false);
  const openLoginFor = useOpenLoginFor();
  // "scroll" ধরনের জন্য page-এর একদম উপরের অদৃশ্য ৪৮px-এর দাগ (নিচে render হয়)
  const topSentinel = useRef<HTMLDivElement>(null);

  // Effect-এর dependency হিসেবে object না, তার সাধারণ মান (প্রতি render-এ নতুন object হলেও effect আবার চলে না)
  const triggerType = trigger.type;
  const triggerId = trigger.type === "region" ? trigger.id : null;

  useEffect(() => {
    // ---- P-03-এর ধরন: বাইরে থেকে বলা হয় (`controlled`), এখানে কিছু দেখার নেই ----
    if (triggerType === "controlled") return;

    // ---- P-02-এর ধরন (D-71): page-এর মাথার অদৃশ্য দাগ screen থেকে সরে গেলেই দেখা ----
    // ৪৮px-এর বেশি নামলে দাগটা আর দেখা যায় না → button ওঠে; একদম উপরে ফিরলে আবার লুকায়।
    // Scroll event না, IntersectionObserver (D-39)।
    if (triggerType === "scroll") {
      const sentinel = topSentinel.current;
      if (!sentinel) return;
      const observer = new IntersectionObserver((entries) => {
        // শেষ entry-টাই নতুন অবস্থা (দ্রুত scroll-এ একসাথে কয়েকটা আসতে পারে)
        setVisible(!entries[entries.length - 1].isIntersecting);
      });
      observer.observe(sentinel);
      return () => observer.disconnect();
    }

    // ---- Home-এর ধরন (D-55) ----
    if (!triggerId) return;
    const start = document.getElementById(triggerId);
    if (!start) return;

    // নজর রাখা হয় সংখ্যার সারি থেকে page-এর শেষ পর্যন্ত সব অংশে: সারি, তার পরের সব section,
    // আর footer (D-55)। এগুলো মিলে একটানা একটা এলাকা। এর কোনো অংশ screen-এর উপরের ৬০%-এ
    // (rootMargin-এর নিচের -40%) থাকলেই button দেখা যায়, না থাকলে লুকায়।
    // ফলে নামা আর ওঠা দুই দিকেই একই জায়গায় দেখা দেয়/লুকায়, আর দ্রুত লাফ দিলেও ভুল হয় না।
    // প্রথম screen-এ সারি নিচের ৪০%-এ থাকে, তাই page খুলেই ওঠে না (B-02)।
    const targets: Element[] = [];
    for (let el: Element | null = start; el; el = el.nextElementSibling) targets.push(el);
    const footer = document.querySelector("footer");
    if (footer) targets.push(footer);

    const inView = new Set<Element>();
    // setState শুধু observer-এর callback-এ, effect-এর শরীরে না (lint নিয়ম)
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) inView.add(entry.target);
          else inView.delete(entry.target);
        }
        setVisible(inView.size > 0);
      },
      { rootMargin: "0px 0px -40% 0px" }
    );
    targets.forEach((target) => observer.observe(target));
    return () => observer.disconnect();
  }, [triggerType, triggerId]);

  const isLarge = size === "lg";
  const shown = actions.length > 0 && (trigger.type === "controlled" ? trigger.visible : visible);

  // এই dock-এ "লগইন" থাকলে তার দেখা/লুকানো header-কে জানানো (D-126); dock চলে গেলে (page বদল) false
  const hasLogin = actions.some((action) => action.key === "login");
  useEffect(() => {
    if (!hasLogin) return;
    setDockLoginVisible(shown);
    return () => setDockLoginVisible(false);
  }, [hasLogin, shown]);

  return (
    <>
      {/* P-02-এর অদৃশ্য দাগ: কোনো positioned parent নেই, তাই page-এর একদম মাথায় বসে */}
      {triggerType === "scroll" && (
        <div
          ref={topSentinel}
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-12"
        />
      )}

      {/* ---------- Mobile-এর ৩ button (desktop-এ নেই) ---------- */}
      {actions.length > 0 && (
        <nav
          aria-label={navLabel}
          className={cn(
            "fixed inset-x-0 bottom-0 z-30 grid gap-2.5 pt-4 lg:hidden",
            // iPhone safe area (D-133): নিচে home indicator-এর জায়গা, landscape-এ পাশে notch-এর জায়গা।
            // অন্য সব device-এ env() = ০, তাই আগের মতোই ১৮px নিচে আর ১৪px পাশে।
            "pb-[calc(18px+env(safe-area-inset-bottom))] pl-[max(14px,env(safe-area-inset-left))] pr-[max(14px,env(safe-area-inset-right))]",
            // Button-এর পেছনের page ঝাপসা (D-57): আধা-স্বচ্ছ পটভূমি + backdrop blur।
            // উপরের ১৬px-এ mask দিয়ে ঝাপসা ধীরে মিলিয়ে যায়, তাই কঠিন দাগ বা "বার" মনে হয় না।
            // ৮৫% ঘন পটভূমি + ১৬px blur: নিচের লেখা পড়া যায় না, শুধু ঝাপসা রঙের আভা।
            // backdrop-filter না চিনলে (খুব পুরোনো browser) ৯৫% ঘন, প্রায় অস্বচ্ছ।
            // আরও ঘন/পাতলা লাগলে শুধু এই দুটো সংখ্যা: /85 আর /95।
            "bg-background/95 supports-[backdrop-filter]:bg-background/85 supports-[backdrop-filter]:backdrop-blur-lg",
            "[mask-image:linear-gradient(to_bottom,transparent,black_16px)]",
            columns[Math.min(Math.max(actions.length, 1), 3) as 1 | 2 | 3],
            "transition-[translate,opacity,visibility] duration-300 ease-out motion-reduce:transition-none",
            // লুকানো অবস্থায় invisible: চোখে না, Tab-এ না, screen reader-এ না
            shown ? "visible translate-y-0 opacity-100" : "invisible translate-y-full opacity-0"
          )}
        >
          {actions.map((action) => {
            const Icon = icons[action.key];
            const className = cn(
              "flex flex-col items-center justify-center gap-1 rounded-2xl px-1 text-center leading-tight font-semibold",
              isLarge ? "h-16 text-[13px]" : "h-[60px] text-sm",
              "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
              action.emphasis === "primary"
                ? "bg-primary text-primary-foreground shadow-[0_6px_16px_rgb(204_0_102/0.35)]"
                : "border-[1.5px] border-primary bg-card text-primary shadow-[0_6px_16px_rgb(0_0_0/0.18)]"
            );
            const content = (
              <>
                {action.priceText ? (
                  <span className="text-[17px] leading-none font-bold">{action.priceText}</span>
                ) : (
                  <Icon aria-hidden="true" className="size-[22px]" />
                )}
                {action.label}
              </>
            );

            if (action.video) {
              return (
                <DockVideoButton key={action.key} video={action.video} className={className}>
                  {content}
                </DockVideoButton>
              );
            }
            // href ছাড়া = button: `opensLogin` হলে login popup; বাকিগুলো (যেমন ক্লাস শুরু) এখনো কিছু করে না
            return action.href === null ? (
              <button
                key={action.key}
                type="button"
                aria-label={action.ariaLabel}
                aria-haspopup={action.opensLogin ? "dialog" : undefined}
                onClick={action.onClick ?? (action.opensLogin ? () => openLoginFor(action.afterLoginHref) : undefined)}
                className={className}
              >
                {content}
              </button>
            ) : (
              <Link key={action.key} href={action.href} aria-label={action.ariaLabel} className={className}>
                {content}
              </Link>
            );
          })}
        </nav>
      )}

      {/* ---------- ভাসমান WhatsApp (mobile ও desktop) ---------- */}
      {/*
        Mobile: শুরুতে নিচ থেকে ২০px উপরে; ৩ button উঠলে তাদের উপরে সরে যায়
        (visitor: নিচ থেকে ৯২px, student: ৯৬px — wireframe 03/04)। সরা transform দিয়ে (D-39)।
        Desktop: সবসময় ডান-নিচে।
        iPhone safe area (D-133): bottom-এ inset যোগ; dock-ও সমান উঁচু হয়, তাই উপরে সরার মাপ (72/76px) একই।
      */}
      {whatsapp && (
        <a
          href={whatsapp.href}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={whatsapp.label}
          className={cn(
            "fixed right-[max(16px,env(safe-area-inset-right))] bottom-[calc(20px+env(safe-area-inset-bottom))] z-30 flex size-[58px] items-center justify-center rounded-full bg-whatsapp text-white shadow-[0_6px_16px_rgb(0_0_0/0.30)]",
            "transition-[translate] duration-300 ease-out motion-reduce:transition-none",
            "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
            shown && (isLarge ? "-translate-y-[76px]" : "-translate-y-[72px]"),
            "lg:right-[max(28px,env(safe-area-inset-right))] lg:bottom-[calc(28px+env(safe-area-inset-bottom))] lg:size-[60px] lg:translate-y-0"
          )}
        >
          {/* ঢেউ (D-56): ৩ সেকেন্ড পর পর একটা সবুজ বৃত্ত বাইরে ছড়িয়ে মিলিয়ে যায়।
              শুধু transform + opacity (globals.css-এর keyframe); reduce-motion-এ লুকানো। */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 -z-10 animate-whatsapp-pulse rounded-full bg-whatsapp opacity-0 motion-reduce:hidden"
          />
          <SocialIcon name="whatsapp" tone="current" className="size-7" />
        </a>
      )}
    </>
  );
}

/** ভিডিওর button: শুধু P-03-এ আসে, যেখানে page `VideoDialogProvider`-এ মোড়ানো */
function DockVideoButton({
  video,
  className,
  children,
}: {
  video: VideoRequest;
  className: string;
  children: ReactNode;
}) {
  const openVideo = useVideoDialog();
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      onClick={(event) => openVideo(video, event.currentTarget)}
      className={className}
    >
      {children}
    </button>
  );
}
