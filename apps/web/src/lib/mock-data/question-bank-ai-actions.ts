"use server";

import { cookies } from "next/headers";
import { qbAiSettings } from "@/config/site";
import { qbAiPercent } from "@/lib/qb-ai";
import { qbRichIsBlank, sanitizeQbRich } from "@/lib/qb-rich";
import { currentTime, currentYear } from "@/lib/schedule-format";
import type { QbAiSource, QbDifficulty } from "@/lib/types";
import { mockCookieOptions } from "./mock-session";
import { MOCK_QB_AI_COOKIE, getMockQbAiLimit, mockQbAiOpenItems, mockQbAiPagesDone, mockQbAiState, type QbAiEdit, type QbAiJobRecord } from "./question-bank-ai";
import { QB_BOARDS } from "./question-bank-list";
import { qbBatchDoubt } from "./question-bank-review";
import { getMockStaff, hasQbPermission, savesDirectly, getMockQbCatalogForStaff } from "./staff";

// Q-06-এর কাজ (mock, server action)। Backend-এর পথ `question-bank-ai.ts`-এর মাথায়।
// প্রতিটা কাজে আবার দেখা: login আর permission, কাজটা এই জনের, সংখ্যা আর id সীমার ভেতরে।

export type QbAiResult = { ok: true } | { ok: false; reason: "permission" | "invalid" | "missing" | "limit" };
export type QbAiStartResult = { ok: true; id: string } | { ok: false; reason: "permission" | "invalid" | "limit" };
export type QbAiSaveResult =
  | { ok: true; mode: "saved" | "sent"; saved: number; left: number; removed: number }
  | { ok: false; reason: "permission" | "invalid" | "missing" };

const isObject = (value: unknown): value is Record<string, unknown> => !!value && typeof value === "object" && !Array.isArray(value);
const isInt = (value: unknown, min: number, max: number): value is number => Number.isInteger(value) && (value as number) >= min && (value as number) <= max;
const strings = (value: unknown, max = 200) => (Array.isArray(value) ? value.filter((item): item is string => typeof item === "string").slice(0, max) : []);

async function staff(permission: "aiImport" | "addQuestion" = "aiImport") {
  const user = await getMockStaff();
  return user && hasQbPermission(user, permission) ? user : null;
}

async function write(value: string) {
  (await cookies()).set(MOCK_QB_AI_COOKIE, value, mockCookieOptions);
}

/** জানা শ্রেণি/বিষয়/অধ্যায়/টপিক: catalog-এ থাকলে রাখা (না দিলে "AI ধরুক") */
async function readPlace(value: unknown): Promise<QbAiJobRecord["cls"] | null> {
  if (!isObject(value)) return null;
  const catalog = await getMockQbCatalogForStaff();
  const subject = catalog.subjects.find((item) => item.id === value.subjectId && item.classId === value.classId);
  const chapter = subject?.chapters.find((item) => item.id === value.chapterId);
  if (!subject || !chapter) return null;
  const topic = chapter.topics.find((item) => item.id === value.topicId)?.id;
  return { c: subject.classId, s: subject.id, ch: chapter.id, ...(topic ? { t: topic } : {}) };
}

/**
 * "AI দিয়ে পড়ান": নতুন কাজ। PDF-এ পাতার সীমা; ছবি বা স্ক্যানে কয়টা পাতা। সীমায় না কুলালে `limit`।
 * `skipRead`: এই ফাইলের যে পাতা আগে পড়া হয়েছে সেগুলো বাদ (wireframe Q06-Give-PDF)।
 */
export async function qbAiStart(input: unknown): Promise<QbAiStartResult> {
  const user = await staff();
  if (!user) return { ok: false, reason: "permission" };
  if (!isObject(input)) return { ok: false, reason: "invalid" };
  const source = input.source as QbAiSource;
  if (source !== "images" && source !== "pdf" && source !== "scan") return { ok: false, reason: "invalid" };
  let from = 1;
  let to = 1;
  let file = "";
  if (source === "pdf") {
    if (!isInt(input.from, 1, 5000) || !isInt(input.to, input.from, 5000) || input.to - input.from >= 500) return { ok: false, reason: "invalid" };
    from = input.from;
    to = input.to;
    file = typeof input.fileName === "string" ? input.fileName.trim().slice(0, 80) : "";
    if (!file) return { ok: false, reason: "invalid" };
  } else {
    if (!isInt(input.pages, 1, qbAiSettings.maxImages)) return { ok: false, reason: "invalid" };
    to = input.pages;
  }
  const urgent = source === "pdf" && input.urgent === true;
  const state = await mockQbAiState();
  const now = currentTime();
  const skip: number[] = [];
  if (source === "pdf" && input.skipRead === true) {
    for (const job of state.all.filter((item) => item.src === "pdf" && item.file === file)) {
      const done = mockQbAiPagesDone(job, now);
      for (let page = job.from; page < job.from + done; page += 1) if (page >= from && page <= to) skip.push(page);
    }
  }
  const pages = to - from + 1 - skip.length;
  if (pages <= 0) return { ok: false, reason: "invalid" };
  const limit = await getMockQbAiLimit();
  if (qbAiPercent(pages, urgent) > limit.remainingPercent) return { ok: false, reason: "limit" };
  const place = await readPlace(input.known);
  const job: QbAiJobRecord = {
    id: `ai_${now.toString(36)}`,
    by: user.id,
    src: source,
    file,
    from,
    to,
    at: new Date(now).toISOString(),
    urgent,
    st: "run",
    sk: [...new Set(skip)],
    fx: [],
    ...(place ? { cls: place } : {}),
  };
  await write(state.add(job));
  return { ok: true, id: job.id };
}

async function ownJob(id: unknown) {
  const user = await staff();
  if (!user || typeof id !== "string") return null;
  const state = await mockQbAiState();
  const job = state.all.find((item) => item.id === id && (item.by === null || item.by === user.id || user.role === "superAdmin"));
  return job ? { user, state, job } : null;
}

/** "থামান": এ পর্যন্ত পড়া পাতার প্রশ্ন থাকে, বাকি পাতা পড়া হয় না */
export async function qbAiStop(id: unknown): Promise<QbAiResult> {
  const found = await ownJob(id);
  if (!found) return { ok: false, reason: "invalid" };
  const { state, job } = found;
  if (job.st !== "run" || job.frozen) return { ok: false, reason: "invalid" };
  await write(state.update({ ...job, st: "stop", pd: mockQbAiPagesDone(job, currentTime()) }));
  return { ok: true };
}

/** পড়া যায়নি এমন পাতা: "নতুন ছবি দিন" (mock: আবার পড়া হয়ে যায়) বা "পাতাটা বাদ দিন" */
export async function qbAiFixPage(id: unknown, page: unknown, action: unknown): Promise<QbAiResult> {
  const found = await ownJob(id);
  if (!found || !isInt(page, 1, 5000) || (action !== "fix" && action !== "skip")) return { ok: false, reason: "invalid" };
  const { state, job } = found;
  if (page < job.from || page > job.to || job.fx.includes(page) || job.sk.includes(page)) return { ok: false, reason: "invalid" };
  const next = action === "fix" ? { ...job, fx: [...job.fx, page] } : { ...job, sk: [...job.sk, page] };
  await write(state.update(next));
  return { ok: true };
}

const DIFFICULTIES: readonly QbDifficulty[] = ["easy", "medium", "hard"];
const clip = (html: string) => sanitizeQbRich(html).slice(0, 600);

/** স্টুডিওর একটা প্রশ্নের বদল যাচাই (লেখা পরিষ্কার, টপিক অধ্যায়ের ভেতরে, বোর্ড-সাল-কঠিনতা তালিকায়) */
function readEdit(value: unknown, options: number, topics: Set<string>): QbAiEdit | null {
  if (!isObject(value)) return null;
  const edit: QbAiEdit = {};
  if (typeof value.text === "string") {
    edit.text = clip(value.text);
    if (qbRichIsBlank(edit.text)) return null;
  }
  if (value.options !== undefined) {
    const list = strings(value.options, options).map(clip);
    if (list.length !== options || list.some(qbRichIsBlank)) return null;
    edit.options = list;
  }
  if (value.answer !== undefined) {
    if (!isInt(value.answer, 0, Math.max(0, options - 1))) return null;
    edit.answer = value.answer;
  }
  if (typeof value.explanation === "string") {
    edit.explanation = clip(value.explanation);
    if (qbRichIsBlank(edit.explanation)) return null;
  }
  if (typeof value.aiSolution === "boolean") edit.aiSolution = value.aiSolution;
  if (value.topicId !== undefined) {
    if (typeof value.topicId !== "string" || !topics.has(value.topicId)) return null;
    edit.topicId = value.topicId;
  }
  if (value.board !== undefined) {
    if (value.board !== null && !QB_BOARDS.some((board) => board.id === value.board)) return null;
    edit.board = value.board as string | null;
  }
  if (value.year !== undefined) {
    if (value.year !== null && !isInt(value.year, 1990, currentYear())) return null;
    edit.year = value.year as number | null;
  }
  if (value.difficulty !== undefined) {
    if (!DIFFICULTIES.includes(value.difficulty as QbDifficulty)) return null;
    edit.difficulty = value.difficulty as QbDifficulty;
  }
  return edit;
}

/**
 * "২১টি সেভ করুন" / "অনুমোদনে পাঠান"। যায়: সন্দেহ নেই এমন প্রশ্ন আর "ঠিক আছে" চাপা সন্দেহের প্রশ্ন; বাদ দেওয়া আর
 * Editor-কে পাঠানো যায় না; বাকি "দেখতে হবে" স্টুডিওতে থেকে যায় (spec §৮.২)। Super Admin-এর সরাসরি bank-এ
 * (mock-এ Q-02-তে যোগ হয় না), বাকিদের Q-04-এর AI ব্যাচ হয়ে অনুমোদনে।
 */
export async function qbAiSave(id: unknown, input: unknown): Promise<QbAiSaveResult> {
  const found = await ownJob(id);
  if (!found) return { ok: false, reason: "permission" };
  if (!isObject(input)) return { ok: false, reason: "invalid" };
  const { user, state, job } = found;
  if (job.st === "saved" || job.st === "sent") return { ok: false, reason: "invalid" };
  const open = mockQbAiOpenItems(job, currentTime());
  const known = new Set(open.map((item) => item.id));
  const pick = (value: unknown) => strings(value).filter((item) => known.has(item));
  const marked = new Set(pick(input.ok));
  const removed = new Set(pick(input.removed));
  const editor = new Set(user.role === "editor" ? [] : pick(input.editor));
  const place = await readPlace(input.batch);
  if (!place) return { ok: false, reason: "invalid" };
  const catalog = await getMockQbCatalogForStaff();
  const topics = new Set(catalog.subjects.find((item) => item.id === place.s)?.chapters.find((item) => item.id === place.ch)?.topics.map((topic) => topic.id) ?? []);
  const going = open.filter((item) => (!qbBatchDoubt(item) || marked.has(item.id)) && !removed.has(item.id) && !editor.has(item.id));
  if (going.length === 0 && removed.size === 0 && editor.size === 0) return { ok: false, reason: "missing" };

  const edits: Record<string, QbAiEdit> = {};
  const rawEdits = isObject(input.edits) ? input.edits : {};
  for (const item of going) {
    if (rawEdits[item.id] === undefined) continue;
    const edit = readEdit(rawEdits[item.id], item.options.length, topics);
    if (!edit) return { ok: false, reason: "missing" };
    if (Object.keys(edit).length > 0) edits[item.id] = edit;
  }

  const handled = [...going.map((item) => item.id), ...removed, ...editor];
  const left = open.length - new Set(handled).size;
  const direct = savesDirectly(user);
  const res = { n: (job.res?.n ?? 0) + going.length, rm: (job.res?.rm ?? 0) + removed.size };
  const finished = left === 0 ? (direct ? "saved" : "sent") : job.st;
  const next: QbAiJobRecord = {
    ...job,
    cls: place,
    dn: [...new Set([...(job.dn ?? []), ...handled])],
    // সেভ হলো, খসড়া আর লাগে না
    dr: undefined,
    res,
    st: finished,
    ...(finished === "saved" || finished === "sent" ? { pd: mockQbAiPagesDone(job, currentTime()) } : {}),
    ...(direct
      ? {
          sv: [...new Set([...(job.sv ?? []), ...going.map((item) => item.id)])],
          ed: { ...job.ed, ...edits },
          svBy: user.id,
          svAt: new Date(currentTime()).toISOString(),
        }
      : {
          ids: [...new Set([...(job.ids ?? []), ...going.map((item) => item.id)])],
          ed: { ...job.ed, ...edits },
          sentBy: user.id,
          sentAt: new Date(currentTime()).toISOString(),
        }),
  };
  await write(state.update(next));
  return { ok: true, mode: direct ? "saved" : "sent", saved: going.length, left, removed: removed.size };
}

/**
 * স্টুডিওর খসড়া মনে রাখা (বদলের একটু পরে নিজে থেকে ডাকা হয়): reload করলে বদল, "ঠিক আছে" আর বাদ দেওয়া ফেরে।
 * সেভের মতোই যাচাই; ভুল বদল (খালি লেখা) বাদ পড়ে, বাকিটা থাকে। Backend-এ `PUT /qb/ai-jobs/:id/draft`।
 */
export async function qbAiKeepDraft(id: unknown, input: unknown): Promise<QbAiResult> {
  const found = await ownJob(id);
  if (!found) return { ok: false, reason: "permission" };
  if (!isObject(input)) return { ok: false, reason: "invalid" };
  const { state, job } = found;
  if (job.st === "saved" || job.st === "sent") return { ok: false, reason: "invalid" };
  const open = mockQbAiOpenItems(job, currentTime());
  const byId = new Map(open.map((item) => [item.id, item]));
  const pick = (value: unknown) => strings(value).filter((item) => byId.has(item));
  const topics = new Set((await getMockQbCatalogForStaff()).subjects.flatMap((subject) => subject.chapters.flatMap((chapter) => chapter.topics.map((topic) => topic.id))));
  const ed: Record<string, QbAiEdit> = {};
  const rawEdits = isObject(input.edits) ? input.edits : {};
  for (const [itemId, raw] of Object.entries(rawEdits)) {
    const item = byId.get(itemId);
    const edit = item ? readEdit(raw, item.options.length, topics) : null;
    if (edit && Object.keys(edit).length > 0) ed[itemId] = edit;
  }
  await write(state.update({ ...job, dr: { ed, ok: pick(input.ok), rm: pick(input.removed) } }));
  return { ok: true };
}

/** Excel থেকে যোগ: টিক দেওয়া সারি (mock-এ শুধু সংখ্যা যাচাই; backend-এ ফাইলের সারি আর ঠিক করা মান) */
export async function qbExcelAdd(count: unknown): Promise<QbAiResult> {
  const user = await staff("addQuestion");
  if (!user) return { ok: false, reason: "permission" };
  if (!isInt(count, 1, qbAiSettings.excelMaxRows)) return { ok: false, reason: "missing" };
  return { ok: true };
}
