"use client";

import { useEffect, useEffectEvent } from "react";

/**
 * Page খোলা থাকলে কিছুক্ষণ পরপর `look` ডাকে, আর অন্য tab বা app থেকে ফিরলে সাথে সাথে। আড়ালে থাকা tab কিছু আনে না:
 * শিক্ষার্থীর data খরচ হয় না।
 */
export function useLookAgain(look: () => void, everyMs: number) {
  const onLook = useEffectEvent(look);
  useEffect(() => {
    const lookIfSeen = () => {
      if (document.visibilityState === "visible") onLook();
    };
    const timer = window.setInterval(lookIfSeen, everyMs);
    document.addEventListener("visibilitychange", lookIfSeen);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", lookIfSeen);
    };
  }, [everyMs]);
}
