import { connection } from "next/server";
import { cookies } from "next/headers";
import { qbAiPagesRead, qbAiPercent, qbAiUnreadReason } from "@/lib/qb-ai";
import { currentTime } from "@/lib/schedule-format";
import type { QbAiJob, QbAiSource, QbAiUnreadPage, QbAiUsage, QbBatchItem, QbDifficulty, QbReviewBatch, StaffUser } from "@/lib/types";
import { getMockPageSettings } from "./pages";
import { findMockQbBatchSeed, qbBatchDoubt } from "./question-bank-review";
import { mockStaffUsers } from "./staff";

// Q-06 AI দিয়ে প্রশ্ন যোগের mock (spec §৮, wireframe Q06-*)। Backend এলে:
//   কাজ দেওয়া     → `POST /qb/ai/jobs` (ছবি/PDF upload, পাতার সীমা, জানা শ্রেণি-বিষয়, তাড়া আছে কিনা)
//   অবস্থা         → `GET /qb/ai/jobs` (নিজের; Super Admin সবার), `GET /qb/ai/jobs/:id` (পড়ার অগ্রগতি, তৈরি প্রশ্ন)
//   থামানো         → `POST /qb/ai/jobs/:id/stop`; পড়া যায়নি এমন পাতা → `POST …/pages/:page` (নতুন ছবি) বা `DELETE`
//   সেভ/পাঠানো    → `POST /qb/ai/jobs/:id/save` (প্রশ্ন আর বদল; Super Admin-এর সরাসরি bank-এ, বাকিদের Q-04-এর ব্যাচে)
//   ব্যবহার        → `GET /qb/ai/usage` (Super Admin)
// Mock-এ AI নেই: প্রতিটা কাজের প্রশ্ন Q-04-এর AI ব্যাচ `job_45`-এর ২৪টি প্রশ্ন থেকে (৬ পাতা ঘুরে ঘুরে), পড়ার সময়
// ঘড়ি ধরে (`qbAiPagesRead`)। অবস্থা cookie `mock_qb_ai`-এ (ছোট নাম, 4KB)। স্টুডিওর বদল শুধু সেভের সময় আসে।

export const MOCK_QB_AI_COOKIE = "mock_qb_ai";

const TEMPLATE_ID = "job_45";
const TEMPLATE_FIRST_PAGE = 45;
const TEMPLATE_PAGES = 6;
/** টেমপ্লেটের এক ঘোরে কয়টা প্রশ্ন (বইয়ের নম্বর এর পরে আবার বাড়ে) */
const TEMPLATE_QUESTIONS = 24;

/** স্টুডিও থেকে আসা বদল (লেখার ঘর HTML) */
export type QbAiEdit = {
  text?: string;
  options?: string[];
  answer?: number | null;
  explanation?: string;
  aiSolution?: boolean;
  topicId?: string;
  board?: string | null;
  year?: number | null;
  difficulty?: QbDifficulty;
};

/** Cookie-তে একটা কাজ */
export type QbAiJobRecord = {
  id: string;
  /** কে দিয়েছেন (staff id); seed-এ null = যিনি দেখছেন */
  by: string | null;
  src: QbAiSource;
  file: string;
  from: number;
  to: number;
  /** কবে দেওয়া (ISO); পড়ার অগ্রগতি এখান থেকে */
  at: string;
  urgent: boolean;
  /** run = পড়ছে বা পড়া শেষ; stop = থামানো (`pd` পাতা পর্যন্ত); saved/sent = সব প্রশ্নের কাজ শেষ */
  st: "run" | "stop" | "saved" | "sent";
  /** থামানো বা (seed-এ) আটকে রাখা: কয় পাতা পড়া */
  pd?: number;
  /** Seed: পড়া এই জায়গায় থেমে থাকে (দেখানোর জন্য) */
  frozen?: boolean;
  /** পড়া যায়নি এমন পাতা নেই (seed) */
  noUnread?: boolean;
  /** বাদ দেওয়া পাতা */
  sk: number[];
  /** নতুন ছবি দেওয়া পাতা (আবার পড়া হয়েছে) */
  fx: number[];
  /** জানা থাকলে বা ব্যাচে বাছা: শ্রেণি, বিষয়, অধ্যায়, টপিক */
  cls?: { c: string; s: string; ch: string; t?: string };
  /** যে প্রশ্নের কাজ শেষ (সেভ/পাঠানো/বাদ/Editor-কে) — স্টুডিওতে আর দেখায় না */
  dn?: string[];
  /** সব মিলিয়ে: কয়টা সেভ/পাঠানো, কয়টা বাদ */
  res?: { n: number; rm: number };
  /** Q-04-এ যাওয়া প্রশ্ন, তার বদল, কে কবে পাঠালেন */
  ids?: string[];
  ed?: Record<string, QbAiEdit>;
  sentBy?: string;
  sentAt?: string;
  /** স্টুডিওর খসড়া (সেভের আগে reload-এ না হারাতে): বদল, "ঠিক আছে" চিহ্ন, বাদ দেওয়া */
  dr?: { ed: Record<string, QbAiEdit>; ok: string[]; rm: string[] };
  /** Super Admin-এর সরাসরি সেভ (অনুমোদন ছাড়া bank-এ): কোন প্রশ্ন, কে, কবে; বদল `ed`-এ */
  sv?: string[];
  svBy?: string;
  svAt?: string;
};

type State = { jobs: QbAiJobRecord[]; seed: Record<string, Partial<QbAiJobRecord>> };

const BOOK = "[বইয়ের নাম].pdf";
const PHY2 = { c: "hsc", s: "phy2", ch: "phy2-3" };

/** আগে থেকে থাকা কাজ (wireframe Q06-Give-এর "আগের কাজ", Q-01-এর "AI-এর কাজ") */
const SEEDS: QbAiJobRecord[] = [
  { id: "ai_45", by: null, src: "pdf", file: BOOK, from: 45, to: 50, at: "2026-12-21T08:00:00+06:00", urgent: false, st: "run", noUnread: true, sk: [], fx: [], cls: PHY2 },
  { id: "ai_60", by: null, src: "pdf", file: BOOK, from: 60, to: 69, at: "2026-12-21T10:00:00+06:00", urgent: false, st: "run", pd: 3, frozen: true, sk: [], fx: [], cls: PHY2 },
  { id: "ai_33", by: null, src: "images", file: "", from: 1, to: 4, at: "2026-12-19T15:00:00+06:00", urgent: false, st: "saved", noUnread: true, sk: [], fx: [], cls: PHY2, res: { n: 6, rm: 0 } },
];

const isObject = (value: unknown): value is Record<string, unknown> => !!value && typeof value === "object" && !Array.isArray(value);

async function readState(): Promise<State> {
  try {
    const parsed = JSON.parse((await cookies()).get(MOCK_QB_AI_COOKIE)?.value ?? "null") as unknown;
    if (!isObject(parsed)) return { jobs: [], seed: {} };
    return {
      jobs: Array.isArray(parsed.jobs) ? (parsed.jobs as QbAiJobRecord[]).filter((job) => isObject(job) && typeof job.id === "string") : [],
      seed: isObject(parsed.seed) ? (parsed.seed as State["seed"]) : {},
    };
  } catch {
    return { jobs: [], seed: {} };
  }
}

/** Server action থেকে: পুরো অবস্থা আর লেখার function (cookie-র লেখা action নিজে বসায়) */
export async function mockQbAiState() {
  const state = await readState();
  const all = [...SEEDS.map((seed) => ({ ...seed, ...state.seed[seed.id] })), ...state.jobs];
  return {
    all,
    /** একটা কাজ বদলানো: seed হলে শুধু বদলটুকু, নতুন হলে পুরোটা */
    update(job: QbAiJobRecord): string {
      const seed = SEEDS.find((item) => item.id === job.id);
      if (seed) {
        const change: Partial<QbAiJobRecord> = Object.fromEntries(
          Object.entries(job).filter(([key, value]) => JSON.stringify(value) !== JSON.stringify(seed[key as keyof QbAiJobRecord]))
        );
        return JSON.stringify({ ...state, seed: { ...state.seed, [job.id]: change } });
      }
      return JSON.stringify({ ...state, jobs: state.jobs.map((item) => (item.id === job.id ? job : item)) });
    },
    /** নতুন কাজ যোগ (পুরোনো শেষ হওয়া কাজ বাদ দিয়ে cookie ছোট রাখা) */
    add(job: QbAiJobRecord): string {
      // সেভ করা কাজও থাকে যদি তার প্রশ্ন bank-এ গেছে (`sv`), নইলে Q-02 থেকে হারায়
      const kept = state.jobs.filter((item) => item.st === "run" || item.st === "stop" || item.st === "sent" || (item.sv?.length ?? 0) > 0).slice(-4);
      return JSON.stringify({ ...state, jobs: [...kept, job] });
    },
  };
}

const pageCount = (job: QbAiJobRecord) => job.to - job.from + 1;

/** কয় পাতা পড়া হয়েছে */
export function mockQbAiPagesDone(job: QbAiJobRecord, now: number): number {
  if (job.st === "saved" || job.st === "sent") return job.pd ?? pageCount(job);
  if (job.frozen || job.st === "stop") return Math.min(job.pd ?? 0, pageCount(job));
  return qbAiPagesRead(job.at, pageCount(job), job.urgent, now);
}

/** পড়া যায়নি এমন পাতা (এখনো নতুন ছবি দেওয়া বা বাদ দেওয়া হয়নি) */
export function mockQbAiUnread(job: QbAiJobRecord, now: number): QbAiUnreadPage[] {
  const done = mockQbAiPagesDone(job, now);
  const pages = pageCount(job);
  const list: QbAiUnreadPage[] = [];
  for (let index = 0; index < done; index += 1) {
    const page = job.from + index;
    const reason = qbAiUnreadReason(index, pages, job.src, job.noUnread);
    if (reason && !job.fx.includes(page) && !job.sk.includes(page)) list.push({ page, reason });
  }
  return list;
}

/**
 * কাজের সব প্রশ্ন (কাজ শেষ হওয়াগুলোসহ)। পাতা `k` → টেমপ্লেটের পাতা `45 + k % 6`; প্রতি ঘোরে বইয়ের নম্বর ২৪ করে বাড়ে।
 * Id ছোট (`<কাজ>_<পাতা>_<নম্বর>`), কারণ পাঠানো প্রশ্নের id cookie-তে থাকে।
 */
export function mockQbAiAllItems(job: QbAiJobRecord, now: number): QbBatchItem[] {
  const template = findMockQbBatchSeed(TEMPLATE_ID)?.items ?? [];
  const done = mockQbAiPagesDone(job, now);
  const pages = pageCount(job);
  const items: QbBatchItem[] = [];
  for (let index = 0; index < done; index += 1) {
    const page = job.from + index;
    if (job.sk.includes(page)) continue;
    if (qbAiUnreadReason(index, pages, job.src, job.noUnread) && !job.fx.includes(page)) continue;
    const round = Math.floor(index / TEMPLATE_PAGES);
    for (const item of template.filter((entry) => entry.page === TEMPLATE_FIRST_PAGE + (index % TEMPLATE_PAGES))) {
      items.push({ ...item, id: `${job.id}_${index}_${item.no}`, no: item.no + round * TEMPLATE_QUESTIONS, page });
    }
  }
  return items;
}

/** স্টুডিওতে যা বাকি (কাজ শেষ হওয়াগুলো বাদ) */
export function mockQbAiOpenItems(job: QbAiJobRecord, now: number): QbBatchItem[] {
  const done = new Set(job.dn ?? []);
  return mockQbAiAllItems(job, now).filter((item) => !done.has(item.id));
}

function person(id: string | null, viewer: StaffUser) {
  const user = (id && Object.values(mockStaffUsers).find((item) => item.id === id)) || viewer;
  return { id: user.id, name: user.name, role: user.role };
}

function toJob(job: QbAiJobRecord, viewer: StaffUser, now: number): QbAiJob {
  const pagesDone = mockQbAiPagesDone(job, now);
  const all = mockQbAiAllItems(job, now);
  const open = mockQbAiOpenItems(job, now);
  const checkCount = open.filter(qbBatchDoubt).length;
  const reading = job.st === "run" && pagesDone < pageCount(job);
  return {
    id: job.id,
    source: job.src,
    fileName: job.file,
    pageFrom: job.from,
    pageTo: job.to,
    by: person(job.by, viewer),
    at: job.at,
    urgent: job.urgent,
    status: job.st === "saved" || job.st === "sent" ? job.st : reading ? "reading" : "review",
    pagesDone,
    questionsMade: all.length,
    okCount: open.length - checkCount,
    checkCount,
    unread: mockQbAiUnread(job, now),
    result: job.res ? { saved: job.res.n, removed: job.res.rm, left: job.st === "saved" || job.st === "sent" ? 0 : open.length } : null,
  };
}

/** দেখার অধিকার: নিজের কাজ; Super Admin সবার (seed সবার কাছে নিজের মতো দেখায়) */
const visible = (job: QbAiJobRecord, user: StaffUser) => job.by === null || job.by === user.id || user.role === "superAdmin";

/** আগের কাজ (নতুনটা আগে) — Q-06-এর তালিকা আর Q-01-এর "AI-এর কাজ" */
export async function getMockQbAiJobs(user: StaffUser): Promise<QbAiJob[]> {
  // সময় request-এর সময়েই (cacheComponents, D-96): menu-র সংখ্যা layout থেকেও এখানে আসে
  await connection();
  const { all } = await mockQbAiState();
  const now = currentTime();
  return all
    .filter((job) => visible(job, user))
    .sort((a, b) => b.at.localeCompare(a.at))
    .map((job) => toJob(job, user, now));
}

/** একটা কাজ, তার বাকি প্রশ্ন আর cookie-র রূপ (না পেলে null) */
export async function getMockQbAiJob(user: StaffUser, id: string) {
  // সময় request-এর সময়েই (cacheComponents, D-96): menu-র সংখ্যা layout থেকেও এখানে আসে
  await connection();
  const { all } = await mockQbAiState();
  const now = currentTime();
  const record = all.find((job) => job.id === id && visible(job, user));
  if (!record) return null;
  return { record, job: toJob(record, user, now), items: mockQbAiOpenItems(record, now), all: mockQbAiAllItems(record, now) };
}

/** এ মাসের সীমা: কত % ব্যবহার হয়েছে (seed + এই browser-এ দেওয়া কাজ) */
export async function getMockQbAiLimit() {
  const [{ all }, flags] = await Promise.all([mockQbAiState(), getMockPageSettings()]);
  const base = flags.aiLimitLow ? 96 : 62;
  const extra = all.filter((job) => !SEEDS.some((seed) => seed.id === job.id)).reduce((sum, job) => sum + qbAiPercent(pageCount(job), job.urgent), 0);
  const usedPercent = Math.min(100, base + extra);
  return { usedPercent, remainingPercent: Math.max(0, 100 - usedPercent), resetsAt: "2027-01-01T00:00:00+06:00" };
}

/** Q06-Cost: এ মাসের AI ব্যবহার (Super Admin) */
export async function getMockQbAiUsage(): Promise<QbAiUsage> {
  await connection();
  const [{ all }, limit] = await Promise.all([mockQbAiState(), getMockQbAiLimit()]);
  const now = currentTime();
  const fresh = all.filter((job) => !SEEDS.some((seed) => seed.id === job.id));
  const pages = fresh.reduce((sum, job) => sum + mockQbAiPagesDone(job, now), 0);
  const made = fresh.reduce((sum, job) => sum + mockQbAiAllItems(job, now).length, 0);
  const saved = all.reduce((sum, job) => sum + (job.res?.n ?? 0), 0);
  return {
    plan: "[প্ল্যানের নাম]",
    resetsAt: limit.resetsAt,
    usedPercent: limit.usedPercent,
    pagesRead: 412 + pages,
    questionsMade: 1648 + made,
    questionsSaved: 1290 + saved,
    people: [
      { id: "stf_004", name: mockStaffUsers.editor.name, role: "editor", pages: 205, questions: 820, percent: 41 },
      { id: "stf_003", name: mockStaffUsers.teacher.name, role: "teacher", pages: 66, questions: 251, percent: 13 },
      { id: "stf_002", name: mockStaffUsers.subAdmin.name, role: "subAdmin", pages: 40, questions: 162, percent: 8 },
    ],
  };
}

/**
 * Q-04-এর জন্য: Q-06 থেকে অনুমোদনে পাঠানো ব্যাচ (প্রশ্নে স্টুডিওর বদল বসানো)। লেখা HTML।
 * Q-04 নিজের cookie দিয়ে অনুমোদিত/বাদ দেওয়াগুলো সরায়।
 */
export async function getMockQbAiSentBatches(): Promise<QbReviewBatch[]> {
  // সময় request-এর সময়েই (cacheComponents, D-96): menu-র সংখ্যা layout থেকেও এখানে আসে
  await connection();
  const { all } = await mockQbAiState();
  const now = currentTime();
  return all
    .filter((job) => (job.ids?.length ?? 0) > 0 && job.sentBy)
    .map((job) => {
      const sender = Object.values(mockStaffUsers).find((item) => item.id === job.sentBy) ?? mockStaffUsers.editor;
      const items = editedItems(job, job.ids ?? [], now);
      return {
        id: job.id,
        fileName: job.file || "স্ক্রিনশট",
        pageFrom: job.from,
        pageTo: job.to,
        classId: job.cls?.c ?? PHY2.c,
        subjectId: job.cls?.s ?? PHY2.s,
        chapterId: job.cls?.ch ?? PHY2.ch,
        sentBy: { id: sender.id, name: sender.name, role: sender.role },
        sentAt: job.sentAt ?? job.at,
        items,
      } satisfies QbReviewBatch;
    });
}

/** কাজের কিছু প্রশ্ন, স্টুডিওর বদলসহ (লেখা HTML: seed-এর সাধারণ লেখা escape করা, বদল আগে থেকেই HTML) */
function editedItems(job: QbAiJobRecord, ids: string[], now: number): QbBatchItem[] {
  const wanted = new Set(ids);
  const escape = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return mockQbAiAllItems(job, now)
    .filter((item) => wanted.has(item.id))
    .map((item) => {
      const edit = job.ed?.[item.id] ?? {};
      return {
        ...item,
        text: edit.text ?? escape(item.text),
        options: edit.options ?? item.options.map(escape),
        explanation: edit.explanation ?? escape(item.explanation),
        answer: edit.answer !== undefined ? edit.answer : item.answer,
        aiSolution: edit.aiSolution ?? item.aiSolution,
        topicId: edit.topicId ?? item.topicId,
        board: edit.board !== undefined ? edit.board : item.board,
        year: edit.year !== undefined ? edit.year : item.year,
        difficulty: edit.difficulty ?? item.difficulty,
      };
    });
}

/** Super Admin-এর সরাসরি সেভ করা প্রশ্ন (Q-02-এর bank-এ যোগ হয়): প্রশ্ন, কোন জায়গায়, কে, কবে */
export async function getMockQbAiSavedItems(): Promise<{ item: QbBatchItem; place: { c: string; s: string; ch: string }; by: string; at: string }[]> {
  await connection();
  const { all } = await mockQbAiState();
  const now = currentTime();
  return all
    .filter((job) => (job.sv?.length ?? 0) > 0)
    .flatMap((job) =>
      editedItems(job, job.sv ?? [], now).map((item) => ({ item, place: job.cls ?? PHY2, by: job.svBy ?? "stf_001", at: job.svAt ?? job.at }))
    );
}
