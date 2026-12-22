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
import { cookies } from "next/headers";
import { MOCK_QB_BANK_COOKIE } from "./question-bank";
import { getMockQbEnabledCustomTypes } from "./question-bank-catalog";
import { qbRichToPlain } from "./question-bank-added";
import { QB_ADDED_MAX, QB_BOARDS, canEditQbQuestion, getMockQbBank, getMockQbBankChanges, type QbAddedRecord } from "./question-bank-list";
import { mockCookieOptions } from "./mock-session";
import { getMockStaff, hasQbPermission, savesDirectly, getMockQbCatalogForStaff } from "./staff";

// Q-03 হাতে লিখুনের সেভ (Q3-1, mock)। Backend এলে:
//   খসড়া → `PUT /qb/drafts/:id` (লেখা চলাকালীন মনে রাখা)
//   পাঠান → `POST /qb/questions` (নতুন) বা `PUT /qb/questions/:id` (বদল): Super Admin হলে সরাসরি bank-এ,
//           বাকিদের অনুমোদনে (Q-04); অনুমোদিত প্রশ্ন Editor/Teacher বদলালে আবার অনুমোদন, ততক্ষণ পুরোনোটা চলে (D-245)।
// Mock-এ অনুমোদনে পাঠানো লেখা জমা হয় না (cookie-তে জায়গা কম, ছবি/সমীকরণ এলে আরও বড়): শুধু যাচাই আর ফলাফল ফেরত।
// Super Admin-এর সরাসরি সেভ ছোট করে bank-এর cookie-তে (`added`), যাতে Q-02-এ দেখায়।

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
  const catalog = await getMockQbCatalogForStaff();
  const classId = catalog.classes.some((item) => item.id === text("classId")) ? text("classId") : "";
  const subject = catalog.subjects.find((item) => item.id === text("subjectId") && item.classId === classId);
  const chapter = subject?.chapters.find((item) => item.id === text("chapterId"));
  const topic = chapter?.topics.find((item) => item.id === text("topicId"));
  const year = Number(text("year"));
  const difficulty = text("difficulty") as QbDifficulty;

  const blank = emptyQbWriteForm(type);
  // নিজের বানানো ধরন: চালু থাকলে, আর লেখা সংক্ষিপ্তের মতো
  const customType = type === "short" && (await getMockQbEnabledCustomTypes()).some((item) => item.id === text("customType")) ? text("customType") : "";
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
    customType,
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
  if (savesDirectly(user)) {
    await saveToBank(form, editing?.id ?? null, user.id);
    return { ok: true, kind: "bank" };
  }
  // Q-02-এর নোটের মতো একই নিয়ম (D-245): Editor/Teacher অনুমোদিত প্রশ্ন বদলালে আবার অনুমোদন
  const approved = editing?.status === "approved" || editing?.status === "reported";
  const recheck = approved && (user.role === "editor" || user.role === "teacher");
  return { ok: true, kind: recheck ? "reapproval" : "approval" };
}

/** Super Admin-এর সেভ: Q-02-এর bank-এ (সাধারণ লেখা, ছোট করে; cookie-তে শেষের কয়েকটা) */
async function saveToBank(form: QbWriteForm, editId: string | null, by: string) {
  if (!form.topicId) return;
  const plain = (html: string, max: number) => qbRichToPlain(html).slice(0, max);
  const changes = await getMockQbBankChanges();
  const record: QbAddedRecord = {
    id: editId ?? `bw_${crypto.randomUUID().slice(0, 8)}`,
    ty: form.type,
    ...(form.customType ? { ct: form.customType } : {}),
    tx: plain(form.text, 300),
    op: form.type === "mcq" || form.type === "multi" ? form.options.map((option) => plain(option, 120)) : [],
    an: form.type === "mcq" || form.type === "multi" || form.type === "trueFalse" ? form.answer : null,
    ex: plain([form.explanation, ...(form.type === "math" ? form.steps : [])].join(" "), 300),
    pt: form.type === "cq" ? form.parts.map((part) => plain(part.text, 160)) : [],
    t: form.topicId,
    bd: form.board || null,
    yr: form.year ? Number(form.year) : null,
    df: (form.difficulty || "medium") as QbDifficulty,
    by,
    at: new Date(currentTime()).toISOString(),
  };
  const added = [...changes.added.filter((item) => item.id !== record.id), record].slice(-QB_ADDED_MAX);
  (await cookies()).set(MOCK_QB_BANK_COOKIE, JSON.stringify({ ...changes, added }), mockCookieOptions);
}
