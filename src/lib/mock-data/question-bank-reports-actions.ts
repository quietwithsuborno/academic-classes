"use server";

import { cookies } from "next/headers";
import { qbRichIsBlank, sanitizeQbRich } from "@/lib/qb-rich";
import { currentTime } from "@/lib/schedule-format";
import type { QbReviewContent, QbReviewField } from "@/lib/types";
import { mockCookieOptions } from "./mock-session";
import {
  MOCK_QB_REPORTS_COOKIE,
  findMockQbReportSeed,
  getMockQbReports,
  getMockQbReportsState,
  mockQbReportOriginal,
  mockQbReportOwners,
  type QbReportsState,
} from "./question-bank-reports";
import { getMockStaff, hasQbPermission, savesDirectly } from "./staff";

// Q-05-এর কাজ (mock, server action)। Backend-এর পথ `question-bank-reports.ts`-এর মাথায়।
// প্রতিটা কাজে আবার দেখা: login আর `reports` permission আছে, প্রশ্নটা সত্যি আছে আর এখনো ঠিক করা বাকি।

export type QbReportResult = { ok: true } | { ok: false; reason: "permission" | "invalid" | "missing" | "unchanged" };

async function staff() {
  const user = await getMockStaff();
  return user && hasQbPermission(user, "reports") ? user : null;
}

async function save(state: QbReportsState) {
  (await cookies()).set(MOCK_QB_REPORTS_COOKIE, JSON.stringify(state), mockCookieOptions);
}

/** এখনো বাকি কিনা (cookie-র seed + Q-04-এর ফেরত মিলিয়ে) */
async function stillOpen(id: string) {
  const item = (await getMockQbReports()).find((entry) => entry.id === id);
  return item ? !item.resolution : false;
}

/** "ঠিক করার দায়িত্ব" বদলানো */
export async function qbSetReportOwner(id: unknown, ownerId: unknown): Promise<QbReportResult> {
  const user = await staff();
  if (!user) return { ok: false, reason: "permission" };
  const item = typeof id === "string" ? findMockQbReportSeed(id) : null;
  if (!item || typeof ownerId !== "string" || !mockQbReportOwners(item.addedBy).some((owner) => owner.id === ownerId)) return { ok: false, reason: "invalid" };
  if (!(await stillOpen(item.id))) return { ok: false, reason: "invalid" };
  const state = await getMockQbReportsState();
  await save({ ...state, [item.id]: { ...state[item.id], o: ownerId === item.addedBy.id ? undefined : ownerId } });
  return { ok: true };
}

/** "ভুল নেই": কারণ বাধ্যতামূলক; যারা জানিয়েছে তারা এটা দেখে (backend-এ notification), সারি "ঠিক হয়েছে"-তে */
export async function qbReportNoError(id: unknown, note: unknown): Promise<QbReportResult> {
  const user = await staff();
  if (!user) return { ok: false, reason: "permission" };
  const item = typeof id === "string" ? findMockQbReportSeed(id) : null;
  if (!item) return { ok: false, reason: "invalid" };
  const text = typeof note === "string" ? note.trim().slice(0, 300) : "";
  if (!text) return { ok: false, reason: "missing" };
  if (!(await stillOpen(item.id))) return { ok: false, reason: "invalid" };
  const state = await getMockQbReportsState();
  const at = new Date(currentTime()).toISOString();
  await save({ ...state, [item.id]: { ...state[item.id], s: { k: "no", by: user.id, at, note: text } } });
  return { ok: true };
}

/**
 * "ঠিক করে রাখুন": প্রশ্ন, অপশন/সঠিক উত্তর, উত্তর বা ব্যাখ্যা (লেখার ঘরের HTML)।
 * Super Admin হলে সরাসরি; বাকিদের বদল Q-04-এ অনুমোদনে যায় (id `rf_…`), ততক্ষণ আগেরটা চলে (D-245)।
 * `notify` = "যারা জানিয়েছে, তাদের জানান" টিক।
 */
export async function qbReportFix(id: unknown, edits: unknown, notify: unknown): Promise<QbReportResult> {
  const user = await staff();
  if (!user) return { ok: false, reason: "permission" };
  const item = typeof id === "string" ? findMockQbReportSeed(id) : null;
  if (!item || !edits || typeof edits !== "object") return { ok: false, reason: "invalid" };
  const value = edits as Record<string, unknown>;
  const mcq = item.type === "mcq";
  const text = sanitizeQbRich(typeof value.text === "string" ? value.text : "");
  const explanation = sanitizeQbRich(typeof value.explanation === "string" ? value.explanation : "");
  const options = mcq && Array.isArray(value.options) ? value.options.slice(0, item.options.length).map((entry) => sanitizeQbRich(typeof entry === "string" ? entry : "")) : [];
  const answer = mcq && typeof value.answer === "number" && Number.isInteger(value.answer) && value.answer >= 0 && value.answer < item.options.length ? value.answer : null;
  if (qbRichIsBlank(text) || qbRichIsBlank(explanation)) return { ok: false, reason: "missing" };
  if (mcq && (options.length < item.options.length || options.some(qbRichIsBlank) || answer === null)) return { ok: false, reason: "missing" };

  const before = mockQbReportOriginal(item.id)!;
  const next: QbReviewContent = { text, options, answer, explanation, parts: [] };
  const changed: QbReviewField[] = [];
  if (next.text !== before.text) changed.push("text");
  if (mcq && next.options.some((option, index) => option !== before.options[index])) changed.push("options");
  if (mcq && next.answer !== before.answer) changed.push("answer");
  if (next.explanation !== before.explanation) changed.push("explanation");
  if (changed.length === 0) return { ok: false, reason: "unchanged" };
  if (!(await stillOpen(item.id))) return { ok: false, reason: "invalid" };

  const state = await getMockQbReportsState();
  const now = currentTime();
  const rid = savesDirectly(user) ? undefined : `rf_${item.id}_${now.toString(36)}`;
  await save({
    ...state,
    [item.id]: { ...state[item.id], s: { k: "fix", by: user.id, at: new Date(now).toISOString(), n: notify === true, c: next, ch: changed, rid } },
  });
  return { ok: true };
}
