import { qbAiSettings } from "@/config/site";
import type { QbAiSource } from "@/lib/types";

// Q-06 AI দিয়ে প্রশ্ন যোগের হিসাব (server আর client দুজনেই পড়ে, তাই `next/headers` নেই)।
// সীমা: AI provider-এর subscription-এর মাসিক সীমার % (টাকা না, D-251)। "তাড়া নেই" = batch-এ পড়া, প্রায় অর্ধেক;
// "এখনই" = সাথে সাথে, দ্বিগুণ। Mock-এ এক পাতা = `percentPerPage`; backend এলে provider-এর হিসাব থেকে।

/** এতগুলো পাতা পড়াতে এ মাসের সীমার প্রায় কত % লাগবে */
export function qbAiPercent(pages: number, urgent: boolean): number {
  return Math.max(0, pages) * qbAiSettings.percentPerPage * (urgent ? 2 : 0.5);
}

/** দেখানোর জন্য গোল করা: ১%-এর কম হলেও "প্রায় ১%" (০ না) */
export function qbAiPercentShown(percent: number): number {
  return percent <= 0 ? 0 : Math.max(1, Math.round(percent));
}

/**
 * Mock: কোন পাতা AI পড়তে পারবে না (wireframe Q06-Unread: ৬ পাতার ৪ নম্বরটা ঝাপসা, শেষটায় প্রশ্ন নেই)।
 * ছবি দিলে মানুষ নিজে বেছে দেয়, তাই সেখানে না। Backend এলে AI-এর আসল উত্তর থেকে।
 */
export function qbAiUnreadReason(index: number, pages: number, source: QbAiSource, noUnread = false): "blurry" | "noQuestions" | null {
  if (noUnread || source === "images") return null;
  if (pages >= 4 && index === 3) return "blurry";
  if (pages >= 6 && index === pages - 1) return "noQuestions";
  return null;
}

/** Mock: শুরুর পর থেকে কত পাতা পড়া হলো (এক পাতা `mockSecondsPerPage` সেকেন্ড, "এখনই"-তে অর্ধেক) */
export function qbAiPagesRead(startedAt: string, pages: number, urgent: boolean, now: number): number {
  const seconds = qbAiSettings.mockSecondsPerPage * (urgent ? 0.5 : 1);
  const elapsed = (now - Date.parse(startedAt)) / 1000;
  return Math.min(pages, Math.max(0, Math.floor(elapsed / seconds)));
}

const BANGLA_DIGITS = "০১২৩৪৫৬৭৮৯";

/** ঘরে লেখা সংখ্যা (বাংলা বা ইংরেজি অঙ্ক) → number; না হলে null */
export function qbParseNumber(text: string): number | null {
  const ascii = text.trim().replace(/[০-৯]/g, (digit) => String(BANGLA_DIGITS.indexOf(digit)));
  if (!/^\d{1,5}$/.test(ascii)) return null;
  return Number.parseInt(ascii, 10);
}
