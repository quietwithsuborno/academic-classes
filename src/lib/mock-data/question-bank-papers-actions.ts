"use server";

import { cookies } from "next/headers";
import { qbBuildPaper, qbPaperMinutes, QB_DIFFICULTIES } from "@/lib/qb-paper";
import { currentTime, dayKey } from "@/lib/schedule-format";
import type { QbExamResultWhen, QbOnlineExam, QbPaperRules, QbPaperSection, QbPaperTypeRule, QbQuestionType } from "@/lib/types";
import { qbPaperSettings } from "@/config/site";
import { mockCookieOptions } from "./mock-session";
import { getMockQbCatalog } from "./question-bank";
import { MOCK_QB_PAPERS_COOKIE, QB_EXAM_BATCHES, getMockQbPaperPool, mockQbMyExamQuestionIds, mockQbPaperState } from "./question-bank-papers";
import { getMockStaff, hasQbPermission } from "./staff";

// Q-07-এর কাজ (mock, server action)। Backend-এর পথ `question-bank-papers.ts`-এর মাথায়।
// প্রতিটা কাজে আবার দেখা: login আর `papers` permission, নিয়ম ঠিক আছে, প্রশ্নগুলো সত্যি bank-এ আছে।

export type QbPaperResult =
  | { ok: true }
  | { ok: false; reason: "permission" | "invalid" | "missing" }
  | { ok: false; reason: "short"; short: { type: QbQuestionType; need: number; have: number }[] };

async function staff() {
  const user = await getMockStaff();
  return user && hasQbPermission(user, "papers") ? user : null;
}

const isObject = (value: unknown): value is Record<string, unknown> => !!value && typeof value === "object" && !Array.isArray(value);
const isInt = (value: unknown, min: number, max: number): value is number => Number.isInteger(value) && (value as number) >= min && (value as number) <= max;
const TYPES = qbPaperSettings.addableTypes as readonly string[];

/** ব্যবহারকারীর পাঠানো নিয়ম যাচাই (বিষয়-অধ্যায় catalog-এ আছে, সংখ্যা সীমার ভেতরে) */
async function readRules(value: unknown): Promise<QbPaperRules | null> {
  if (!isObject(value)) return null;
  const catalog = await getMockQbCatalog();
  const subject = catalog.subjects.find((item) => item.id === value.subjectId);
  if (!subject || subject.classId !== value.classId) return null;
  const chapterIds = Array.isArray(value.chapterIds) ? value.chapterIds.filter((id): id is string => typeof id === "string") : [];
  const known = new Set(subject.chapters.map((chapter) => chapter.id));
  if (chapterIds.length === 0 || chapterIds.some((id) => !known.has(id))) return null;
  const chosen = subject.chapters.filter((chapter) => chapterIds.includes(chapter.id));
  const knownTopics = new Set(chosen.flatMap((chapter) => chapter.topics.map((topic) => topic.id)));
  const topicIds = Array.isArray(value.topicIds) ? value.topicIds.filter((id): id is string => typeof id === "string" && knownTopics.has(id)) : [];
  if (!Array.isArray(value.types) || value.types.length === 0 || value.types.length > TYPES.length) return null;
  const types: QbPaperTypeRule[] = [];
  for (const rule of value.types) {
    if (!isObject(rule) || typeof rule.type !== "string" || !TYPES.includes(rule.type)) return null;
    if (types.some((item) => item.type === rule.type)) return null;
    if (!isInt(rule.count, 1, 100) || typeof rule.marks !== "number" || !(rule.marks > 0 && rule.marks <= 100)) return null;
    const answer = rule.type === "cq" && isInt(rule.answer, 1, rule.count) ? rule.answer : null;
    types.push({ type: rule.type as QbQuestionType, count: rule.count, marks: rule.marks, answer });
  }
  const mix = isObject(value.mix) ? value.mix : {};
  if (!QB_DIFFICULTIES.every((level) => isInt(mix[level], 0, 100))) return null;
  if ((mix.easy as number) + (mix.medium as number) + (mix.hard as number) !== 100) return null;
  return {
    classId: subject.classId,
    subjectId: subject.id,
    chapterIds: chosen.map((chapter) => chapter.id),
    topicIds,
    types,
    mix: { easy: mix.easy as number, medium: mix.medium as number, hard: mix.hard as number },
    skipMine: value.skipMine === true,
    boardFirst: value.boardFirst === true,
    eachTopic: value.eachTopic === true,
  };
}

/** নিয়ম থেকে প্রশ্নপত্র বানানো ("প্রশ্নপত্র বানান"); আগেরটার জায়গায় */
export async function qbCreatePaper(rawRules: unknown, rawTitle: unknown): Promise<QbPaperResult> {
  const user = await staff();
  if (!user) return { ok: false, reason: "permission" };
  const rules = await readRules(rawRules);
  const title = typeof rawTitle === "string" ? rawTitle.trim().slice(0, 120) : "";
  if (!rules || !title) return { ok: false, reason: "invalid" };
  const { entry, save } = await mockQbPaperState(user);
  const built = qbBuildPaper(rules, await getMockQbPaperPool(), mockQbMyExamQuestionIds(entry), currentTime() % 1_000_000);
  if (!built.ok) return { ok: false, reason: "short", short: built.short };
  const paper = { title, rules, sections: built.sections, answerKey: qbPaperSettings.showAnswerKey, sets: false, exam: null };
  (await cookies()).set(MOCK_QB_PAPERS_COOKIE, save({ ...entry, paper }), mockCookieOptions);
  return { ok: true };
}

/** প্রশ্নপত্রের বদল (ক্রম, বদলে দিন, বাদ, আবার বাছা, টিক) — প্রতিটা বদলের পরে পুরো অংশগুলো */
export async function qbSavePaper(rawSections: unknown, answerKey: unknown, sets: unknown): Promise<QbPaperResult> {
  const user = await staff();
  if (!user) return { ok: false, reason: "permission" };
  const { entry, save } = await mockQbPaperState(user);
  const paper = entry.paper;
  if (!paper) return { ok: false, reason: "missing" };
  if (!Array.isArray(rawSections) || rawSections.length !== paper.sections.length) return { ok: false, reason: "invalid" };
  const pool = new Map((await getMockQbPaperPool()).map((question) => [question.id, question]));
  const sections: QbPaperSection[] = [];
  for (const [index, raw] of rawSections.entries()) {
    const before = paper.sections[index];
    if (!isObject(raw) || !Array.isArray(raw.ids) || !Array.isArray(raw.replaced)) return { ok: false, reason: "invalid" };
    const ids = raw.ids.filter((id): id is string => typeof id === "string");
    // একই ধরনের প্রশ্ন, bank-এ আছে, একবারই; সংখ্যা আগের চেয়ে বেশি না (বাদ দেওয়া যায়, যোগ হয় নিয়ম বদলে)
    const valid =
      ids.length === raw.ids.length &&
      new Set(ids).size === ids.length &&
      ids.length <= before.ids.length + paperGrowth(paper.rules.types, before) &&
      ids.every((id) => pool.get(id)?.type === before.type);
    if (!valid) return { ok: false, reason: "invalid" };
    const replaced = raw.replaced.filter((id): id is string => typeof id === "string" && ids.includes(id));
    const answer = before.answer === null ? null : Math.min(before.answer, ids.length);
    sections.push({ ...before, ids, replaced, answer });
  }
  const next = { ...paper, sections, answerKey: answerKey === true, sets: sets === true };
  (await cookies()).set(MOCK_QB_PAPERS_COOKIE, save({ ...entry, paper: next }), mockCookieOptions);
  return { ok: true };
}

/** নিয়মে যত চাওয়া তার বেশি না (বাদ দেওয়ার পর আবার বাছলে নিয়মের সংখ্যা পর্যন্ত ফেরে) */
function paperGrowth(types: QbPaperTypeRule[], section: QbPaperSection) {
  const rule = types.find((item) => item.type === section.type);
  return Math.max(0, (rule?.count ?? section.ids.length) - section.ids.length);
}

const RESULTS: readonly QbExamResultWhen[] = ["instant", "afterEnd", "manual"];

/** অনলাইন পরীক্ষা: খসড়া রাখা বা প্রকাশ (প্রকাশে প্রশ্নপত্রের কপি; তারিখ আজ বা পরে) */
export async function qbSaveExam(raw: unknown, publish: unknown): Promise<QbPaperResult> {
  const user = await staff();
  if (!user) return { ok: false, reason: "permission" };
  const { entry, save } = await mockQbPaperState(user);
  const paper = entry.paper;
  if (!paper) return { ok: false, reason: "missing" };
  if (!isObject(raw)) return { ok: false, reason: "invalid" };
  const name = typeof raw.name === "string" ? raw.name.trim().slice(0, 120) : "";
  const date = typeof raw.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(raw.date) ? raw.date : "";
  const start = typeof raw.start === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(raw.start) ? raw.start : "";
  const durations: readonly number[] = [...qbPaperSettings.examDurations, qbPaperMinutes(paper.rules.types, qbPaperSettings.minutes)];
  const ok =
    name &&
    date &&
    date >= dayKey(currentTime()) &&
    start &&
    QB_EXAM_BATCHES.some((batch) => batch.id === raw.batchId) &&
    durations.includes(raw.duration as number) &&
    (qbPaperSettings.examLateOptions as readonly number[]).includes(raw.late as number) &&
    RESULTS.includes(raw.result as QbExamResultWhen);
  if (!ok) return { ok: false, reason: "invalid" };
  const published = publish === true;
  const exam: QbOnlineExam = {
    status: published ? "published" : "draft",
    name,
    batchId: raw.batchId as string,
    date,
    start,
    duration: raw.duration as number,
    late: raw.late as number,
    result: raw.result as QbExamResultWhen,
    negative: raw.negative === true,
    shuffle: raw.shuffle === true,
    scriptUpload: raw.scriptUpload === true,
  };
  const exams = published
    ? [...entry.exams, { name, date, start, batchId: exam.batchId, ids: paper.sections.flatMap((section) => section.ids) }].slice(-5)
    : entry.exams;
  (await cookies()).set(MOCK_QB_PAPERS_COOKIE, save({ exams, paper: { ...paper, exam } }), mockCookieOptions);
  return { ok: true };
}
