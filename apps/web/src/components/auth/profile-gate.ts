"use client";

// D-124: কোনো কাজ করতে গিয়ে login (ফ্রি দেখো, কার্টে যোগ, ফ্রি এনরোল…) হলে, আর login-এর পরে A-04
// তথ্যের popup আসলে, সেই কাজ তথ্যের popup বন্ধ হওয়ার পরে চলে। Login popup কাজটা আর খোলার button
// এখানে রেখে যায়; তথ্যের popup বন্ধ হলে নিয়ে focus সেই button-এ ফেরায়, তারপর কাজ চালায়।
// Module-এর মান (auth-focus-এর মতো): শুধু click আর বন্ধের event-এ পড়া হয়, render-এ না।
type Deferred = { action: (() => void) | null; focus: HTMLElement | null };

const deferred: Deferred = { action: null, focus: null };

export function deferUntilProfileDone(action: (() => void) | null, focus: HTMLElement | null) {
  deferred.action = action;
  deferred.focus = focus;
}

export function takeProfileDeferred(): Deferred {
  const taken = { ...deferred };
  deferred.action = null;
  deferred.focus = null;
  return taken;
}
