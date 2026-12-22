"use server";

import { cookies } from "next/headers";
import { qbRichIsBlank, sanitizeQbRich } from "@/lib/qb-rich";
import { currentTime } from "@/lib/schedule-format";
import {
  MOCK_QB_REVIEW_COOKIE,
  QB_RETURN_REASONS,
  findMockQbBatch,
  findMockQbReviewQuestion,
  getMockQbReviewState,
  type QbReturnReason,
  type QbReviewState,
} from "./question-bank-review";
import { mockCookieOptions } from "./mock-session";
import { getMockStaff, hasQbPermission } from "./staff";

// Q-04 অনুমোদনের কাজ (mock, server action)। Backend-এর পথ `question-bank-review.ts`-এর মাথায়।
// প্রতিটা কাজে আবার দেখা: login আছে, approve permission আছে, id সত্যি আছে আর এখনো বাকি।

export type QbReviewResult = { ok: true } | { ok: false; reason: "permission" | "invalid" | "missing" };

async function approver() {
  const user = await getMockStaff();
  return user && hasQbPermission(user, "approve") ? user : null;
}

async function save(state: QbReviewState) {
  (await cookies()).set(MOCK_QB_REVIEW_COOKIE, JSON.stringify(state), mockCookieOptions);
}

const pending = (state: QbReviewState, id: string) => !state.a.includes(id) && !state.r.some((item) => item.id === id);

/**
 * "অনুমোদন করুন"। `edits` = "নিজে ঠিক করুন" বা নিবিড়ের বদল (লেখার ঘর HTML); mock-এ শুধু যাচাই হয়,
 * backend-এ বদলসহ bank-এ যাবে, অনুমোদনকারীর নামে (কে কী বদলেছেন দেখা যায়)।
 */
export async function qbApproveQuestion(id: unknown, edits: unknown = null): Promise<QbReviewResult> {
  const user = await approver();
  if (!user) return { ok: false, reason: "permission" };
  const seed = typeof id === "string" ? await findMockQbReviewQuestion(id) : null;
  if (typeof id !== "string" || !seed) return { ok: false, reason: "invalid" };
  const state = await getMockQbReviewState();
  if (!pending(state, id)) return { ok: false, reason: "invalid" };
  if (edits !== null) {
    if (typeof edits !== "object") return { ok: false, reason: "invalid" };
    const value = edits as Record<string, unknown>;
    const text = sanitizeQbRich(typeof value.text === "string" ? value.text : "");
    const explanation = sanitizeQbRich(typeof value.explanation === "string" ? value.explanation : "");
    const options = Array.isArray(value.options) ? value.options.slice(0, 6).map((item) => sanitizeQbRich(typeof item === "string" ? item : "")) : [];
    // প্রশ্ন আর উত্তর/ব্যাখ্যা ছাড়া অনুমোদন না; MCQ-এ সব অপশন
    if (qbRichIsBlank(text) || qbRichIsBlank(explanation)) return { ok: false, reason: "missing" };
    if (seed.type === "mcq" && (options.length < seed.options.length || options.some(qbRichIsBlank))) return { ok: false, reason: "missing" };
  }
  await save({ ...state, a: [...state.a, id], ab: { ...state.ab, [id]: [user.id, new Date(currentTime()).toISOString()] } });
  return { ok: true };
}

/** "Editor-কে ফেরত দিন": কারণ (chip) আর কী ঠিক করতে হবে (লেখা বাধ্যতামূলক) */
export async function qbReturnQuestion(id: unknown, why: unknown, note: unknown): Promise<QbReviewResult> {
  const user = await approver();
  if (!user) return { ok: false, reason: "permission" };
  if (typeof id !== "string" || !(await findMockQbReviewQuestion(id))) return { ok: false, reason: "invalid" };
  const text = typeof note === "string" ? note.trim().slice(0, 300) : "";
  if (!text) return { ok: false, reason: "missing" };
  const reasons = Array.isArray(why) ? QB_RETURN_REASONS.filter((reason) => why.includes(reason)) : [];
  const state = await getMockQbReviewState();
  if (!pending(state, id)) return { ok: false, reason: "invalid" };
  const entry = { id, why: reasons as QbReturnReason[], note: text, by: { name: user.name, role: user.role }, at: new Date(currentTime()).toISOString() };
  await save({ ...state, r: [...state.r, entry] });
  return { ok: true };
}

/**
 * AI ব্যাচ: টিক দেওয়া প্রশ্ন অনুমোদন, "এটা বাদ দিন" চাপা প্রশ্ন বাদ; বাকিগুলো (টিক তোলা) অপেক্ষায় থাকে।
 */
export async function qbApproveBatch(batchId: unknown, approve: unknown, drop: unknown): Promise<QbReviewResult> {
  const user = await approver();
  if (!user) return { ok: false, reason: "permission" };
  const batch = typeof batchId === "string" ? await findMockQbBatch(batchId) : null;
  if (!batch) return { ok: false, reason: "invalid" };
  const ids = new Set(batch.items.map((item) => item.id));
  const pick = (value: unknown) => (Array.isArray(value) ? value.filter((id): id is string => typeof id === "string" && ids.has(id)) : []);
  const approved = pick(approve);
  const dropped = pick(drop).filter((id) => !approved.includes(id));
  if (approved.length === 0 && dropped.length === 0) return { ok: false, reason: "missing" };
  const state = await getMockQbReviewState();
  if (state.br.includes(batch.id)) return { ok: false, reason: "invalid" };
  const before = state.b[batch.id] ?? { a: [], d: [] };
  const stamp: [string, string] = [user.id, new Date(currentTime()).toISOString()];
  await save({
    ...state,
    ab: { ...state.ab, ...Object.fromEntries(approved.map((id) => [id, stamp])) },
    b: { ...state.b, [batch.id]: { a: [...new Set([...before.a, ...approved])], d: [...new Set([...before.d, ...dropped])] } },
  });
  return { ok: true };
}

/** "ব্যাচ ফেরত দিন": পুরো ব্যাচ যিনি দিয়েছিলেন তাঁর কাছে (কারণ বাধ্যতামূলক) */
export async function qbReturnBatch(batchId: unknown, note: unknown): Promise<QbReviewResult> {
  const user = await approver();
  if (!user) return { ok: false, reason: "permission" };
  const batch = typeof batchId === "string" ? await findMockQbBatch(batchId) : null;
  if (!batch) return { ok: false, reason: "invalid" };
  if (typeof note !== "string" || !note.trim()) return { ok: false, reason: "missing" };
  const state = await getMockQbReviewState();
  if (state.br.includes(batch.id)) return { ok: false, reason: "invalid" };
  await save({ ...state, br: [...state.br, batch.id] });
  return { ok: true };
}
