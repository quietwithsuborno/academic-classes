"use client";

import { useEffect, useRef } from "react";

// Login/logout-এর পর page নতুন করে আসে (`router.refresh()`), আর যে button চাপা হয়েছিল ("লগইন" বা
// profile ছবির "লগআউট") সেটা আর থাকে না — focus `body`-তে চলে যেত, keyboard ব্যবহারকারী জায়গা
// হারাত। তাই চাপার মুহূর্তে "কোথায় focus দিতে হবে" মনে রাখা হয়; নতুন অবস্থার button mount হয়ে
// নিজেই focus নেয়: login-এর পর profile ছবি, logout-এর পর "লগইন" (phone-এ cart icon)।
// একটা module-এর মান, কারণ এটা render-এ পড়া হয় না, শুধু click আর mount-এর effect-এ (state লাগে না)।
type AuthFocusTarget = "account" | "login";

const pending: { target: AuthFocusTarget | null } = { target: null };

export function requestAuthFocus(target: AuthFocusTarget) {
  pending.target = target;
}

/**
 * `target` চাওয়া থাকলে mount হওয়ার সময় এই element-এ focus। একই button header-এ দুবার থাকে
 * (phone আর desktop রূপ, একটা CSS-এ লুকানো) — শুধু যেটা দেখা যায় সেটা নেয়।
 */
export function useAuthFocusTarget<T extends HTMLElement>(target: AuthFocusTarget | null) {
  const ref = useRef<T>(null);
  useEffect(() => {
    const element = ref.current;
    if (!target || pending.target !== target || !element || element.getClientRects().length === 0) return;
    pending.target = null;
    element.focus();
  }, [target]);
  return ref;
}

/**
 * এখনই দেখা যাওয়া profile ছবির button-এ focus (popup বন্ধের পর যখন ফেরার জায়গা নেই, যেমন A-04-এর পরে)।
 * ছবির button-এ `data-auth-target="account"` থাকে (account-menu)।
 */
export function focusAccountButton() {
  const buttons = document.querySelectorAll<HTMLElement>('[data-auth-target="account"]');
  Array.from(buttons).find((button) => button.getClientRects().length > 0)?.focus();
}
