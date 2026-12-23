"use client";

// Facebook আর Messenger (আর Instagram)-এর ভেতরের browser: Google সেখানে login করতে দেয় না (F-4)।

export type InAppBrowser = "android" | "iphone";

export function findInAppBrowser(): InAppBrowser | null {
  const agent = navigator.userAgent;
  if (!/FBAN|FBAV|FB_IAB|Messenger|Instagram/i.test(agent)) return null;
  return /Android/i.test(agent) ? "android" : "iphone";
}

/** Android-এ এই page Chrome-এ খোলার link; Chrome না থাকলে সাধারণ link */
export function chromeLink(): string {
  const { href, host, pathname, search, protocol } = window.location;
  const scheme = protocol.replace(":", "");
  return `intent://${host}${pathname}${search}#Intent;scheme=${scheme};package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(href)};end`;
}

export async function copyPageLink(): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(window.location.href);
    return true;
  } catch {
    return false;
  }
}
