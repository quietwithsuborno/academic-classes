"use server";

import { cookies } from "next/headers";
import { qbMissingFields } from "@/lib/qb-question";
import type { QbEditableQuestion, QbQuestionType } from "@/lib/types";
import { MOCK_QB_SENT_COOKIE, findMockQbEditable, getMockQbSentIds } from "./question-bank";
import { QB_TYPES } from "@/lib/qb-filters";
import { mockCookieOptions } from "./mock-session";
import { getMockStaff, savesDirectly } from "./staff";

// Q-01-এ ফেরত/খসড়া প্রশ্ন পাঠানো (QB-4, mock)। Backend এলে: `PUT /qb/questions/:id` (খসড়া) আর
// `POST /qb/questions/:id/submit` — Super Admin হলে সরাসরি bank-এ, বাকিদের অনুমোদনে (D-246, D-249)।

export type QbSubmitResult = { ok: true; direct: boolean } | { ok: false; missing: string[] };

const TYPES: readonly QbQuestionType[] = QB_TYPES;

/** Browser থেকে আসা data আবার যাচাই (server action বাইরে থেকেও ডাকা যায়) */
function readQuestion(id: string, input: unknown): QbEditableQuestion | null {
  const base = findMockQbEditable(id);
  if (!base || typeof input !== "object" || input === null) return null;
  const value = input as Record<string, unknown>;
  const text = (key: string) => (typeof value[key] === "string" ? (value[key] as string) : "");
  const list = (key: string, length: number) =>
    Array.from({ length }, (_, index) => {
      const item = Array.isArray(value[key]) ? (value[key] as unknown[])[index] : undefined;
      return typeof item === "string" ? item : "";
    });
  const answer = typeof value.answer === "number" && value.answer >= 0 && value.answer < 4 ? value.answer : null;
  if (!TYPES.includes(base.type)) return null;
  return {
    ...base,
    text: text("text"),
    options: base.type === "mcq" ? list("options", 4) : [],
    answer: base.type === "mcq" ? answer : null,
    explanation: text("explanation"),
    parts: base.type === "cq" ? list("parts", 4) : [],
    topicId: text("topicId") || null,
  };
}

/** "আবার পাঠান" / "অনুমোদনের জন্য পাঠান" (Super Admin: "সেভ করুন") */
export async function qbSubmitQuestion(id: string, input: unknown): Promise<QbSubmitResult> {
  const user = await getMockStaff();
  if (!user || typeof id !== "string") return { ok: false, missing: [] };
  const question = readQuestion(id, input);
  if (!question) return { ok: false, missing: [] };
  const missing = qbMissingFields(question);
  if (missing.length > 0) return { ok: false, missing };
  const sent = await getMockQbSentIds();
  sent.add(id);
  (await cookies()).set(MOCK_QB_SENT_COOKIE, [...sent].join(","), mockCookieOptions);
  return { ok: true, direct: savesDirectly(user) };
}

/** "খসড়া রাখুন": mock-এ শুধু হ্যাঁ বলে (লেখা মনে রাখা backend এলে) */
export async function qbKeepDraft(id: string): Promise<boolean> {
  return Boolean(await getMockStaff()) && typeof id === "string" && findMockQbEditable(id) !== null;
}
