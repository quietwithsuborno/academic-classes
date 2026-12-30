// C-03 ম্যানুয়াল পেমেন্টের তথ্য যাচাই (PU-B09): client-এ সাথে সাথে, server action-এ আবার।
// বাংলা ও English দুই অঙ্কই চলে; সেভ হয় English অঙ্কে।

import type { ManualProofKind } from "./types";
import { normalizeMobile, toEnglishDigits } from "./profile-validation";

export type ManualProofError = "transactionId" | "sender" | "lastDigits";

export const MANUAL_PROOF_KINDS: ManualProofKind[] = ["transactionId", "sender", "lastDigits"];

export function isManualProofKind(value: unknown): value is ManualProofKind {
  return typeof value === "string" && (MANUAL_PROOF_KINDS as string[]).includes(value);
}

/** ঠিক থাকলে সেভের রূপ, ভুল হলে null */
export function normalizeManualProof(kind: ManualProofKind, raw: string): string | null {
  const value = toEnglishDigits(raw).trim();
  if (kind === "transactionId") {
    // লম্বা কত হয় তা কোনো provider বলে না, তাই শুধু খুব ছোটটা আটকানো (আধা লেখা বা ভুল ঘর)
    const id = value.replace(/\s/g, "").toUpperCase();
    return /^[A-Z0-9]{6,64}$/.test(id) ? id : null;
  }
  if (kind === "sender") {
    const mobile = normalizeMobile(value);
    return /^01[3-9]\d{8}$/.test(mobile) ? mobile : null;
  }
  const digits = value.replace(/\s/g, "");
  return /^\d{3,4}$/.test(digits) ? digits : null;
}
