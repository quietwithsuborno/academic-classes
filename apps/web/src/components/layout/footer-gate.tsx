"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";

/**
 * যে page-এ footer দেখানো হবে না। Course details (P-03, `/courses/<slug>`): ডানের কেনার card
 * বাম পাশ শেষ হলে footer-এর জন্য উপরে সরে যাচ্ছিল, developer-এর সিদ্ধান্তে আপাতত footer নেই (D-88)।
 */
function isFooterHidden(pathname: string) {
  return /^\/courses\/[^/]+\/?$/.test(pathname);
}

// Footer server component-ই থাকে (layout-এ তৈরি হয়ে children হিসেবে আসে); এখানে শুধু
// চালু page দেখে দেখানো বা না-দেখানো (D-21-এর মতো: client অংশ যত ছোট সম্ভব)।
export function FooterGate({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  if (isFooterHidden(pathname)) return null;
  return children;
}
