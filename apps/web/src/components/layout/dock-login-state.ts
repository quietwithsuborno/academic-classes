"use client";

import { useSyncExternalStore } from "react";

// D-126: নিচের ভাসমান button-এ "লগইন" দেখা যাচ্ছে কি না (home, কোর্সের তালিকা)। দেখা গেলে phone/tablet
// header-এর "লগইন" লুকায় (একসাথে দুটো লগইন না), ভাসমানটা সরে গেলে ফেরে। Dock আর header আলাদা
// জায়গায়, তাই মাঝে এই ছোট store; header `useSyncExternalStore`-এ পড়ে (D-39: scroll listener না —
// dock নিজে IntersectionObserver দিয়ে জানে কখন দেখা দেবে)।
let dockLoginVisible = false;
const listeners = new Set<() => void>();

export function setDockLoginVisible(visible: boolean) {
  if (dockLoginVisible === visible) return;
  dockLoginVisible = visible;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Server-এ আর hydration-এর সময় false (dock শুরুতে লুকানো), তাই mismatch নেই */
export function useDockLoginVisible() {
  return useSyncExternalStore(
    subscribe,
    () => dockLoginVisible,
    () => false
  );
}
