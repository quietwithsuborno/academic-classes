"use server";

import { cookies } from "next/headers";
import { mistakesSettings, questionReportSettings } from "@/config/site";
import { getCurrentLocale } from "@/lib/current-locale";
import { localize } from "@/lib/localized";
import type { QuestionReportReason } from "@/lib/types";
import { getMockAccount } from "./auth";
import { getMockMistakeAnswer, getMockReportedQuestions } from "./mistakes";
import { mockCookieOptions } from "./mock-session";
import { MOCK_FIXED_MISTAKES_COOKIE, MOCK_REPORTS_COOKIE, parseFixedMistakes, serializeFixedMistakes, serializeReports } from "./study-state";

export type RetryResult = { status: "correct" | "shown"; answer: number; explanation: string | null } | { status: "wrong" | "gone" };

/**
 * ভুলের খাতার প্রশ্ন আবার (D-19)। ঠিক হলে খাতা থেকে সরে, সাথে ব্যাখ্যা; ভুল হলে সঠিক উত্তর বলে না, যাতে আবার চেষ্টা করা
 * যায়। `option` null = "উত্তর দেখো": উত্তর দেখায়, প্রশ্ন খাতায় থাকে।
 */
export async function mockRetryMistake(id: string, option: number | null): Promise<RetryResult> {
  const found = await getMockMistakeAnswer(id);
  if (!found) return { status: "gone" };
  if (option !== null && option !== found.answer) return { status: "wrong" };
  const explanation = mistakesSettings.showExplanation && found.explanation ? localize(found.explanation, await getCurrentLocale()) : null;
  if (option === null) return { status: "shown", answer: found.answer, explanation };
  const store = await cookies();
  const fixed = parseFixedMistakes(store.get(MOCK_FIXED_MISTAKES_COOKIE)?.value);
  fixed.delete(id);
  fixed.set(id, Date.now());
  store.set(MOCK_FIXED_MISTAKES_COOKIE, serializeFixedMistakes(fixed), mockCookieOptions);
  return { status: "correct", answer: found.answer, explanation };
}

const REASONS: QuestionReportReason[] = ["answer", "question", "explanation", "other"];

/** প্রশ্নে ভুল জানানো (FR-QB-19)। Mock-এ কারণ আর লেখা কোথাও যায় না, শুধু "জানিয়েছ" মনে থাকে। Backend এলে `POST /questions/:id/reports`। */
export async function mockReportQuestion(questionId: string, reason: QuestionReportReason, note: string): Promise<{ ok: boolean }> {
  if (!(await getMockAccount())) return { ok: false };
  if (!/^[\w-]{1,60}$/.test(questionId) || !REASONS.includes(reason) || [...note].length > questionReportSettings.noteMaxLength) return { ok: false };
  const reports = await getMockReportedQuestions();
  reports.add(questionId);
  (await cookies()).set(MOCK_REPORTS_COOKIE, serializeReports(reports), mockCookieOptions);
  return { ok: true };
}
