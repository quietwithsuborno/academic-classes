import { QB_NOT_BOARD, type QbFilters } from "@/lib/qb-filters";
import type { QbBankQuestion, QbDifficulty, QbQuestionType, QbSource, QbStatus, StaffRole, StaffUser } from "@/lib/types";
import { cookies } from "next/headers";
import { qbListSettings } from "@/config/site";
import { MOCK_QB_BANK_COOKIE } from "./question-bank";
import { hasQbPermission } from "./staff";

// Q-02 সব প্রশ্ন (mock)। Backend এলে `GET /qb/questions?subject=…&page=…` — ছাঁকা, সাজানো আর পাতা ভাগ server-এ,
// তাই এখানেও তালিকা server-এ ছাঁকা হয় (`getMockQbBankPage`)।

export const QB_BOARDS = [
  { id: "dhaka", name: "ঢাকা" },
  { id: "rajshahi", name: "রাজশাহী" },
  { id: "cumilla", name: "কুমিল্লা" },
  { id: "jashore", name: "যশোর" },
  { id: "chattogram", name: "চট্টগ্রাম" },
  { id: "barishal", name: "বরিশাল" },
  { id: "sylhet", name: "সিলেট" },
  { id: "dinajpur", name: "দিনাজপুর" },
] as const;

/** কে যোগ করেছেন (filter-এর তালিকা) */
export const QB_CONTRIBUTORS: { id: string; name: string; role: StaffRole }[] = [
  { id: "stf_001", name: "[Super Admin]", role: "superAdmin" },
  { id: "stf_002", name: "নাসরিন আক্তার", role: "subAdmin" },
  { id: "stf_003", name: "মাহফুজ রহমান", role: "teacher" },
  { id: "stf_004", name: "তাসলিমা খাতুন", role: "editor" },
];

const QB_PAGE_SIZE = qbListSettings.pageSize;

const person = (id: string) => QB_CONTRIBUTORS.find((item) => item.id === id) ?? QB_CONTRIBUTORS[0];

type Seed = {
  text: string;
  type: QbQuestionType;
  topic: string;
  board?: [string, number];
  difficulty: QbDifficulty;
  status: QbStatus;
  by: string;
  source: QbSource;
  options?: string[];
  answer?: number;
  explanation?: string;
  parts?: string[];
  used?: number;
};

// [subject, chapter] টপিক ধরে
const TOPIC_PLACE: Record<string, [string, string]> = {
  "t-resultant": ["phy1", "phy1-2"],
  "t-resolution": ["phy1", "phy1-2"],
  "t-kinds": ["phy1", "phy1-2"],
  "t-river": ["phy1", "phy1-2"],
  "t-dot": ["phy1", "phy1-2"],
  "t-cross": ["phy1", "phy1-2"],
  "t-gas-law": ["phy1", "phy1-10"],
  "t-ohm": ["phy2", "phy2-3"],
  "t-circuit": ["phy2", "phy2-3"],
  "t-kirchhoff": ["phy2", "phy2-3"],
  "t-dogma": ["bio1", "bio1-1"],
  "t-organelle": ["bio1", "bio1-1"],
  "t-definite": ["hmath1", "hm1-10"],
  "t-substitution": ["hmath1", "hm1-10"],
};

const seeds: Seed[] = [
  { text: "মান সমান এমন দুটি ভেক্টরের লব্ধির মান যেকোনো একটির মানের সমান হলে তাদের মধ্যবর্তী কোণ কত?", type: "mcq", topic: "t-resultant", board: ["dhaka", 2023], difficulty: "medium", status: "approved", by: "stf_004", source: "ai", options: ["60°", "90°", "120°", "180°"], answer: 2, explanation: "লব্ধি R² = P² + P² + 2P² cos α। এখানে R = P, তাই cos α = −½, অর্থাৎ α = 120°।", used: 3 },
  { text: "কোনো ভেক্টরের উপাংশ কখন শূন্য হয়?", type: "comprehension", topic: "t-resolution", board: ["rajshahi", 2024], difficulty: "easy", status: "approved", by: "stf_003", source: "manual", explanation: "ভেক্টর আর অক্ষের মধ্যবর্তী কোণ 90° হলে cos 90° = 0, তাই সেই অক্ষে উপাংশ শূন্য।", used: 1 },
  { text: "একক ভেক্টর কাকে বলে?", type: "knowledge", topic: "t-kinds", board: ["sylhet", 2022], difficulty: "easy", status: "reported", by: "stf_004", source: "ai", explanation: "যে ভেক্টরের মান এক একক, তাকে একক ভেক্টর বলে।", used: 2 },
  { text: "স্রোতের নদীতে নৌকা কোন দিকে চালালে সোজা ওপারে পৌঁছাবে?", type: "cq", topic: "t-river", board: ["jashore", 2025], difficulty: "hard", status: "pending", by: "stf_004", source: "ai", parts: ["আপেক্ষিক বেগ কাকে বলে?", "নৌকা কোণ করে চালাতে হয় কেন?", "সোজা ওপারে যেতে কত কোণে চালাতে হবে নির্ণয় করো।", "নদী পার হতে সবচেয়ে কম সময় লাগবে কোন দিকে চালালে? বিশ্লেষণ করো।"] },
  { text: "দুটি ভেক্টরের স্কেলার গুণফল শূন্য হলে তাদের মধ্যবর্তী কোণ কত?", type: "mcq", topic: "t-dot", difficulty: "easy", status: "draft", by: "stf_003", source: "manual", options: ["0°", "45°", "90°", "180°"], answer: 2, explanation: "" },
  { text: "দুটি ভেক্টর সমান্তরাল হলে তাদের ভেক্টর গুণফলের মান কত?", type: "mcq", topic: "t-cross", board: ["cumilla", 2023], difficulty: "medium", status: "returned", by: "stf_004", source: "ai", options: ["শূন্য", "AB", "A + B", "A/B"], answer: 0, explanation: "|A × B| = AB sin 0° = 0।" },
  { text: "শূন্য ভেক্টরের দিক কেমন?", type: "mcq", topic: "t-kinds", board: ["dhaka", 2022], difficulty: "easy", status: "approved", by: "stf_002", source: "excel", options: ["নির্দিষ্ট", "অনির্দিষ্ট", "উল্লম্ব", "অনুভূমিক"], answer: 1, explanation: "শূন্য ভেক্টরের মান শূন্য, দিক অনির্দিষ্ট।", used: 4 },
  { text: "A = 2i + 3j এবং B = 4i − j হলে A · B কত?", type: "mcq", topic: "t-dot", board: ["chattogram", 2024], difficulty: "medium", status: "approved", by: "stf_004", source: "ai", options: ["5", "8", "11", "−3"], answer: 0, explanation: "A · B = 2×4 + 3×(−1) = 8 − 3 = 5।", used: 2 },
  { text: "আয়ত একক ভেক্টর বলতে কী বোঝায়?", type: "knowledge", topic: "t-kinds", board: ["barishal", 2023], difficulty: "easy", status: "approved", by: "stf_003", source: "manual", explanation: "ত্রিমাত্রিক কার্তেসীয় অক্ষের ধনাত্মক দিকে তিনটি একক ভেক্টর i, j, k।" },
  { text: "লব্ধি ভেক্টরের মান সর্বোচ্চ হয় কখন?", type: "comprehension", topic: "t-resultant", board: ["dinajpur", 2024], difficulty: "medium", status: "approved", by: "stf_004", source: "ai", explanation: "দুটি ভেক্টর একই দিকে (α = 0°) হলে লব্ধি সর্বোচ্চ, R = P + Q।", used: 1 },
  { text: "একটি নৌকা 4 m/s বেগে 3 m/s স্রোতের নদী আড়াআড়ি পার হচ্ছে। নৌকার লব্ধি বেগ কত?", type: "mcq", topic: "t-river", board: ["rajshahi", 2023], difficulty: "medium", status: "approved", by: "stf_004", source: "ai", options: ["1 m/s", "5 m/s", "7 m/s", "12 m/s"], answer: 1, explanation: "লব্ধি = √(4² + 3²) = 5 m/s।", used: 5 },
  { text: "ভেক্টর গুণফলের দিক কোন নিয়মে নির্ণয় করা হয়?", type: "short", topic: "t-cross", difficulty: "easy", status: "pending", by: "stf_003", source: "manual", explanation: "ডান হাতি স্ক্রু নিয়মে।" },
  { text: "বয়েলের সূত্রটি লেখো।", type: "knowledge", topic: "t-gas-law", board: ["dhaka", 2024], difficulty: "easy", status: "approved", by: "stf_002", source: "excel", explanation: "স্থির তাপমাত্রায় নির্দিষ্ট ভরের গ্যাসের আয়তন চাপের ব্যস্তানুপাতিক।" },
  { text: "বর্তনীতে অ্যামিটার কীভাবে যুক্ত করা হয়?", type: "mcq", topic: "t-circuit", board: ["sylhet", 2023], difficulty: "easy", status: "approved", by: "stf_004", source: "ai", options: ["সমান্তরালে", "শ্রেণিতে", "যেকোনোভাবে", "ভোল্টমিটারের সাথে সমান্তরালে"], answer: 1, explanation: "অ্যামিটার প্রবাহ মাপে, তাই বর্তনীর সাথে শ্রেণিতে যুক্ত হয়।", used: 2 },
  { text: "তড়িচ্চালক শক্তির একক কোনটি?", type: "mcq", topic: "t-circuit", board: ["dhaka", 2023], difficulty: "easy", status: "approved", by: "stf_004", source: "ai", options: ["অ্যাম্পিয়ার", "ভোল্ট", "ওহম", "ওয়াট"], answer: 1, explanation: "তড়িচ্চালক শক্তি মাপা হয় ভোল্টে।", used: 6 },
  { text: "একটি পরিবাহীর দৈর্ঘ্য দ্বিগুণ এবং প্রস্থচ্ছেদের ক্ষেত্রফল অর্ধেক করলে রোধ কত গুণ হবে?", type: "mcq", topic: "t-circuit", board: ["rajshahi", 2024], difficulty: "medium", status: "approved", by: "stf_004", source: "ai", options: ["২ গুণ", "৪ গুণ", "অর্ধেক", "একই থাকবে"], answer: 1, explanation: "R = ρL/A, তাই L দ্বিগুণ আর A অর্ধেক হলে R চার গুণ।", used: 1 },
  { text: "রোধের তাপীয় সহগ কাকে বলে?", type: "knowledge", topic: "t-circuit", difficulty: "easy", status: "approved", by: "stf_003", source: "manual", explanation: "প্রতি ডিগ্রি তাপমাত্রা বাড়লে প্রতি একক রোধে যে রোধ বাড়ে।" },
  { text: "সমান্তরাল সংযোগে তুল্য রোধ কেন কমে?", type: "comprehension", topic: "t-circuit", board: ["cumilla", 2022], difficulty: "medium", status: "approved", by: "stf_002", source: "manual", explanation: "সমান্তরালে প্রবাহের পথ বাড়ে, তাই মোট রোধ সবচেয়ে ছোট রোধের চেয়েও কম হয়।" },
  { text: "ওহমের সূত্রের সীমাবদ্ধতা কী?", type: "short", topic: "t-ohm", board: ["jashore", 2023], difficulty: "medium", status: "approved", by: "stf_003", source: "manual", explanation: "তাপমাত্রা ও অন্যান্য ভৌত অবস্থা স্থির না থাকলে সূত্রটি খাটে না।" },
  { text: "কির্শফের প্রথম সূত্র কোন সংরক্ষণ নীতির ওপর প্রতিষ্ঠিত?", type: "mcq", topic: "t-kirchhoff", board: ["chattogram", 2025], difficulty: "medium", status: "pending", by: "stf_004", source: "ai", options: ["শক্তি", "আধান", "ভরবেগ", "ভর"], answer: 1, explanation: "সংযোগ বিন্দুতে আধান জমে না, তাই আধানের সংরক্ষণ।" },
  { text: "জীববিজ্ঞানে কেন্দ্রীয় প্রত্যয় বলতে কী বোঝায়?", type: "short", topic: "t-dogma", difficulty: "medium", status: "approved", by: "stf_004", source: "ai", explanation: "DNA থেকে RNA, RNA থেকে প্রোটিন: জিনের তথ্য এই পথে প্রবাহিত হওয়া।" },
  { text: "মাইটোকন্ড্রিয়াকে কোষের শক্তিঘর বলা হয় কেন?", type: "comprehension", topic: "t-organelle", board: ["dinajpur", 2023], difficulty: "easy", status: "approved", by: "stf_002", source: "excel", explanation: "এখানে শ্বসনের মাধ্যমে ATP তৈরি হয়।", used: 3 },
  { text: "∫₀¹ x² dx-এর মান কত?", type: "mcq", topic: "t-definite", board: ["dhaka", 2025], difficulty: "easy", status: "approved", by: "stf_003", source: "manual", options: ["1/3", "1/2", "1", "2"], answer: 0, explanation: "x³/3-এর মান 0 থেকে 1-এ 1/3।", used: 2 },
  { text: "∫ 2x cos(x²) dx নির্ণয় করো।", type: "short", topic: "t-substitution", board: ["barishal", 2024], difficulty: "hard", status: "approved", by: "stf_001", source: "manual", explanation: "x² = u ধরলে 2x dx = du, ফল sin(x²) + c।" },
  { text: "চিত্রের বর্তনীতে E = 12 V, R₁ = 4 Ω, R₂ = 6 Ω, R₃ = 12 Ω। মোট তড়িৎপ্রবাহ কত?", type: "mcq", topic: "t-circuit", board: ["dhaka", 2024], difficulty: "medium", status: "approved", by: "stf_004", source: "ai", options: ["1 A", "1.5 A", "2 A", "3 A"], answer: 1, explanation: "R₂ ও R₃ সমান্তরালে 4 Ω, মোট রোধ 8 Ω, I = 12/8 = 1.5 A।", used: 1 },
];

// নির্দিষ্ট তারিখ (mock): নতুনগুলো তালিকার শুরুতে
const START = Date.UTC(2026, 11, 17, 6, 0);

const bank: QbBankQuestion[] = seeds.map((seed, index) => {
  const [subjectId, chapterId] = TOPIC_PLACE[seed.topic];
  const addedAt = new Date(START - index * 26 * 3_600_000).toISOString();
  const approved = seed.status === "approved" || seed.status === "reported";
  return {
    id: `bq_${String(index + 1).padStart(3, "0")}`,
    type: seed.type,
    text: seed.text,
    options: seed.options ?? [],
    answer: seed.answer ?? null,
    explanation: seed.explanation ?? "",
    parts: seed.parts ?? [],
    classId: "hsc",
    subjectId,
    chapterId,
    topicId: seed.topic,
    board: seed.board?.[0] ?? null,
    year: seed.board?.[1] ?? null,
    difficulty: seed.difficulty,
    status: seed.status,
    source: seed.source,
    addedBy: person(seed.by),
    addedAt,
    approvedBy: approved ? (seed.by === "stf_001" ? null : { name: "নাসরিন আক্তার", role: "subAdmin" }) : null,
    approvedAt: approved ? new Date(Date.parse(addedAt) + 20 * 3_600_000).toISOString() : null,
    usedInExams: seed.used ?? 0,
    order: 0,
  };
});
// টপিকের ভেতরে ক্রম: তালিকায় যে ক্রমে আছে
const orderByTopic = new Map<string, number>();
for (const question of [...bank].reverse()) {
  const next = (orderByTopic.get(question.topicId ?? "") ?? 0) + 1;
  orderByTopic.set(question.topicId ?? "", next);
  question.order = next;
}

export type QbBankPage = {
  items: QbBankQuestion[];
  total: number;
  page: number;
  pageCount: number;
  /** এই page-এ প্রথম আর শেষ ক্রমিক (১ থেকে) */
  from: number;
  to: number;
};

function matches(question: QbBankQuestion, filters: QbFilters): boolean {
  const search = filters.q.trim().toLowerCase();
  if (search && !question.text.toLowerCase().includes(search)) return false;
  if (filters.class && question.classId !== filters.class) return false;
  if (filters.subject && question.subjectId !== filters.subject) return false;
  if (filters.chapter && question.chapterId !== filters.chapter) return false;
  if (filters.topic && question.topicId !== filters.topic) return false;
  if (filters.board === QB_NOT_BOARD ? question.board !== null : filters.board && question.board !== filters.board) return false;
  if (filters.year && String(question.year) !== filters.year) return false;
  if (filters.difficulty && question.difficulty !== filters.difficulty) return false;
  if (filters.type && question.type !== filters.type) return false;
  if (filters.status && question.status !== filters.status) return false;
  if (filters.by && question.addedBy.id !== filters.by) return false;
  return true;
}

/** কে বদলাতে পারেন (D-245): যিনি যোগ করেছেন, Super Admin, আর অনুমোদনের permission যাঁর আছে */
export function canEditQbQuestion(user: StaffUser, question: QbBankQuestion): boolean {
  return user.role === "superAdmin" || hasQbPermission(user, "approve") || question.addedBy.id === user.id;
}

/**
 * কে মুছতে পারেন (Q-02, developer-এর মেনে নেওয়া প্রস্তাব, 18 Dec): Super Admin আর অনুমোদনের permission যাঁর আছে,
 * তাঁরা সব; বাকিরা শুধু নিজের, অনুমোদন-না-হওয়া প্রশ্ন (অনুমোদিত প্রশ্ন bank-এর, পরীক্ষায় চলে)।
 */
export function canDeleteQbQuestion(user: StaffUser, question: QbBankQuestion): boolean {
  if (user.role === "superAdmin" || hasQbPermission(user, "approve")) return true;
  return question.addedBy.id === user.id && question.status !== "approved" && question.status !== "reported";
}

/**
 * কে টপিকের ভেতরে ক্রম বদলাতে পারেন (Q2-5, আমার সিদ্ধান্ত, spec-এ নেই): Super Admin আর অনুমোদনের permission যাঁর আছে।
 * ক্রম পুরো টপিকের (অন্যের প্রশ্নও সরে) আর শিক্ষার্থীর অনুশীলনে সরাসরি দেখায়, তাই অনুমোদনকারীর হাতে।
 */
export function canOrderQbTopic(user: StaffUser): boolean {
  return hasQbPermission(user, "approve");
}

/** Mock-এ bank-এর বদল (টপিক বদল, মোছা, টপিকের ক্রম) cookie-তে; backend এলে এগুলো DB-তে */
export type QbBankChanges = { topics: Record<string, string>; deleted: string[]; order: Record<string, string[]> };

export async function getMockQbBankChanges(): Promise<QbBankChanges> {
  try {
    const value = JSON.parse((await cookies()).get(MOCK_QB_BANK_COOKIE)?.value ?? "{}") as Partial<QbBankChanges>;
    return {
      topics: value.topics && typeof value.topics === "object" ? value.topics : {},
      deleted: Array.isArray(value.deleted) ? value.deleted.filter((id) => typeof id === "string") : [],
      order: value.order && typeof value.order === "object" ? value.order : {},
    };
  } catch {
    return { topics: {}, deleted: [], order: {} };
  }
}

/** টপিকের id থেকে [বিষয়, অধ্যায়] */
export function findQbTopicPlace(topicId: string): [string, string] | null {
  return TOPIC_PLACE[topicId] ?? null;
}

/**
 * Cookie-র বদল বসানো bank (মোছাগুলো বাদ)। টপিকের ভেতরে ক্রম আবার গোনা হয় (১ থেকে):
 * সেভ করা ক্রম আগে, তারপর টপিকের নিজের বাকি প্রশ্ন, আর অন্য টপিক থেকে সরিয়ে আনা প্রশ্ন সবার শেষে (Q2-3-এর dialog-এর কথা)।
 */
export async function getMockQbBank(): Promise<QbBankQuestion[]> {
  const changes = await getMockQbBankChanges();
  const list = bank
    .filter((question) => !changes.deleted.includes(question.id))
    .map((question) => {
      const topicId = changes.topics[question.id];
      const placeOf = topicId ? TOPIC_PLACE[topicId] : undefined;
      return placeOf ? { ...question, topicId, subjectId: placeOf[0], chapterId: placeOf[1] } : { ...question };
    });
  const rank = (question: QbBankQuestion) => {
    const saved = changes.order[question.topicId ?? ""]?.indexOf(question.id) ?? -1;
    if (saved >= 0) return saved;
    return (changes.topics[question.id] ? 2_000_000 : 1_000_000) + question.order;
  };
  const byTopic = new Map<string, QbBankQuestion[]>();
  for (const question of list) {
    const key = question.topicId ?? "";
    byTopic.set(key, [...(byTopic.get(key) ?? []), question]);
  }
  for (const group of byTopic.values()) {
    group.sort((a, b) => rank(a) - rank(b)).forEach((question, index) => (question.order = index + 1));
  }
  return list;
}

/** একটা টপিকের প্রশ্ন, ক্রমে (Q2-5) */
export async function getMockQbTopicQuestions(topicId: string): Promise<QbBankQuestion[]> {
  return (await getMockQbBank()).filter((question) => question.topicId === topicId).sort((a, b) => a.order - b.order);
}

/** Filter, সাজানো আর পাতা ভাগ (server-এ) */
export async function getMockQbBankPage(filters: QbFilters): Promise<QbBankPage> {
  const list = (await getMockQbBank()).filter((question) => matches(question, filters));
  if (filters.sort === "old") list.sort((a, b) => a.addedAt.localeCompare(b.addedAt));
  else if (filters.sort === "order") list.sort((a, b) => (a.topicId ?? "").localeCompare(b.topicId ?? "") || a.order - b.order);
  else list.sort((a, b) => b.addedAt.localeCompare(a.addedAt));
  const pageCount = Math.max(1, Math.ceil(list.length / QB_PAGE_SIZE));
  const page = Math.min(filters.page, pageCount);
  const start = (page - 1) * QB_PAGE_SIZE;
  const items = list.slice(start, start + QB_PAGE_SIZE);
  return { items, total: list.length, page, pageCount, from: items.length ? start + 1 : 0, to: start + items.length };
}

/** সাল-এর filter: bank-এ যে সালগুলো আছে, নতুন আগে */
export function getMockQbYears(): number[] {
  return [...new Set(bank.map((question) => question.year).filter((year): year is number => year !== null))].sort((a, b) => b - a);
}
