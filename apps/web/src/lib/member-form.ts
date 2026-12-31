import { whatsappUrl } from "@/config/site";
import type { Answered } from "./api/staff-call";
import { isValidMobile, normalizeMobile } from "./profile-validation";

export const normalizeEmail = (value: string) => value.trim().toLowerCase();
/** ভুল লেখা ধরতে; আসল যাচাই API-র */
export const isEmail = (value: string) => value.length <= 254 && /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/.test(value);

const ADDRESS_LIMIT = 300;

export type ContactProblem = "phone" | "address";

/** ফোন লাগবেই, ঠিকানা না দিলেও চলে */
export function readContact(phone: string, address: string): { problem: ContactProblem } | { problem: null; contact: { phone: string; address: string | null } } {
  if (!isValidMobile(phone)) return { problem: "phone" };
  if (address.trim().length > ADDRESS_LIMIT) return { problem: "address" };
  return { problem: null, contact: { phone: normalizeMobile(phone), address: address.trim() || null } };
}

/** কেন account বন্ধ বা চালু (API-র মাপ) */
export const isReason = (value: string) => value.trim().length >= 3 && value.trim().length <= 500;

/** ওই নম্বরের chat, লেখা বসানো। নম্বর না থাকলে WhatsApp নিজে জিজ্ঞেস করে কাকে। */
export const whatsappMessageUrl = (phone: string | null, text: string) =>
  `${whatsappUrl(phone ? `88${phone}` : "")}?text=${encodeURIComponent(text)}`;

/** Page খোলার পরে আরেকজন Super Admin কিছু বদলেছেন: আবার চাপলেও হবে না */
const changedMeanwhile = ["NOT_FOUND", "COURSE_STATE", "INVITATION_EXISTS"];

/** কাজ না হলে `Admin.results`-এর কোন লেখা */
export function resultOf(answer: Extract<Answered<unknown>, { ok: false }>): "offline" | "loggedOut" | "conflict" | "failed" {
  if (!answer.reached) return "offline";
  if (answer.code && changedMeanwhile.includes(answer.code)) return "conflict";
  return answer.code === "UNAUTHENTICATED" || answer.code === "SESSION_REVOKED" ? "loggedOut" : "failed";
}
