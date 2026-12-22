// সংখ্যা দেখানোর নিয়ম এক জায়গায়।
// বাংলায় বাংলা অঙ্ক আর হাজারের কমা (২৫,০০০), English-এ 25,000।

import type { Locale } from "@/i18n/config";

const numberLocales: Record<Locale, string> = {
  bn: "bn-BD",
  en: "en-US",
};

/** Intl-এর locale নাম (যেমন "bn-BD"); client component-এ পাঠানোর জন্য */
export function getNumberLocale(locale: Locale): string {
  return numberLocales[locale];
}

export function formatNumber(value: number, locale: Locale): string {
  return new Intl.NumberFormat(numberLocales[locale]).format(value);
}

/** দশমিকসহ সংখ্যা, যেমন রেটিং: বাংলায় ৪.৮, English-এ 4.8 */
export function formatDecimal(value: number, locale: Locale, digits = 1): string {
  return new Intl.NumberFormat(numberLocales[locale], {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value);
}

/** সাল: ২০২৫ / 2025 (হাজারের কমা ছাড়া) */
export function formatYear(value: number, locale: Locale): string {
  return formatDigits(String(value), locale);
}

/** টাকা: ৳ ১,৫০০ / ৳ 1,500 */
export function formatPrice(value: number, locale: Locale): string {
  return `৳ ${formatNumber(value, locale)}`;
}

/** ভিডিওর অবস্থান: ৭৫০ সেকেন্ড → "১২:৩০" (এক ঘণ্টার বেশি হলে "১:০২:০৫") */
export function formatPlaybackTime(totalSeconds: number, locale: Locale): string {
  const pad = (value: number) => new Intl.NumberFormat(numberLocales[locale], { minimumIntegerDigits: 2 }).format(value);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return hours > 0
    ? `${formatNumber(hours, locale)}:${pad(minutes)}:${pad(seconds)}`
    : `${pad(minutes)}:${pad(seconds)}`;
}

/** শতাংশ: ৩৫% / 35% */
export function formatPercent(value: number, locale: Locale): string {
  return `${formatNumber(value, locale)}%`;
}

/** File-এর আকার: "১.২ MB", ১ MB-র কম হলে "৩৪০ KB" */
export function formatFileSize(bytes: number, locale: Locale): string {
  const mb = bytes / (1024 * 1024);
  return mb >= 1 ? `${formatDecimal(mb, locale)} MB` : `${formatNumber(Math.max(1, Math.round(bytes / 1024)), locale)} KB`;
}

/** Countdown: "০৮:৪২", এক ঘণ্টার বেশি হলে "১:০৮:৪২" (D-15) */
export function formatTimer(totalSeconds: number, locale: Locale): string {
  const two = new Intl.NumberFormat(numberLocales[locale], { minimumIntegerDigits: 2, useGrouping: false });
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const rest = `${two.format(minutes)}:${two.format(seconds)}`;
  return hours > 0 ? `${formatNumber(hours, locale)}:${rest}` : rest;
}

/** অঙ্কের লেখা (যেমন মোবাইল নম্বর "01700000000") ভাষার অঙ্কে; সামনের ০ থাকে, যা `formatNumber`-এ হারায় */
export function formatDigits(value: string, locale: Locale): string {
  if (locale !== "bn") return value;
  return value.replace(/[0-9]/g, (digit) => "০১২৩৪৫৬৭৮৯"[Number(digit)]);
}
