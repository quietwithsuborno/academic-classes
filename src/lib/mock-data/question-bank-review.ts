import { cookies } from "next/headers";
import { getTranslations } from "next-intl/server";
import type { QbReturnedQuestion, QbReviewBatch, QbReviewQuestion, StaffRole, StaffUser } from "@/lib/types";
import { getMockQbAiSentBatches } from "./question-bank-ai";
import { getMockQbReportFixesForReview } from "./question-bank-reports";
import { mockStaffUsers } from "./staff";

// Q-04 অনুমোদনের mock (spec §৬, wireframe Q04-*)। Backend এলে:
//   তালিকা  → `GET /qb/reviews` (Super Admin-এর সব; যাঁকে approve permission দেওয়া, তাঁর দায়িত্বের বিষয়)
//   অনুমোদন → `POST /qb/reviews/:id/approve` (বদল থাকলে সাথে), ফেরত → `POST /qb/reviews/:id/return`
//   AI ব্যাচ → `POST /qb/batches/:id/approve` (বাছা প্রশ্ন; বাকিগুলো অপেক্ষায়), `POST /qb/batches/:id/return`
// Mock-এ কী হলো তা cookie `mock_qb_review`-এ (id আর ফেরতের কারণ; লেখা জমা হয় না)।
// লেখার ঘরগুলো HTML (Q-03-এর editor-এর মতো), এখানে শুধু সাধারণ লেখা।

export const MOCK_QB_REVIEW_COOKIE = "mock_qb_review";

/** ফেরতের কারণ (wireframe Q04-Return-এর chip) */
export const QB_RETURN_REASONS = ["answer", "explanation", "place", "spelling", "duplicate"] as const;
export type QbReturnReason = (typeof QB_RETURN_REASONS)[number];

export type QbReviewState = {
  /** অনুমোদিত (আলাদা প্রশ্ন) */
  a: string[];
  /** ফেরত দেওয়া: কারণ, লেখা, কে, কবে */
  r: { id: string; why: QbReturnReason[]; note: string; by: { name: string; role: StaffRole }; at: string }[];
  /** AI ব্যাচ: অনুমোদিত আর বাদ দেওয়া প্রশ্ন */
  b: Record<string, { a: string[]; d: string[] }>;
  /** পুরো ফেরত দেওয়া ব্যাচ */
  br: string[];
  /** অনুমোদন কে কবে করলেন (প্রশ্নের id → [staff id, ISO]); Q-02-এর bank-এ "অনুমোদন করেছেন" */
  ab: Record<string, [string, string]>;
};

const EMPTY: QbReviewState = { a: [], r: [], b: {}, br: [], ab: {} };

export async function getMockQbReviewState(): Promise<QbReviewState> {
  try {
    const parsed = JSON.parse((await cookies()).get(MOCK_QB_REVIEW_COOKIE)?.value ?? "null") as Partial<QbReviewState> | null;
    if (!parsed || typeof parsed !== "object") return EMPTY;
    return {
      a: Array.isArray(parsed.a) ? parsed.a.filter((id) => typeof id === "string") : [],
      r: Array.isArray(parsed.r) ? parsed.r.filter((item) => item && typeof item.id === "string") : [],
      b: parsed.b && typeof parsed.b === "object" ? parsed.b : {},
      br: Array.isArray(parsed.br) ? parsed.br.filter((id) => typeof id === "string") : [],
      ab: parsed.ab && typeof parsed.ab === "object" ? parsed.ab : {},
    };
  } catch {
    return EMPTY;
  }
}

const person = (id: string) => {
  const user = Object.values(mockStaffUsers).find((item) => item.id === id) ?? mockStaffUsers.editor;
  return { id: user.id, name: user.name, role: user.role };
};
const base = { options: [] as string[], answer: null, parts: [] as string[], before: null, board: null, year: null };

const questionSeed: QbReviewQuestion[] = [
  {
    ...base,
    id: "rv_101",
    type: "mcq",
    text: "মান সমান এমন দুটি ভেক্টরের লব্ধির মান যেকোনো একটির মানের সমান হলে তাদের মধ্যবর্তী কোণ কত?",
    options: ["60°", "90°", "120°", "180°"],
    answer: 2,
    explanation: "লব্ধি R² = P² + P² + 2P² cos α। এখানে R = P, তাই cos α = −½, অর্থাৎ α = 120°।",
    classId: "hsc",
    subjectId: "phy1",
    chapterId: "phy1-2",
    topicId: "t-resultant",
    board: "dhaka",
    year: 2023,
    difficulty: "medium",
    sentBy: person("stf_004"),
    sentAt: "2026-12-18T11:20:00+06:00",
  },
  {
    ...base,
    id: "rv_102",
    type: "comprehension",
    text: "কোনো ভেক্টরের উপাংশ কখন শূন্য হয়?",
    explanation: "ভেক্টরটি অক্ষের সাথে 90° কোণে থাকলে।",
    classId: "hsc",
    subjectId: "phy1",
    chapterId: "phy1-2",
    topicId: "t-resolution",
    board: "rajshahi",
    year: 2024,
    difficulty: "easy",
    sentBy: person("stf_003"),
    sentAt: "2026-12-19T16:40:00+06:00",
    before: {
      text: "কোনো ভেক্টরের উপাংশ কখন শূন্য হয়?",
      options: [],
      answer: null,
      explanation: "ভেক্টরটি অক্ষের সাথে 0° কোণে থাকলে।",
      parts: [],
      changed: ["explanation"],
    },
  },
  {
    ...base,
    id: "rv_103",
    type: "knowledge",
    text: "একক ভেক্টর কাকে বলে?",
    explanation: "যে ভেক্টরের মান এক একক, তাকে একক ভেক্টর বলে। একে মাথায় টুপি (^) দিয়ে লেখা হয়।",
    classId: "hsc",
    subjectId: "phy1",
    chapterId: "phy1-2",
    topicId: "t-kinds",
    board: "sylhet",
    year: 2022,
    difficulty: "easy",
    sentBy: person("stf_004"),
    sentAt: "2026-12-19T12:05:00+06:00",
    before: {
      text: "একক ভেক্টর কাকে বলে?",
      options: [],
      answer: null,
      explanation: "যে ভেক্টরের মান এক, তাকে একক ভেক্টর বলে।",
      parts: [],
      changed: ["explanation"],
    },
  },
  {
    ...base,
    id: "rv_104",
    type: "mcq",
    text: "দুটি ভেক্টর সমান্তরাল হলে তাদের ভেক্টর গুণফলের মান কত?",
    options: ["শূন্য", "AB", "AB/2", "−AB"],
    answer: 0,
    explanation: "|A × B| = AB sin θ; সমান্তরাল হলে θ = 0°, sin 0° = 0।",
    classId: "hsc",
    subjectId: "phy1",
    chapterId: "phy1-2",
    topicId: "t-cross",
    difficulty: "easy",
    sentBy: person("stf_004"),
    sentAt: "2026-12-20T10:15:00+06:00",
  },
  {
    ...base,
    id: "rv_105",
    type: "mcq",
    text: "∫₀¹ x² dx-এর মান কত?",
    options: ["1/3", "1/2", "1", "2"],
    answer: 0,
    explanation: "x³/3-এ সীমা বসালে 1/3 − 0 = 1/3।",
    classId: "hsc",
    subjectId: "hmath1",
    chapterId: "hm1-10",
    topicId: "t-definite",
    difficulty: "easy",
    sentBy: person("stf_004"),
    sentAt: "2026-12-20T14:30:00+06:00",
  },
  {
    ...base,
    id: "rv_106",
    type: "short",
    text: "যোগজীকরণ ধ্রুবক কেন লেখা হয়?",
    explanation: "একই অন্তরজের অসংখ্য মূল ফাংশন থাকে, যারা শুধু একটা ধ্রুবকে আলাদা; তাই অনির্দিষ্ট যোগজে + c লেখা হয়।",
    classId: "hsc",
    subjectId: "hmath1",
    chapterId: "hm1-10",
    topicId: "t-substitution",
    difficulty: "medium",
    sentBy: person("stf_003"),
    sentAt: "2026-12-20T18:50:00+06:00",
  },
  {
    ...base,
    id: "rv_107",
    type: "mcq",
    text: "কোষের শক্তিঘর বলা হয় কোনটিকে?",
    options: ["রাইবোজোম", "মাইটোকন্ড্রিয়া", "গলজি বস্তু", "লাইসোজোম"],
    answer: 1,
    explanation: "মাইটোকন্ড্রিয়ায় শ্বসনের শেষ ধাপগুলো হয় আর সবচেয়ে বেশি ATP তৈরি হয়।",
    classId: "hsc",
    subjectId: "bio1",
    chapterId: "bio1-1",
    topicId: "t-organelle",
    board: "cumilla",
    year: 2023,
    difficulty: "easy",
    sentBy: person("stf_003"),
    sentAt: "2026-12-21T09:10:00+06:00",
  },
];

const item = (value: Omit<QbReviewBatch["items"][number], "parts">): QbReviewBatch["items"][number] => ({ ...value, parts: [] });

const batchSeed: QbReviewBatch[] = [
  {
    id: "job_45",
    fileName: "[বইয়ের নাম].pdf",
    pageFrom: 45,
    pageTo: 50,
    classId: "hsc",
    subjectId: "phy2",
    chapterId: "phy2-3",
    sentBy: person("stf_004"),
    sentAt: "2026-12-21T08:30:00+06:00",
    items: [
      item({
        id: "job_45_11",
        no: 11,
        page: 45,
        type: "mcq",
        text: "তড়িচ্চালক শক্তির একক কোনটি?",
        options: ["অ্যাম্পিয়ার", "ভোল্ট", "ওহম", "ওয়াট"],
        answer: 1,
        explanation: "তড়িচ্চালক শক্তি = কাজ ÷ আধান, একক J/C = ভোল্ট।",
        aiSolution: false,
        topicId: "t-ohm",
        board: "dhaka",
        year: 2023,
        difficulty: "easy",
        checks: [{ kind: "answerMatch", ok: true }, { kind: "solutionBook", ok: true }, { kind: "notInBank", ok: true }],
        similar: null,
      }),
      item({
        id: "job_45_12",
        no: 12,
        page: 45,
        type: "mcq",
        text: "একটি পরিবাহীর দৈর্ঘ্য দ্বিগুণ এবং প্রস্থচ্ছেদের ক্ষেত্রফল অর্ধেক করলে রোধ কত গুণ হবে?",
        options: ["২ গুণ", "৪ গুণ", "অর্ধেক", "একই থাকবে"],
        answer: 1,
        explanation: "R = ρL/A। নতুন রোধ = ρ(2L)/(A/2) = 4ρL/A = 4R।",
        aiSolution: true,
        topicId: "t-circuit",
        board: "rajshahi",
        year: 2024,
        difficulty: "medium",
        checks: [{ kind: "answerMatch", ok: true }, { kind: "solutionAi", ok: false }, { kind: "notInBank", ok: true }],
        similar: null,
      }),
      item({
        id: "job_45_13",
        no: 13,
        page: 45,
        type: "mcq",
        text: "চিত্রের বর্তনীতে E = 12 V, R₁ = 4 Ω, R₂ = 6 Ω, R₃ = 12 Ω। মোট তড়িৎপ্রবাহ কত?",
        options: ["1 A", "1.5 A", "2 A", "8 A"],
        answer: 1,
        explanation: "R₂ ও R₃ সমান্তরালে 4 Ω। মোট রোধ 4 + 4 = 8 Ω। I = 12/8 = 1.5 A।",
        aiSolution: false,
        topicId: "t-circuit",
        board: null,
        year: null,
        difficulty: "medium",
        checks: [{ kind: "blurry", ok: false, option: 3 }, { kind: "answerMatch", ok: true }, { kind: "notInBank", ok: true }],
        similar: null,
      }),
      item({
        id: "job_45_14",
        no: 14,
        page: 46,
        type: "mcq",
        text: "তড়িৎপ্রবাহের একক কী?",
        options: ["কুলম্ব", "অ্যাম্পিয়ার", "ভোল্ট", "ওহম"],
        answer: 1,
        explanation: "এক সেকেন্ডে এক কুলম্ব আধান গেলে প্রবাহ এক অ্যাম্পিয়ার।",
        aiSolution: false,
        topicId: "t-ohm",
        board: "dhaka",
        year: 2022,
        difficulty: "easy",
        checks: [{ kind: "answerMatch", ok: true }, { kind: "solutionBook", ok: true }, { kind: "similarInBank", ok: false }],
        similar: { text: "তড়িৎপ্রবাহের SI একক কোনটি?", board: "dhaka", year: 2022, status: "approved", score: 0.92 },
      }),
      item({
        id: "job_45_15",
        no: 15,
        page: 46,
        type: "mcq",
        text: "ওহমের সূত্র কোন শর্তে প্রযোজ্য?",
        options: ["তাপমাত্রা স্থির থাকলে", "চাপ স্থির থাকলে", "প্রবাহ স্থির থাকলে", "রোধ শূন্য হলে"],
        answer: 0,
        explanation: "তাপমাত্রা বদলালে রোধ বদলায়, তখন V ∝ I থাকে না।",
        aiSolution: false,
        topicId: "t-ohm",
        board: "cumilla",
        year: 2023,
        difficulty: "easy",
        checks: [{ kind: "answerMatch", ok: true }, { kind: "solutionBook", ok: true }, { kind: "notInBank", ok: true }],
        similar: null,
      }),
      item({
        id: "job_45_16",
        no: 16,
        page: 46,
        type: "mcq",
        text: "কির্শফের প্রথম সূত্র কোন রাশির সংরক্ষণ নির্দেশ করে?",
        options: ["শক্তি", "আধান", "ভরবেগ", "ভর"],
        answer: 1,
        explanation: "সংযোগ বিন্দুতে আসা আর যাওয়া প্রবাহ সমান, অর্থাৎ আধান জমে না বা হারায় না।",
        aiSolution: false,
        topicId: "t-kirchhoff",
        board: "jashore",
        year: 2024,
        difficulty: "medium",
        checks: [{ kind: "answerMatch", ok: true }, { kind: "solutionBook", ok: true }, { kind: "notInBank", ok: true }],
        similar: null,
      }),
      item({
        id: "job_45_17",
        no: 17,
        page: 46,
        type: "mcq",
        text: "রোধের উষ্ণতা সহগের একক কোনটি?",
        options: ["K", "K⁻¹", "Ω K⁻¹", "Ω K"],
        answer: 1,
        explanation: "α = (R₂ − R₁) / (R₁ × ΔT), তাই একক K⁻¹।",
        aiSolution: false,
        topicId: "t-circuit",
        board: null,
        year: null,
        difficulty: "medium",
        checks: [{ kind: "answerMatch", ok: true }, { kind: "solutionBook", ok: true }, { kind: "notInBank", ok: true }],
        similar: null,
      }),
      item({
        id: "job_45_18",
        no: 18,
        page: 46,
        type: "mcq",
        text: "শ্রেণি সমবায়ে রোধগুলোর মধ্যে কোন রাশি একই থাকে?",
        options: ["বিভব পার্থক্য", "তড়িৎপ্রবাহ", "শক্তি", "রোধ"],
        answer: 1,
        explanation: "শ্রেণি সমবায়ে একটাই পথ, তাই সব রোধে একই প্রবাহ।",
        aiSolution: false,
        topicId: "t-circuit",
        board: "sylhet",
        year: 2022,
        difficulty: "easy",
        checks: [{ kind: "answerMatch", ok: true }, { kind: "solutionBook", ok: true }, { kind: "notInBank", ok: true }],
        similar: null,
      }),
      ...fillerItems(),
    ],
  },
];

/** ব্যাচের বাকি সাধারণ প্রশ্ন (সব মিলেছে): ড্যাশবোর্ডের AI কাজের সংখ্যার সাথে মেলাতে (২৪টি, ২১টি ঠিক, ৩টি দেখতে হবে) */
function fillerItems(): QbReviewBatch["items"] {
  const rows: [string, string[], number, string, string | null, number | null][] = [
    ["তড়িৎ বর্তনীতে অ্যামিটার কীভাবে যুক্ত করা হয়?", ["শ্রেণিতে", "সমান্তরালে", "যেকোনোভাবে", "ভূমির সাথে"], 0, "t-circuit", "jashore", 2023],
    ["ভোল্টমিটারের রোধ কেমন হওয়া উচিত?", ["খুব কম", "খুব বেশি", "শূন্য", "অ্যামিটারের সমান"], 1, "t-circuit", "barishal", 2022],
    ["ওহমের সূত্রের V–I লেখচিত্র কেমন?", ["মূলবিন্দুগামী সরলরেখা", "অধিবৃত্ত", "বৃত্ত", "x-অক্ষের সমান্তরাল"], 0, "t-ohm", "cumilla", 2022],
    ["রোধের একক কোনটি?", ["ভোল্ট", "ওহম", "অ্যাম্পিয়ার", "সিমেন্স"], 1, "t-ohm", null, null],
    ["পরিবাহিতার একক কোনটি?", ["ওহম", "সিমেন্স", "ভোল্ট", "জুল"], 1, "t-ohm", "dinajpur", 2024],
    ["সমান্তরাল সমবায়ে কোন রাশি সব রোধে একই থাকে?", ["প্রবাহ", "বিভব পার্থক্য", "রোধ", "আধান"], 1, "t-circuit", "chattogram", 2023],
    ["দুটি 6 Ω রোধ সমান্তরালে যুক্ত করলে তুল্য রোধ কত?", ["12 Ω", "6 Ω", "3 Ω", "2 Ω"], 2, "t-circuit", "rajshahi", 2022],
    ["কির্শফের দ্বিতীয় সূত্র কোন রাশির সংরক্ষণ নির্দেশ করে?", ["আধান", "শক্তি", "ভরবেগ", "প্রবাহ"], 1, "t-kirchhoff", "dhaka", 2024],
    ["হুইটস্টোন ব্রিজ সাম্যাবস্থায় থাকলে গ্যালভানোমিটারে প্রবাহ কত?", ["সর্বোচ্চ", "শূন্য", "অসীম", "অর্ধেক"], 1, "t-kirchhoff", "sylhet", 2023],
    ["তাপমাত্রা বাড়লে ধাতব পরিবাহীর রোধ কী হয়?", ["কমে", "বাড়ে", "একই থাকে", "শূন্য হয়"], 1, "t-circuit", null, null],
    ["তড়িৎ ক্ষমতার একক কোনটি?", ["জুল", "ওয়াট", "ভোল্ট", "কুলম্ব"], 1, "t-ohm", "jashore", 2022],
    ["1 kWh সমান কত জুল?", ["3.6 × 10⁶ J", "3.6 × 10³ J", "1000 J", "60 J"], 0, "t-ohm", "cumilla", 2024],
    ["আপেক্ষিক রোধ কোনটির উপর নির্ভর করে না?", ["উপাদান", "তাপমাত্রা", "দৈর্ঘ্য", "পরিবাহীর ধরন"], 2, "t-circuit", "barishal", 2023],
    ["শান্ট কী কাজে ব্যবহার হয়?", ["গ্যালভানোমিটারকে অ্যামিটারে রূপান্তর", "ভোল্টমিটার বানাতে", "রোধ বাড়াতে", "বিভব মাপতে"], 0, "t-kirchhoff", "dhaka", 2023],
    ["অভ্যন্তরীণ রোধ r হলে কোষ থেকে সর্বোচ্চ প্রবাহ কখন পাওয়া যায়?", ["বহিঃরোধ শূন্য হলে", "বহিঃরোধ r হলে", "বহিঃরোধ অসীম হলে", "বহিঃরোধ 2r হলে"], 0, "t-kirchhoff", "chattogram", 2024],
    ["জুলের তাপীয় ক্রিয়ায় উৎপন্ন তাপ প্রবাহের কিসের সমানুপাতিক?", ["প্রবাহ", "প্রবাহের বর্গ", "প্রবাহের বর্গমূল", "প্রবাহের ঘন"], 1, "t-ohm", "sylhet", 2022],
  ];
  return rows.map(([text, options, answer, topicId, board, year], index) =>
    item({
      id: `job_45_${19 + index}`,
      no: 19 + index,
      page: 47 + Math.floor(index / 4),
      type: "mcq",
      text,
      options,
      answer,
      explanation: `সঠিক উত্তর ${["ক", "খ", "গ", "ঘ"][answer]}: ${options[answer]}।`,
      aiSolution: false,
      topicId,
      board,
      year,
      difficulty: "easy",
      checks: [{ kind: "answerMatch", ok: true }, { kind: "solutionBook", ok: true }, { kind: "notInBank", ok: true }],
      similar: null,
    })
  );
}

const escapeHtml = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const toHtml = <T extends { text: string; options: string[]; explanation: string; parts: string[] }>(value: T): T => ({
  ...value,
  text: escapeHtml(value.text),
  options: value.options.map(escapeHtml),
  explanation: escapeHtml(value.explanation),
  parts: value.parts.map(escapeHtml),
});

/** AI-এর একটা প্রশ্নে সন্দেহ আছে কিনা (কোনো মিলানো ঠিক না) — "দেখতে হবে"-তে আগে */
export const qbBatchDoubt = (value: { checks: { ok: boolean }[] }) => value.checks.some((check) => !check.ok);

export type QbReviewQueue = {
  questions: QbReviewQuestion[];
  /** অনুমোদন/বাদ বাকি থাকা প্রশ্ন নিয়ে ব্যাচ (সব শেষ বা পুরো ফেরত হলে তালিকায় নেই) */
  batches: QbReviewBatch[];
};

/** অনুমোদনের তালিকা: যা এখনো অনুমোদন বা ফেরত হয়নি; আলাদা প্রশ্ন পুরোনোটা আগে (অপেক্ষার ক্রমে) */
export async function getMockQbReviewQueue(user: StaffUser): Promise<QbReviewQueue> {
  void user; // Backend: Super Admin-এর সব, বাকিদের দায়িত্বের বিষয়
  const [state, reportFixes, aiBatches] = await Promise.all([getMockQbReviewState(), getMockQbReportFixesForReview(), getMockQbAiSentBatches()]);
  const done = new Set([...state.a, ...state.r.map((item) => item.id)]);
  // Q-05-এ Super Admin ছাড়া কেউ ঠিক করলে সেটাও বদলানো প্রশ্ন হিসেবে এখানে (লেখা আগেই HTML)
  const questions = [
    ...questionSeed
      .filter((question) => !done.has(question.id))
      .map((question) => ({ ...toHtml(question), before: question.before ? { ...toHtml(question.before), changed: question.before.changed } : null })),
    ...reportFixes.filter((question) => !done.has(question.id)),
  ]
    .sort((a, b) => a.sentAt.localeCompare(b.sentAt));
  // Q-06 থেকে পাঠানো ব্যাচের লেখা আগেই HTML (স্টুডিওর বদলসহ), তাই `toHtml` শুধু seed-এ
  const batches = [...batchSeed.map((batch) => ({ ...batch, items: batch.items.map(toHtml) })), ...aiBatches]
    .filter((batch) => !state.br.includes(batch.id))
    .map((batch) => {
      const handled = new Set([...(state.b[batch.id]?.a ?? []), ...(state.b[batch.id]?.d ?? [])]);
      return { ...batch, items: batch.items.filter((entry) => !handled.has(entry.id)) };
    })
    .filter((batch) => batch.items.length > 0);
  return { questions, batches };
}

export async function getMockQbReviewBatch(user: StaffUser, id: string): Promise<QbReviewBatch | null> {
  return (await getMockQbReviewQueue(user)).batches.find((batch) => batch.id === id) ?? null;
}

/** id দিয়ে আসল seed (server action-এ যাচাই) */
export function findMockQbReviewSeed(id: string) {
  return questionSeed.find((question) => question.id === id) ?? null;
}
/** Seed বা Q-05-এর ঠিক করা প্রশ্ন (server action-এ যাচাই; Q-05-এরটা cookie থেকে) */
export async function findMockQbReviewQuestion(id: string): Promise<QbReviewQuestion | null> {
  return findMockQbReviewSeed(id) ?? (await getMockQbReportFixesForReview()).find((question) => question.id === id) ?? null;
}
/** সব seed ব্যাচ (অনুমোদিত প্রশ্ন Q-02-এর bank-এ তোলার জন্য) */
export function getMockQbBatchSeeds(): readonly QbReviewBatch[] {
  return batchSeed;
}
export function findMockQbBatchSeed(id: string) {
  return batchSeed.find((batch) => batch.id === id) ?? null;
}
/** Seed বা Q-06 থেকে পাঠানো ব্যাচ (server action-এ যাচাই) */
export async function findMockQbBatch(id: string): Promise<QbReviewBatch | null> {
  return findMockQbBatchSeed(id) ?? (await getMockQbAiSentBatches()).find((batch) => batch.id === id) ?? null;
}

/**
 * Q-01 "ফেরত এসেছে"-তে যাওয়ার জন্য: এই user-এর পাঠানো যে প্রশ্ন অনুমোদনকারী ফেরত দিয়েছেন (Q04-Return)।
 * Q-01-এর editor সাধারণ লেখার ঘর, তাই এখানে সাধারণ লেখা (seed-এর লেখা HTML না)।
 */
export async function getMockQbReviewReturned(user: StaffUser): Promise<QbReturnedQuestion[]> {
  const state = await getMockQbReviewState();
  if (state.r.length === 0) return [];
  const t = await getTranslations("QbReview.return.reasons");
  const reasonText = (why: QbReturnReason[], note: string) => [why.map((reason) => t(reason)).join(", "), note].filter(Boolean).join(": ");
  return state.r
    .map((entry) => {
      const question = findMockQbReviewSeed(entry.id);
      if (!question || question.sentBy.id !== user.id || (question.type !== "mcq" && question.type !== "short" && question.type !== "knowledge" && question.type !== "comprehension")) return null;
      return {
        id: question.id,
        type: question.type,
        text: question.text,
        options: question.type === "mcq" ? question.options : [],
        answer: question.type === "mcq" ? question.answer : null,
        explanation: question.explanation,
        parts: [],
        classId: question.classId,
        subjectId: question.subjectId,
        chapterId: question.chapterId,
        topicId: question.topicId,
        reason: reasonText(entry.why, entry.note),
        returnedBy: entry.by,
        returnedAt: entry.at,
      } satisfies QbReturnedQuestion;
    })
    .filter((entry) => entry !== null);
}
