import type { Locale } from "@/i18n/config";

// রুটিনের তারিখ-সময় দেখানোর helper (P-03-এর রুটিন tab, C-B16)।
// সব হিসাব বাংলাদেশের সময়ে (Asia/Dhaka), user-এর computer যেখানেই থাকুক।
// এখনকার সময় (`Date.now()`) এখানে পড়া হয়, component-এ না (lint `react-hooks/purity`, D-93)।

const TIME_ZONE = "Asia/Dhaka";
/** ঢাকা সবসময় UTC থেকে ছয় ঘণ্টা এগিয়ে */
const DHAKA_AHEAD = 6 * 60 * 60 * 1000;

const intlLocale = (locale: Locale) => (locale === "bn" ? "bn-BD" : "en");

/** "সন্ধ্যা ৭:০০" / "7:00 PM" (wireframe-এর মতো বাংলায় দিনের ভাগ আগে) */
export function formatClock(iso: string, locale: Locale): string {
  const date = new Date(iso);
  if (locale !== "bn") {
    return new Intl.DateTimeFormat("en", { hour: "numeric", minute: "2-digit", timeZone: TIME_ZONE }).format(date);
  }
  const parts = new Intl.DateTimeFormat("bn-BD", {
    hour: "numeric",
    minute: "2-digit",
    dayPeriod: "short",
    timeZone: TIME_ZONE,
  }).formatToParts(date);
  // ICU কখনো "রাত্রি" দেয়; wireframe আর সাধারণ কথায় "রাত"
  const period = (parts.find((part) => part.type === "dayPeriod")?.value ?? "").replace("রাত্রি", "রাত");
  const hour = parts.find((part) => part.type === "hour")?.value ?? "";
  const minute = parts.find((part) => part.type === "minute")?.value ?? "";
  return `${period} ${hour}:${minute}`.trim();
}

/** "বৃহস্পতিবার, ৩ ডিসেম্বর" / "Thursday, December 3" */
export function formatWeekdayDate(iso: string, locale: Locale): string {
  const parts = new Intl.DateTimeFormat(intlLocale(locale), {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: TIME_ZONE,
  }).formatToParts(new Date(iso));
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? "";
  return locale === "bn"
    ? `${get("weekday")}, ${get("day")} ${get("month")}`
    : `${get("weekday")}, ${get("month")} ${get("day")}`;
}

/** "শনি, ২ জানুয়ারি" / "Sat, January 2" (সিলেবাসের সারি) */
export function formatShortDate(iso: string, locale: Locale): string {
  return `${formatDayParts(iso, locale).weekday}, ${formatDayMonth(iso, locale)}`;
}

/** `datetime-local` ঘরের মান, বাংলাদেশের সময়ে ("2027-01-02T19:00") */
export function toDhakaInput(iso: string): string {
  return new Date(Date.parse(iso) + DHAKA_AHEAD).toISOString().slice(0, 16);
}

/** উল্টোটা; অসম্পূর্ণ তারিখে null */
export function fromDhakaInput(value: string): string | null {
  const time = Date.parse(`${value}:00Z`);
  return Number.isNaN(time) ? null : new Date(time - DHAKA_AHEAD).toISOString();
}

/** "৩ ডিসেম্বর, সন্ধ্যা ৭:০০" */
export function formatDateTime(iso: string, locale: Locale): string {
  const day = new Intl.DateTimeFormat(intlLocale(locale), { day: "numeric", month: "long", timeZone: TIME_ZONE }).format(
    new Date(iso)
  );
  return `${day}, ${formatClock(iso, locale)}`;
}

/** "আজ, সকাল ১০:৩০" / "গতকাল, রাত ৯:১০" / "২৯ ডিসেম্বর, বিকাল ৪:২০"; আগের বছরের হলে সালও */
export function formatRecentMoment(iso: string, locale: Locale): string {
  const days = daysFromToday(iso);
  if (days === 0 || days === -1) {
    const day = new Intl.RelativeTimeFormat(intlLocale(locale), { numeric: "auto" }).format(days, "day");
    return `${day[0].toUpperCase()}${day.slice(1)}, ${formatClock(iso, locale)}`;
  }
  if (dayKey(iso).slice(0, 4) === dayKey(Date.now()).slice(0, 4)) return formatDateTime(iso, locale);
  return `${formatFullDate(iso, locale)}, ${formatClock(iso, locale)}`;
}

/** "১৩ জানুয়ারির" ("১৩ জানুয়ারির মধ্যে"); English-এ শুধু "January 13" */
export function formatDayMonthOf(iso: string, locale: Locale): string {
  const day = formatDayMonth(iso, locale);
  if (locale !== "bn") return day;
  if (/ই$/.test(day)) return `${day}য়ের`;
  return `${day}${/[িে]$/.test(day) ? "র" : "ের"}`;
}

/** বাংলাদেশের সময়ে দিনটা ("2026-12-03"), দিন ধরে ভাগ করতে */
export function dayKey(iso: string | number): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE }).format(new Date(iso));
}

/** আজ থেকে কয়দিন পরে (০ = আজ, ১ = আগামীকাল, −১ = গতকাল), বাংলাদেশের দিন ধরে */
export function daysFromToday(iso: string): number {
  const toUtcDay = (key: string) => Date.parse(`${key}T00:00:00Z`);
  return Math.round((toUtcDay(dayKey(iso)) - toUtcDay(dayKey(Date.now()))) / 86_400_000);
}

/** রুটিনের সপ্তাহের সারির ছোট রূপ: "সোম" আর "১৬" (D-240) */
export function formatDayParts(iso: string, locale: Locale): { weekday: string; day: string } {
  const parts = new Intl.DateTimeFormat(intlLocale(locale), { weekday: "short", day: "numeric", timeZone: TIME_ZONE }).formatToParts(
    new Date(iso)
  );
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? "";
  return { weekday: get("weekday"), day: get("day") };
}

/** আজ থেকে এত দিন পরের সময় */
export function daysFromNow(days: number): string {
  return new Date(Date.now() + days * 86_400_000).toISOString();
}

/** সময়টা এখন থেকে আগে কিনা */
export function isPast(iso: string): boolean {
  return new Date(iso).getTime() < Date.now();
}

/** কয় দিন আগে ঘটেছে (০ = ২৪ ঘণ্টার মধ্যে) */
export function daysAgo(iso: string): number {
  return Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
}

/** "জুন ২০২৬" / "June 2026" — পুরোনো কোর্স কবে শেষ (MC-B05) */
export function formatMonthYear(iso: string, locale: Locale): string {
  return new Intl.DateTimeFormat(intlLocale(locale), { month: "long", year: "numeric", timeZone: TIME_ZONE }).format(
    new Date(iso)
  );
}

/** দিনের কোন ভাগ, বাংলাদেশের সময়ে — Dashboard-এর স্বাগতম (D-B03): ৪–১১ সকাল, ১২–২ দুপুর, ৩–৫ বিকাল, বাকি সন্ধ্যা */
export type DayPart = "morning" | "noon" | "afternoon" | "evening";

export function currentDayPart(): DayPart {
  const hour = Number(
    new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hourCycle: "h23", timeZone: TIME_ZONE }).format(new Date())
  );
  if (hour >= 4 && hour < 12) return "morning";
  if (hour >= 12 && hour < 15) return "noon";
  if (hour >= 15 && hour < 18) return "afternoon";
  return "evening";
}

/** লাইভ ক্লাস/পরীক্ষার দিন: "আজ" / "আগামীকাল" / "শনিবার, ২১ নভেম্বর" (D-B23); `short`-এ শুধু বার (mobile) */
export function formatSessionDay(
  iso: string,
  locale: Locale,
  labels: { today: string; tomorrow: string },
  short = false
): string {
  const days = daysFromToday(iso);
  if (days === 0) return labels.today;
  if (days === 1) return labels.tomorrow;
  if (short) {
    return new Intl.DateTimeFormat(intlLocale(locale), { weekday: "long", timeZone: TIME_ZONE }).format(new Date(iso));
  }
  return formatWeekdayDate(iso, locale);
}

/** "১৮ নভেম্বর" / "November 18" (রেজাল্টের তারিখ) */
export function formatDayMonth(iso: string, locale: Locale): string {
  return new Intl.DateTimeFormat(intlLocale(locale), { day: "numeric", month: "long", timeZone: TIME_ZONE }).format(
    new Date(iso)
  );
}

/** "সকাল ৮:০০ – ৯:০০" (দিনের ভাগ একই হলে একবার) / "8:00 AM – 9:00 AM" */
export function formatClockRange(startIso: string, endIso: string, locale: Locale): string {
  const start = formatClock(startIso, locale);
  const end = formatClock(endIso, locale);
  if (locale !== "bn") return `${start} – ${end}`;
  const [startPeriod] = start.split(" ");
  const [endPeriod, endTime] = end.split(" ");
  return `${start} – ${startPeriod === endPeriod ? endTime : end}`;
}

/** এখনকার সময় (ms); শুধু `await connection()`-এর পরে */
export function currentTime(): number {
  return Date.now();
}

/** বাংলাদেশে এখন কোন সাল (Q-03-এর সালের তালিকা); শুধু `await connection()`-এর পরে */
export function currentYear(): number {
  return Number(new Intl.DateTimeFormat("en", { year: "numeric", timeZone: TIME_ZONE }).format(Date.now()));
}

/** "১ জানুয়ারি ২০২৭" / "January 1, 2027" (নীতিমালার "শেষ হালনাগাদ", P-14–P-16); বাংলায় Intl-এর কমা বাদ (wireframe) */
export function formatFullDate(iso: string, locale: Locale): string {
  const text = new Intl.DateTimeFormat(intlLocale(locale), {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: TIME_ZONE,
  }).format(new Date(iso));
  return locale === "bn" ? text.replace(",", "") : text;
}
