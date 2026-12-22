"use client";

import { useSyncExternalStore } from "react";

const STEP = 10_000;

function subscribe(onChange: () => void) {
  const timer = window.setInterval(onChange, STEP);
  return () => window.clearInterval(timer);
}

const currentStep = () => Math.floor(Date.now() / STEP) * STEP;

/** এখনকার সময় (ms), ১০ সেকেন্ড পরপর নতুন। Hydration-এ server-এর সময়টাই, তাই mismatch হয় না। */
export function useNow(serverNow: number): number {
  return useSyncExternalStore(subscribe, currentStep, () => serverNow);
}
