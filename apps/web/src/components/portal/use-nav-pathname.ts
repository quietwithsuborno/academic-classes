"use client";

import { useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";

// Portal-এর menu-তে কোন link চালু দেখাবে, তার path (D-196)।
// সমস্যা: portal-এর page cookie-নির্ভর, server থেকে আসে। Vercel-এ উত্তর আসতে ১–২ সেকেন্ড লাগে, আর ততক্ষণ
// `usePathname()` পুরোনো path দেয় — তাই page-এর কোনো link (যেমন সারাংশ card) চাপলেও কিছুক্ষণ "ড্যাশবোর্ড"-ই
// গাঢ় থাকত। সমাধান: Next-এর `<Link>` নিজের navigation শুরু করলে click-এর `preventDefault()` করে; document-এ
// (React-এর পরে) সেই click ধরে নতুন path মনে রাখি, আর menu সাথে সাথে সেটা দেখায়।
// Page বদলে গেলে (`usePathname()` আর `from` না মিললে) মনে রাখা path নিজে থেকেই বাদ — effect লাগে না।
// Ctrl/নতুন tab-এ খোলা, বাইরের link, একই page-এর `#` link: Link `preventDefault()` করে না বা path একই, তাই ধরা হয় না।

type Pending = { from: string; to: string };

let pending: Pending | null = null;
const listeners = new Set<() => void>();

function emit(next: Pending | null) {
  pending = next;
  listeners.forEach((listener) => listener());
}

function handleClick(event: MouseEvent) {
  if (!event.defaultPrevented || !(event.target instanceof Element)) return;
  const anchor = event.target.closest("a[href]");
  if (!(anchor instanceof HTMLAnchorElement) || anchor.origin !== window.location.origin) return;
  const from = window.location.pathname;
  if (anchor.pathname === from) return;
  emit({ from, to: anchor.pathname });
}

// Back/forward: মনে রাখা path আর কাজের না
function handlePopState() {
  if (pending) emit(null);
}

function subscribe(listener: () => void) {
  if (listeners.size === 0) {
    document.addEventListener("click", handleClick);
    window.addEventListener("popstate", handlePopState);
  }
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      document.removeEventListener("click", handleClick);
      window.removeEventListener("popstate", handlePopState);
    }
  };
}

const read = () => pending;
const readServer = () => null;

/** `usePathname()`-এর মতো, কিন্তু link চাপার সাথে সাথে নতুন path (server-এর উত্তরের অপেক্ষা না করে) */
export function useNavPathname() {
  const pathname = usePathname();
  const next = useSyncExternalStore(subscribe, read, readServer);
  return next && next.from === pathname ? next.to : pathname;
}
