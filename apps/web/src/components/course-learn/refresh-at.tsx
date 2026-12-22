"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

const HOUR = 3_600_000;

/** `at` (ms) এলে page-এর data নতুন করে আনে: লেকচার খুললে বা ক্লাস শুরু/শেষ হলে নিজে বদলায় */
export function RefreshAt({ at }: { at: number }) {
  const router = useRouter();
  useEffect(() => {
    // setTimeout খুব বড় সংখ্যা নেয় না; দূরের সময় হলে এক ঘণ্টা পরপর
    const timer = window.setTimeout(() => router.refresh(), Math.min(Math.max(at - Date.now(), 0) + 1000, HOUR));
    return () => window.clearTimeout(timer);
  }, [at, router]);
  return null;
}
