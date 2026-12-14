"use client";

// D-08-এর ঘড়ি (XM-B07, B08)। সময় গোনা server-এর শেষ সময় থেকে: page খোলার মুহূর্তে server আর phone-এর ঘড়ির পার্থক্য
// (`offset`) মাপা, তারপর `performance.now()` দিয়ে এগোনো — চলার মাঝে phone-এর ঘড়ি বদলালেও timer বদলায় না।
// Internet আছে কিনা `online`/`offline` event থেকে। দুটোই `useSyncExternalStore`, hydration-এ server-এর মান।

import { useCallback, useState, useSyncExternalStore } from "react";

let base: { wall: number; perf: number } | null = null;

/** ঘড়ি বদলালেও সমান তালে চলা এখনকার সময় (ms) */
function steadyNow(): number {
  if (!base) base = { wall: Date.now(), perf: performance.now() };
  return base.wall + (performance.now() - base.perf);
}

function subscribeSecond(onChange: () => void) {
  const timer = window.setInterval(onChange, 1000);
  return () => window.clearInterval(timer);
}

/** Server-এর এখনকার সময় (ms, সেকেন্ডে গোল), প্রতি সেকেন্ডে নতুন */
export function useServerNow(serverNow: number): number {
  const [offset] = useState(() => (typeof window === "undefined" ? 0 : serverNow - steadyNow()));
  const getSnapshot = useCallback(() => Math.floor((steadyNow() + offset) / 1000) * 1000, [offset]);
  return useSyncExternalStore(subscribeSecond, getSnapshot, () => Math.floor(serverNow / 1000) * 1000);
}

function subscribeOnline(onChange: () => void) {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

/** Internet আছে কিনা; server-এ সবসময় আছে ধরে */
export function useOnline(): boolean {
  return useSyncExternalStore(subscribeOnline, () => navigator.onLine, () => true);
}
