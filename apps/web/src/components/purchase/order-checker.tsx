"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { mockCheckOrder } from "@/lib/mock-data/orders-actions";

/** Mock-এ bKash কতক্ষণ পরে উত্তর দেয় */
const CHECK_AFTER_MS = 6000;

// C-04 "মেলানো হচ্ছে" (PU-B12): page নিজে থেকে বদলায় — কিছুক্ষণ পর আবার খোঁজ, তারপর নতুন অবস্থা server থেকে।
// Backend এলে: কয়েক সেকেন্ড পরপর `/orders/<id>` (বা Socket.IO-র খবর)। কিছু দেখায় না।
export function OrderChecker({ orderId }: { orderId: string }) {
  const router = useRouter();
  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(async () => {
      await mockCheckOrder(orderId);
      if (active) router.refresh();
    }, CHECK_AFTER_MS);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [orderId, router]);
  return null;
}
