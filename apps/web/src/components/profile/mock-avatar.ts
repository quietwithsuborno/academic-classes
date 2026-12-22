"use client";

import { useSyncExternalStore } from "react";

// Mock-এ বদলানো প্রোফাইলের ছবি (PF-B07): ছোট করে কাটা ছবি (data URL) এই browser-এর localStorage-এ, account ধরে।
// Cookie-তে রাখা যায় না (ছবি cookie-র সীমার চেয়ে বড়), তাই server জানে না: প্রথম render-এ নামের অক্ষর, তারপর ছবি
// (useSyncExternalStore-এর server-এর মান null, তাই hydration mismatch হয় না)। অন্য browser বা PC-তে নিজের
// বদলানো ছবি দেখা যায় না। Backend এলে: ছবি upload হয়ে `AuthUser.avatarUrl`-এ আসবে, এই file বাদ।

const PREFIX = "mock_avatar:";
const EVENT = "mock-avatar-change";

function read(userId: string): string | null {
  try {
    return window.localStorage.getItem(PREFIX + userId);
  } catch {
    return null;
  }
}

function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange);
  // অন্য tab-এ বদলালেও
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

/** এই account-এর বদলানো ছবি; না থাকলে null (তখন নামের প্রথম অক্ষর) */
export function useMockAvatar(userId: string): string | null {
  return useSyncExternalStore(
    subscribe,
    () => read(userId),
    () => null
  );
}

/** ছবি রাখা; null দিলে মুছে Google-এর ছবিতে ফেরা (mock-এ Google-এর ছবি নেই, তাই অক্ষর) */
export function setMockAvatar(userId: string, dataUrl: string | null): boolean {
  try {
    if (dataUrl) window.localStorage.setItem(PREFIX + userId, dataUrl);
    else window.localStorage.removeItem(PREFIX + userId);
  } catch {
    // localStorage ভরা বা বন্ধ
    return false;
  }
  window.dispatchEvent(new Event(EVENT));
  return true;
}
