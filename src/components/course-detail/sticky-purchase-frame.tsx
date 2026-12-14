"use client";

import { useEffect, useRef, type ReactNode } from "react";

// Desktop-এ কেনার card-এর sticky মোড়ক (C-B03, C-B20; D-85, D-87)।
//
// কখন আটকায়: card-এর উপরের কিনারা (ব্যানার) header-এর ১৬px নিচে পৌঁছালেই, তারপর আর উপরে ওঠে না
// (developer-এর নির্দেশ, card নিচু screen-এর চেয়ে লম্বা হলেও — তখন নিচের অংশ grid শেষ হলে দেখা যায়)।
//
// আটকে আছে কিনা: card-এর স্বাভাবিক জায়গায় একটা অদৃশ্য দাগ (sentinel); দাগ sticky-র `top`
// রেখার উপরে চলে গেলে card আটকে আছে → মোড়কে `data-stuck="true"`, card তখন pink আভা পায়।
// IntersectionObserver, scroll listener না (D-39); সব browser-এ চলে।
export function StickyPurchaseFrame({ children }: { children: ReactNode }) {
  const frameRef = useRef<HTMLDivElement>(null);
  const sentinelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const frame = frameRef.current;
    const sentinel = sentinelRef.current;
    if (!frame || !sentinel) return;

    let observer: IntersectionObserver | null = null;

    const watch = () => {
      observer?.disconnect();
      // Mobile-এ sticky নেই (top "auto")
      const top = parseFloat(getComputedStyle(frame).top);
      if (Number.isNaN(top) || getComputedStyle(frame).position !== "sticky") {
        frame.dataset.stuck = "false";
        return;
      }
      observer = new IntersectionObserver(
        ([entry]) => {
          const stuck = !entry.isIntersecting && entry.boundingClientRect.top < top;
          frame.dataset.stuck = String(stuck);
        },
        { rootMargin: `${-Math.round(top)}px 0px 0px 0px`, threshold: 0 }
      );
      observer.observe(sentinel);
    };

    watch();
    // Screen-এর মাপ বদলালে (desktop ↔ mobile) আবার হিসাব
    window.addEventListener("resize", watch);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", watch);
    };
  }, []);

  return (
    <>
      {/* Card-এর স্বাভাবিক জায়গার উপরের কিনারা (grid-এর একই ঘরে, sticky না) */}
      <div
        ref={sentinelRef}
        aria-hidden="true"
        className="hidden h-px lg:col-start-2 lg:row-start-1 lg:mt-10 lg:block lg:self-start"
      />
      <div
        ref={frameRef}
        data-stuck="false"
        // Tablet (md, ৭৬৮–১০২৩px): mobile-এর সাজানো, কিন্তু card পুরো চওড়ায় না — মাঝখানে ৫৬০px
        // (P-03 পরিকল্পনা ৭, developer রাজি; P3-9-এ বসানো)। নাহলে ব্যানার প্রায় ৪০০px উঁচু হয়ে যেত।
        className="group/sticky relative z-[1] md:mx-auto md:max-w-[560px] lg:mx-0 lg:max-w-none lg:sticky lg:top-[89px] lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:mt-10 lg:self-start"
      >
        {/* Page খোলার সাথে সাথেই card-এর পেছন থেকে চারদিকে (ব্যানারসহ) pink ঢেউ, ৩ সেকেন্ড পর পর
            (WhatsApp-এর ঢেউয়ের মতো, D-87)। Mobile-এও। Reduce motion-এ নেই। */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10 animate-card-pulse rounded-[10px] bg-primary opacity-0 motion-reduce:hidden"
        />
        {children}
      </div>
    </>
  );
}
