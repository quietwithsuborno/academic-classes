import type { Locale } from "@/i18n/config";
import { daysFromToday } from "./schedule-format";

/**
 * কোনো তারিখ এখন থেকে কত আগে: "আজ", "৩ দিন আগে", "২ মাস আগে", "১ বছর আগে" (English-এ "3 days ago")।
 * ৩০ দিনের নিচে দিন, ৩৬৫-এর নিচে মাস, তার বেশি বছর।
 *
 * এখনকার সময় (`Date.now()`) এখানে পড়া হয়, component-এর ভেতরে না: React Compiler-এর lint
 * render-এর ভেতরে সরাসরি `Date.now()`-কে "impure" ধরে (প্রতিবার আলাদা ফল)। Server component-এ
 * ব্যবহারের আগে `await connection()` দিতে হয়, যাতে Next.js এটা প্রতি request-এ হিসাব করে (D-93)।
 */
export function formatTimeAgo(iso: string, locale: Locale): string {
  const relative = new Intl.RelativeTimeFormat(locale === "bn" ? "bn-BD" : "en", { numeric: "auto" });
  const days = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 86_400_000));
  if (days < 30) return relative.format(-days, "day");
  if (days < 365) return relative.format(-Math.round(days / 30), "month");
  return relative.format(-Math.round(days / 365), "year");
}

/**
 * ছোট সময়ের হিসাব: "৫ মিনিট আগে", "১ ঘণ্টা আগে", "গতকাল", "৩ দিন আগে" (নোটিশ, লাইভ ক্লাস, কার্যক্রম — D-01)।
 * ঘণ্টা শুধু আজকের মধ্যে; আগের দিন হলে "গতকাল" (বাংলাদেশের দিন ধরে)।
 */
export function formatRelativeShort(iso: string, locale: Locale): string {
  const relative = new Intl.RelativeTimeFormat(locale === "bn" ? "bn-BD" : "en", { numeric: "auto" });
  const diff = Math.max(0, Date.now() - new Date(iso).getTime());
  const minutes = Math.floor(diff / 60_000);
  if (minutes < 1) return relative.format(0, "minute");
  if (minutes < 60) return relative.format(-minutes, "minute");
  const days = -daysFromToday(iso);
  if (days <= 0) return relative.format(-Math.floor(minutes / 60), "hour");
  return relative.format(-days, "day");
}

/** এখনকার সময় থেকে কত মিনিট পরে (ঋণাত্মক হলে আগে) — "শেষ হবে …" হিসাবের জন্য */
export function minutesFromNow(iso: string): number {
  return Math.round((new Date(iso).getTime() - Date.now()) / 60_000);
}
