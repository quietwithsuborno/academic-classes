"use server";

import { getLocale } from "next-intl/server";
import { defaultLocale, isLocale, type Locale } from "@/i18n/config";
import { qbWriteSettings } from "@/config/site";
import { QB_DIFFICULTIES, QB_TYPES } from "@/lib/qb-filters";
import { qbRichIsBlank, sanitizeQbRich } from "@/lib/qb-rich";
import { emptyQbWriteForm, qbWriteMissing, type QbWriteForm, type QbWriteMissing } from "@/lib/qb-write";
import { currentTime, formatClock, formatFullDate } from "@/lib/schedule-format";
import { qbSimilarity } from "@/lib/qb-similar";
import type { QbBankQuestion, QbDifficulty, QbQuestionType, QbStatus, StaffRole } from "@/lib/types";
import { getMockQbCatalog } from "./question-bank";
import { QB_BOARDS, canEditQbQuestion, getMockQbBank } from "./question-bank-list";
import { getMockStaff, hasQbPermission, savesDirectly } from "./staff";

// Q-03 হাতে লিখুনের সেভ (Q3-1, mock)। Backend এলে:
//   খসড়া → `PUT /qb/drafts/:id` (লেখা চলাকালীন মনে রাখা)
//   পাঠান → `POST /qb/questions` (নতুন) বা `PUT /qb/questions/:id` (বদল): Super Admin হলে সরাসরি bank-এ,
//           বাকিদের অনুমোদনে (Q-04); অনুমোদিত প্রশ্ন Editor/Teacher বদলালে আবার অনুমোদন, ততক্ষণ পুরোনোটা চলে (D-245)।
// Mock-এ লেখা কোথাও জমা হয় না (cookie-তে জায়গা কম, ছবি/সমীকরণ এলে আরও বড়): শুধু যাচাই আর ফলাফল ফেরত।

export type QbWriteResult =
  | { ok: true; kind: "draft"; savedText: string }
  | { ok: true; kind: "bank" | "approval" | "reapproval" }
  | { ok: false; reason: "invalid" | "permission" }
  | { ok: false; reason: "missing"; missing: QbWriteMissing[] }
  | { ok: false; reason: "similar"; similar: QbSimilarQuestion };

/** প্রশ্নব্যাংকে প্রায় একই রকম যে প্রশ্ন পাওয়া গেল (Q3-6, wireframe Q03-Duplicate) */
export type QbSimilarQuestion = {
  id: string;
  status: QbStatus;
  /** প্রশ্ন, লেখার ঘরের মতো ছোট HTML */
  text: string;
  /** অপশনের ধরনে সঠিক অপশনের index (অক্ষর browser বসায়); না হলে null */
  answerIndex: number | null;
  /** সঠিক অপশনের লেখা, বা ছোট ধরনে উত্তর/ব্যাখ্যা (HTML); না থাকলে "" */
  answer: string;
  by: string;
  role: StaffRole;
  /** "১২ ডিসেম্বর ২০২৬" */
  date: string;
  /** মিল, ০–১ */
  score: number;
};

const escapeHtml = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** প্রশ্নব্যাংকে সবচেয়ে কাছের প্রশ্ন, মিল সীমার বেশি হলে (বদলের সময় নিজেকে বাদ দিয়ে) */
async function findSimilar(form: QbWriteForm, skipId: string | null, locale: Locale): Promise<QbSimilarQuestion | null> {
  let best: { question: QbBankQuestion; score: number } | null = null;
  for (const question of await getMockQbBank()) {
    if (question.id === skipId) continue;
    const score = qbSimilarity(form.text, escapeHtml(question.text));
    if (score >= qbWriteSettings.duplicateThreshold && (!best || score > best.score)) best = { question, score };
  }
  if (!best) return null;
  const { question, score } = best;
  const hasOption = question.answer !== null && question.options[question.answer] !== undefined;
  return {
    id: question.id,
    status: question.status,
    text: escapeHtml(question.text),
    answerIndex: hasOption ? question.answer : null,
    answer: escapeHtml(hasOption ? question.options[question.answer!] : question.explanation),
    by: question.addedBy.name,
    role: question.addedBy.role,
    date: formatFullDate(question.addedAt, locale),
    score: Math.round(score * 100) / 100,
  };
}

/** Browser থেকে আসা ফর্ম আবার পড়া (server action বাইরে থেকেও ডাকা যায়) */
async function readForm(input: unknown): Promise<QbWriteForm | null> {
  if (typeof input !== "object" || input === null) return null;
  const value = input as Record<string, unknown>;
  const text = (key: string, max = 20_000) => (typeof value[key] === "string" ? (value[key] as string).slice(0, max) : "");
  // লেখার ঘর HTML: শুধু অনুমোদিত tag রেখে (Q3-3)
  const str = (item: unknown, max = 5_000) => (typeof item === "string" ? sanitizeQbRich(item, max) : "");
  const list = (from: unknown, min: number, max: number) => {
    const items = Array.isArray(from) ? from.slice(0, max).map((item) => str(item)) : [];
    while (items.length < min) items.push("");
    return items;
  };
  const record = (item: unknown) => (typeof item === "object" && item !== null ? (item as Record<string, unknown>) : {});
  const pick = (item: unknown, length: number) =>
    typeof item === "number" && Number.isInteger(item) && item >= 0 && item < length ? item : null;
  const s = qbWriteSettings;
  const type = text("type") as QbQuestionType;
  if (!QB_TYPES.includes(type)) return null;

  // "কোথায় থাকবে": catalog-এ আছে আর একটা আরেকটার ভেতরে কিনা (ভুল জোড়া হলে খালি ধরা হয়)
  const catalog = await getMockQbCatalog();
  const classId = catalog.classes.some((item) => item.id === text("classId")) ? text("classId") : "";
  const subject = catalog.subjects.find((item) => item.id === text("subjectId") && item.classId === classId);
  const chapter = subject?.chapters.find((item) => item.id === text("chapterId"));
  const topic = chapter?.topics.find((item) => item.id === text("topicId"));
  const year = Number(text("year"));
  const difficulty = text("difficulty") as QbDifficulty;

  const blank = emptyQbWriteForm(type);
  const options = list(value.options, 2, s.maxOptions);
  const parts = blank.parts.map((part, index) => {
    const raw = record(Array.isArray(value.parts) ? value.parts[index] : undefined);
    return { text: str(raw.text), marks: typeof raw.marks === "string" ? raw.marks.slice(0, 4) : "", sample: str(raw.sample, 20_000) };
  });
  const items = (Array.isArray(value.items) ? value.items.slice(0, s.maxSharedItems) : []).map((entry) => {
    const raw = record(entry);
    const itemOptions = list(raw.options, 4, 4);
    return { text: str(raw.text), options: itemOptions, answer: pick(raw.answer, itemOptions.length) };
  });

  return {
    ...blank,
    text: sanitizeQbRich(text("text")),
    options,
    // সত্য/মিথ্যায় ০ বা ১; অপশনের ধরনে অপশনের ভেতরে
    answer: pick(value.answer, type === "trueFalse" ? 2 : options.length),
    statements: list(value.statements, 2, s.maxStatements),
    items,
    parts,
    steps: list(value.steps, 1, s.maxSteps),
    explanation: sanitizeQbRich(text("explanation")),
    // নিবিড়ের লেখা সমাধানের চিহ্ন: ঘরে কিছু থাকলেই
    aiSolution: value.aiSolution === true && !qbRichIsBlank(sanitizeQbRich(text("explanation"))),
    classId,
    subjectId: subject?.id ?? "",
    chapterId: chapter?.id ?? "",
    topicId: topic?.id ?? "",
    board: QB_BOARDS.some((item) => item.id === text("board")) ? text("board") : "",
    year: Number.isInteger(year) && year >= 1990 && year <= 2100 ? String(year) : "",
    difficulty: QB_DIFFICULTIES.includes(difficulty) ? difficulty : "",
  };
}

/**
 * "খসড়া রাখুন" (`intent: "draft"`) আর "অনুমোদনের জন্য পাঠান" / Super Admin-এর "সেভ করুন" (`"submit"`)।
 * `editId` থাকলে Q-02 থেকে খোলা প্রশ্নের বদল (বদলানোর অধিকার আবার দেখা হয়)।
 * পাঠানোর সময় প্রশ্নব্যাংকে প্রায় একই লেখা থাকলে `similar` ফেরত (Q3-6); "আলাদা প্রশ্ন, তবুও পাঠান" চাপলে
 * `allowSimilar: true` দিয়ে আবার ডাকা হয়। Backend-এ এই অনুমতি অনুমোদনকারীর কাছে প্রশ্নের সাথে দেখাবে।
 */
export async function qbWriteSave(input: unknown, intent: unknown, editId: unknown, allowSimilar: unknown = false): Promise<QbWriteResult> {
  const user = await getMockStaff();
  if (!user || (intent !== "draft" && intent !== "submit")) return { ok: false, reason: "invalid" };
  if (!hasQbPermission(user, "addQuestion")) return { ok: false, reason: "permission" };
  const form = await readForm(input);
  if (!form) return { ok: false, reason: "invalid" };

  let editing = null;
  if (editId !== null) {
    if (typeof editId !== "string") return { ok: false, reason: "invalid" };
    editing = (await getMockQbBank()).find((question) => question.id === editId);
    if (!editing) return { ok: false, reason: "invalid" };
    if (!canEditQbQuestion(user, editing)) return { ok: false, reason: "permission" };
  }

  const rawLocale = await getLocale();
  const locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  if (intent === "draft") {
    return { ok: true, kind: "draft", savedText: formatClock(new Date(currentTime()).toISOString(), locale) };
  }

  const missing = qbWriteMissing(form);
  if (missing.length > 0) return { ok: false, reason: "missing", missing };
  if (allowSimilar !== true) {
    const similar = await findSimilar(form, editing?.id ?? null, locale);
    if (similar) return { ok: false, reason: "similar", similar };
  }
  if (savesDirectly(user)) return { ok: true, kind: "bank" };
  // Q-02-এর নোটের মতো একই নিয়ম (D-245): Editor/Teacher অনুমোদিত প্রশ্ন বদলালে আবার অনুমোদন
  const approved = editing?.status === "approved" || editing?.status === "reported";
  const recheck = approved && (user.role === "editor" || user.role === "teacher");
  return { ok: true, kind: recheck ? "reapproval" : "approval" };
}
