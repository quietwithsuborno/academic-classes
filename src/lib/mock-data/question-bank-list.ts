import { QB_NOT_BOARD, type QbFilters } from "@/lib/qb-filters";
import type { QbBankQuestion, QbDifficulty, QbQuestionType, QbSource, QbStatus, StaffRole, StaffUser } from "@/lib/types";
import { cookies } from "next/headers";
import { qbListSettings } from "@/config/site";
import { MOCK_QB_BANK_COOKIE } from "./question-bank";
import { getMockQbAddedQuestions } from "./question-bank-added";
import { getMockQbCatalog, getMockQbTypeRows, qbTopicPlaces } from "./question-bank-catalog";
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
  "t-measure": ["phy1", "phy1-1"],
  "t-velocity": ["phy1", "phy1-3"],
  "t-freefall": ["phy1", "phy1-3"],
  "t-projectile": ["phy1", "phy1-3"],
  "t-newton": ["phy1", "phy1-4"],
  "t-energy": ["phy1", "phy1-5"],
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
  // Q-07 প্রশ্নপত্রের জন্য (অনুমোদিত, পদার্থবিজ্ঞান ১ম পত্রের অধ্যায় ১–৫): নিয়ম দিলে প্রশ্নপত্র বানানোর মতো প্রশ্ন
  { text: "নিচের কোনটি ভেক্টর রাশি?", type: "mcq", topic: "t-kinds", board: ["dhaka", 2024], difficulty: "easy", status: "approved", by: "stf_004", source: "ai", options: ["কাজ", "দ্রুতি", "ত্বরণ", "তাপমাত্রা"], answer: 2, explanation: "ত্বরণের মান ও দিক দুটোই আছে।" },
  { text: "দুটি ভেক্টরের লব্ধি সর্বোচ্চ হয় কখন?", type: "mcq", topic: "t-resultant", board: ["cumilla", 2024], difficulty: "medium", status: "approved", by: "stf_003", source: "manual", options: ["তারা লম্ব হলে", "একই দিকে হলে", "বিপরীত দিকে হলে", "120° কোণে থাকলে"], answer: 1, explanation: "α = 0° হলে R = P + Q, যা সর্বোচ্চ।" },
  { text: "5 N ও 12 N মানের দুটি বল পরস্পর লম্বভাবে ক্রিয়া করলে লব্ধি কত?", type: "mcq", topic: "t-resultant", board: ["sylhet", 2023], difficulty: "easy", status: "approved", by: "stf_004", source: "ai", options: ["7 N", "13 N", "17 N", "60 N"], answer: 1, explanation: "R = √(5² + 12²) = 13 N।" },
  { text: "একটি ভেক্টরকে কয়টি উপাংশে বিভাজন করা যায়?", type: "mcq", topic: "t-resolution", difficulty: "easy", status: "approved", by: "stf_002", source: "excel", options: ["দুটি", "তিনটি", "চারটি", "অসংখ্য"], answer: 3, explanation: "যেকোনো সংখ্যক উপাংশে বিভাজন করা যায়।" },
  { text: "10 N বল অনুভূমিকের সাথে 30° কোণে ক্রিয়া করলে উল্লম্ব উপাংশ কত?", type: "mcq", topic: "t-resolution", board: ["rajshahi", 2025], difficulty: "medium", status: "approved", by: "stf_004", source: "ai", options: ["5 N", "8.66 N", "10 N", "0 N"], answer: 0, explanation: "উল্লম্ব উপাংশ = 10 sin 30° = 5 N।" },
  { text: "i · i-এর মান কত?", type: "mcq", topic: "t-dot", difficulty: "easy", status: "approved", by: "stf_003", source: "manual", options: ["0", "1", "i", "k"], answer: 1, explanation: "একই একক ভেক্টরের স্কেলার গুণফল 1।" },
  { text: "i × j-এর মান কোনটি?", type: "mcq", topic: "t-cross", board: ["barishal", 2024], difficulty: "medium", status: "approved", by: "stf_004", source: "ai", options: ["0", "1", "k", "−k"], answer: 2, explanation: "ডান হাতি নিয়মে i × j = k।" },
  { text: "নদীতে সবচেয়ে কম সময়ে পার হতে নৌকা কোন দিকে চালাতে হয়?", type: "mcq", topic: "t-river", board: ["jashore", 2024], difficulty: "hard", status: "approved", by: "stf_004", source: "ai", options: ["স্রোতের দিকে", "স্রোতের বিপরীতে", "স্রোতের লম্বভাবে", "স্রোতের সাথে 45°-এ"], answer: 2, explanation: "লম্বভাবে চালালে পার হওয়ার বেগ সর্বোচ্চ, তাই সময় সবচেয়ে কম।" },
  { text: "A × B = 0 হলে A ও B-এর মধ্যবর্তী কোণ কত হতে পারে?", type: "mcq", topic: "t-cross", board: ["chattogram", 2023], difficulty: "hard", status: "approved", by: "stf_003", source: "manual", options: ["45°", "90°", "180°", "60°"], answer: 2, explanation: "sin 180° = 0, তাই সমান্তরাল বা বিপরীত সমান্তরাল হলে গুণফল শূন্য।" },
  { text: "একটি বস্তুকে খাড়া উপরে নিক্ষেপ করলে সর্বোচ্চ উচ্চতায় এর বেগ কত?", type: "mcq", topic: "t-freefall", board: ["dhaka", 2023], difficulty: "easy", status: "approved", by: "stf_004", source: "ai", options: ["শূন্য", "g", "সর্বোচ্চ", "আদি বেগের অর্ধেক"], answer: 0, explanation: "সর্বোচ্চ উচ্চতায় বস্তু মুহূর্তের জন্য থামে।" },
  { text: "প্রক্ষেপকের সর্বোচ্চ পাল্লার জন্য নিক্ষেপ কোণ কত হতে হয়?", type: "mcq", topic: "t-projectile", board: ["rajshahi", 2024], difficulty: "hard", status: "approved", by: "stf_004", source: "ai", options: ["30°", "45°", "60°", "90°"], answer: 1, explanation: "R = u² sin 2θ / g, sin 2θ = 1 হলে θ = 45°।" },
  { text: "সুষম ত্বরণে চলমান বস্তুর বেগ-সময় লেখচিত্র কেমন হয়?", type: "mcq", topic: "t-velocity", difficulty: "easy", status: "approved", by: "stf_003", source: "manual", options: ["সরলরেখা", "অধিবৃত্ত", "বৃত্ত", "অনুভূমিক রেখা"], answer: 0, explanation: "v = u + at, যা সময়ের রৈখিক ফাংশন।" },
  { text: "বেগ-সময় লেখচিত্রের ঢাল কী নির্দেশ করে?", type: "mcq", topic: "t-velocity", board: ["sylhet", 2024], difficulty: "easy", status: "approved", by: "stf_002", source: "excel", options: ["সরণ", "ত্বরণ", "দ্রুতি", "বল"], answer: 1, explanation: "ঢাল = Δv/Δt = ত্বরণ।" },
  { text: "স্থির অবস্থা থেকে 2 m/s² ত্বরণে 5 s চললে বস্তুর বেগ কত?", type: "mcq", topic: "t-velocity", board: ["cumilla", 2025], difficulty: "easy", status: "approved", by: "stf_004", source: "ai", options: ["2.5 m/s", "7 m/s", "10 m/s", "25 m/s"], answer: 2, explanation: "v = 0 + 2 × 5 = 10 m/s।" },
  { text: "মুক্তভাবে পড়ন্ত বস্তু প্রথম সেকেন্ডে কত দূরত্ব অতিক্রম করে? (g = 9.8 m/s²)", type: "mcq", topic: "t-freefall", board: ["dinajpur", 2023], difficulty: "medium", status: "approved", by: "stf_004", source: "ai", options: ["4.9 m", "9.8 m", "19.6 m", "2.45 m"], answer: 0, explanation: "h = ½gt² = ½ × 9.8 × 1 = 4.9 m।" },
  { text: "পড়ন্ত বস্তুর ক্ষেত্রে কোনটি স্থির থাকে?", type: "mcq", topic: "t-freefall", difficulty: "easy", status: "approved", by: "stf_003", source: "manual", options: ["বেগ", "ত্বরণ", "ভরবেগ", "গতিশক্তি"], answer: 1, explanation: "বায়ুর বাধা না থাকলে ত্বরণ g স্থির।" },
  { text: "প্রক্ষেপকের সর্বোচ্চ উচ্চতায় বেগের কোন উপাংশ শূন্য হয়?", type: "mcq", topic: "t-projectile", board: ["barishal", 2023], difficulty: "medium", status: "approved", by: "stf_004", source: "ai", options: ["অনুভূমিক", "উল্লম্ব", "দুটোই", "কোনোটিই না"], answer: 1, explanation: "সর্বোচ্চ উচ্চতায় উল্লম্ব বেগ শূন্য, অনুভূমিক বেগ থাকে।" },
  { text: "প্রক্ষেপকের গতিপথ কেমন?", type: "mcq", topic: "t-projectile", board: ["jashore", 2025], difficulty: "easy", status: "approved", by: "stf_002", source: "excel", options: ["সরলরেখা", "বৃত্তাকার", "অধিবৃত্তাকার", "উপবৃত্তাকার"], answer: 2, explanation: "y = x tan θ − gx²/(2u² cos² θ), যা অধিবৃত্ত।" },
  { text: "30° ও 60° কোণে একই বেগে নিক্ষিপ্ত দুটি প্রক্ষেপকের পাল্লার অনুপাত কত?", type: "mcq", topic: "t-projectile", board: ["dhaka", 2025], difficulty: "hard", status: "approved", by: "stf_004", source: "ai", options: ["1 : 1", "1 : 2", "2 : 1", "1 : √3"], answer: 0, explanation: "sin 60° = sin 120°, তাই পাল্লা সমান।" },
  { text: "গড় বেগ শূন্য হলেও গড় দ্রুতি শূন্য নাও হতে পারে কেন?", type: "mcq", topic: "t-velocity", board: ["chattogram", 2024], difficulty: "medium", status: "approved", by: "stf_003", source: "manual", options: ["সরণ শূন্য হলেও অতিক্রান্ত দূরত্ব শূন্য নয়", "সময় শূন্য", "ত্বরণ শূন্য", "বল শূন্য"], answer: 0, explanation: "যাত্রা শুরুর বিন্দুতে ফিরে এলে সরণ শূন্য, কিন্তু দূরত্ব শূন্য নয়।" },
  { text: "একটি গাড়ি 20 m/s থেকে সুষম মন্দনে 4 s-এ থামে। মন্দন কত?", type: "mcq", topic: "t-velocity", board: ["rajshahi", 2023], difficulty: "medium", status: "approved", by: "stf_004", source: "ai", options: ["4 m/s²", "5 m/s²", "80 m/s²", "16 m/s²"], answer: 1, explanation: "a = (0 − 20)/4 = −5 m/s²।" },
  { text: "উপরে নিক্ষিপ্ত বস্তু ওঠা আর নামায় সময় কেমন লাগে? (বায়ুর বাধা নেই)", type: "mcq", topic: "t-freefall", board: ["sylhet", 2025], difficulty: "hard", status: "approved", by: "stf_002", source: "excel", options: ["ওঠায় বেশি", "নামায় বেশি", "সমান", "ভরের ওপর নির্ভর করে"], answer: 2, explanation: "একই ত্বরণে একই দূরত্ব, তাই সময় সমান।" },
  { text: "SI পদ্ধতিতে মৌলিক রাশি কয়টি?", type: "mcq", topic: "t-measure", board: ["dhaka", 2023], difficulty: "easy", status: "approved", by: "stf_003", source: "manual", options: ["৫টি", "৬টি", "৭টি", "৮টি"], answer: 2, explanation: "দৈর্ঘ্য, ভর, সময়, তড়িৎপ্রবাহ, তাপমাত্রা, পদার্থের পরিমাণ, দীপন তীব্রতা।" },
  { text: "নিউটনের দ্বিতীয় সূত্র থেকে কোনটি পাওয়া যায়?", type: "mcq", topic: "t-newton", board: ["cumilla", 2023], difficulty: "easy", status: "approved", by: "stf_004", source: "ai", options: ["F = ma", "F = mv", "P = mv²", "W = Fs"], answer: 0, explanation: "বল = ভরবেগের পরিবর্তনের হার = ma।" },
  { text: "ক্ষমতার একক কোনটি?", type: "mcq", topic: "t-energy", board: ["barishal", 2025], difficulty: "easy", status: "approved", by: "stf_002", source: "excel", options: ["জুল", "ওয়াট", "নিউটন", "প্যাসকেল"], answer: 1, explanation: "ক্ষমতা = কাজ/সময়, একক ওয়াট।" },
  { text: "দুটি ভেক্টরের মধ্যবর্তী কোণ কত হলে লব্ধি সর্বনিম্ন হয়?", type: "mcq", topic: "t-resultant", board: ["barishal", 2025], difficulty: "medium", status: "approved", by: "stf_004", source: "ai", options: ["0°", "90°", "180°", "60°"], answer: 2, explanation: "α = 180° হলে R = |P − Q|, যা সর্বনিম্ন।" },
  { text: "A = 3i + 4j ভেক্টরের মান কত?", type: "mcq", topic: "t-kinds", difficulty: "medium", status: "approved", by: "stf_003", source: "manual", options: ["5", "7", "1", "25"], answer: 0, explanation: "|A| = √(3² + 4²) = 5।" },
  { text: "একটি ভেক্টরকে একটি স্কেলার দিয়ে গুণ করলে কী পাওয়া যায়?", type: "mcq", topic: "t-kinds", board: ["dinajpur", 2025], difficulty: "easy", status: "approved", by: "stf_002", source: "excel", options: ["স্কেলার", "ভেক্টর", "শূন্য", "একক ভেক্টর"], answer: 1, explanation: "স্কেলার গুণে মান বদলায়, ফল ভেক্টরই থাকে।" },
  { text: "A · B = AB হলে A ও B-এর মধ্যবর্তী কোণ কত?", type: "mcq", topic: "t-dot", board: ["dhaka", 2022], difficulty: "medium", status: "approved", by: "stf_004", source: "ai", options: ["0°", "90°", "180°", "45°"], answer: 0, explanation: "cos α = 1, তাই α = 0°।" },
  { text: "|A × B| = A · B হলে মধ্যবর্তী কোণ কত?", type: "mcq", topic: "t-cross", board: ["sylhet", 2024], difficulty: "hard", status: "approved", by: "stf_003", source: "manual", options: ["30°", "45°", "60°", "90°"], answer: 1, explanation: "sin α = cos α, তাই α = 45°।" },
  { text: "স্রোতের অনুকূলে নৌকার লব্ধি বেগ কত? (নৌকা 4 m/s, স্রোত 2 m/s)", type: "mcq", topic: "t-river", board: ["cumilla", 2025], difficulty: "easy", status: "approved", by: "stf_004", source: "ai", options: ["2 m/s", "4 m/s", "6 m/s", "8 m/s"], answer: 2, explanation: "একই দিকে, তাই 4 + 2 = 6 m/s।" },
  { text: "সমবেগে চলমান বস্তুর ত্বরণ কত?", type: "mcq", topic: "t-velocity", board: ["barishal", 2022], difficulty: "easy", status: "approved", by: "stf_002", source: "excel", options: ["শূন্য", "ধ্রুব", "বাড়ে", "কমে"], answer: 0, explanation: "বেগ বদলায় না, তাই ত্বরণ শূন্য।" },
  { text: "u আদিবেগে খাড়া উপরে নিক্ষিপ্ত বস্তুর সর্বোচ্চ উচ্চতা কত?", type: "mcq", topic: "t-freefall", board: ["chattogram", 2022], difficulty: "medium", status: "approved", by: "stf_004", source: "ai", options: ["u/g", "u²/g", "u²/2g", "2u/g"], answer: 2, explanation: "v² = u² − 2gh, v = 0 হলে h = u²/2g।" },
  { text: "অনুভূমিকভাবে নিক্ষিপ্ত বস্তুর অনুভূমিক বেগ কেমন থাকে?", type: "mcq", topic: "t-projectile", board: ["dhaka", 2024], difficulty: "medium", status: "approved", by: "stf_003", source: "manual", options: ["বাড়ে", "কমে", "ধ্রুব", "শূন্য হয়"], answer: 2, explanation: "অনুভূমিকে কোনো বল নেই, তাই বেগ ধ্রুব।" },
  { text: "দুটি বল P ও Q একটি বিন্দুতে α কোণে ক্রিয়া করছে।", type: "cq", topic: "t-resultant", board: ["dhaka", 2024], difficulty: "medium", status: "approved", by: "stf_004", source: "ai", parts: ["লব্ধি বল কাকে বলে?", "লব্ধির মান কোণের ওপর কীভাবে নির্ভর করে? ব্যাখ্যা করো।", "P = Q = 10 N এবং α = 60° হলে লব্ধি নির্ণয় করো।", "α কত হলে লব্ধি যেকোনো একটি বলের সমান হবে? বিশ্লেষণ করো।"] },
  { text: "A = 3i + 4j এবং B = 4i − 3j দুটি ভেক্টর।", type: "cq", topic: "t-dot", board: ["rajshahi", 2023], difficulty: "medium", status: "approved", by: "stf_003", source: "manual", parts: ["স্কেলার গুণফল কাকে বলে?", "দুটি ভেক্টর লম্ব হওয়ার শর্ত ব্যাখ্যা করো।", "A ও B-এর মান নির্ণয় করো।", "A ও B পরস্পর লম্ব কিনা যাচাই করো।"] },
  { text: "একটি নদীর প্রস্থ 400 m, স্রোতের বেগ 3 m/s, নৌকার বেগ 5 m/s।", type: "cq", topic: "t-river", board: ["sylhet", 2025], difficulty: "hard", status: "approved", by: "stf_004", source: "ai", parts: ["আপেক্ষিক বেগ কী?", "সোজা ওপারে যেতে নৌকা কোণ করে চালাতে হয় কেন?", "সোজা ওপারে পৌঁছাতে কত সময় লাগবে নির্ণয় করো।", "সবচেয়ে কম সময়ে পার হলে নৌকা কত দূরে নামবে? বিশ্লেষণ করো।"] },
  { text: "একটি বলের মান 20 N, যা অনুভূমিকের সাথে 30° কোণে ক্রিয়া করে।", type: "cq", topic: "t-resolution", board: ["cumilla", 2024], difficulty: "easy", status: "approved", by: "stf_002", source: "excel", parts: ["উপাংশ কাকে বলে?", "লম্ব উপাংশ কেন সবচেয়ে কাজের, ব্যাখ্যা করো।", "অনুভূমিক ও উল্লম্ব উপাংশ নির্ণয় করো।", "কোণ 60° করলে কোন উপাংশ বাড়বে? বিশ্লেষণ করো।"] },
  { text: "একটি গাড়ি স্থির অবস্থা থেকে 2 m/s² সুষম ত্বরণে 10 s চলে, তারপর সুষম বেগে চলে।", type: "cq", topic: "t-velocity", board: ["dhaka", 2023], difficulty: "easy", status: "approved", by: "stf_004", source: "ai", parts: ["সুষম ত্বরণ কাকে বলে?", "বেগ-সময় লেখচিত্রের নিচের ক্ষেত্রফল কী নির্দেশ করে?", "10 s পরে গাড়ির বেগ নির্ণয় করো।", "প্রথম 20 s-এ মোট দূরত্ব নির্ণয় করে লেখচিত্রে দেখাও।"] },
  { text: "একটি বলকে 49 m/s বেগে খাড়া উপরে নিক্ষেপ করা হলো।", type: "cq", topic: "t-freefall", board: ["jashore", 2024], difficulty: "medium", status: "approved", by: "stf_003", source: "manual", parts: ["অভিকর্ষজ ত্বরণ কী?", "সর্বোচ্চ উচ্চতায় ত্বরণ শূন্য নয় কেন?", "সর্বোচ্চ উচ্চতা নির্ণয় করো।", "বলটি কত সময় পর নিক্ষেপ বিন্দুতে ফিরবে? বিশ্লেষণ করো।"] },
  { text: "একটি বস্তুকে 20 m/s বেগে অনুভূমিকের সাথে 30° কোণে নিক্ষেপ করা হলো।", type: "cq", topic: "t-projectile", board: ["chattogram", 2025], difficulty: "hard", status: "approved", by: "stf_004", source: "ai", parts: ["প্রক্ষেপক কাকে বলে?", "প্রক্ষেপকের গতিপথ অধিবৃত্তাকার কেন?", "বিচরণকাল নির্ণয় করো।", "কোণ 60° করলে পাল্লা একই থাকবে কিনা বিশ্লেষণ করো।"] },
  { text: "দুটি ট্রেন একই লাইনে বিপরীত দিক থেকে 15 m/s ও 25 m/s বেগে আসছে, দূরত্ব 2 km।", type: "cq", topic: "t-velocity", board: ["dinajpur", 2024], difficulty: "medium", status: "approved", by: "stf_002", source: "excel", parts: ["আপেক্ষিক বেগ কাকে বলে?", "বিপরীতমুখী দুটি বস্তুর আপেক্ষিক বেগ যোগ হয় কেন?", "কত সময় পর ট্রেন দুটি মিলিত হবে?", "একই দিকে চললে সময় কত হতো? তুলনা করো।"] },
  { text: "একটি পাথর 80 m উঁচু দালানের ছাদ থেকে ছেড়ে দেওয়া হলো।", type: "cq", topic: "t-freefall", board: ["barishal", 2024], difficulty: "easy", status: "approved", by: "stf_004", source: "ai", parts: ["মুক্তভাবে পড়ন্ত বস্তু কী?", "ভারী আর হালকা বস্তু একসাথে পড়ে কেন?", "মাটিতে পৌঁছানোর সময় নির্ণয় করো।", "মাটিতে আঘাতের বেগ নির্ণয় করে শক্তির সংরক্ষণ দিয়ে যাচাই করো।"] },
  { text: "5 kg ভরের একটি বস্তুর ওপর 20 N বল 4 s ক্রিয়া করে।", type: "cq", topic: "t-newton", board: ["rajshahi", 2024], difficulty: "medium", status: "approved", by: "stf_003", source: "manual", parts: ["বল কাকে বলে?", "ঘাত ও ভরবেগের পরিবর্তন সমান কেন?", "বস্তুর ত্বরণ নির্ণয় করো।", "4 s পরে বস্তুর ভরবেগ নির্ণয় করো।"] },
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

/**
 * Q-03-এ Super Admin-এর সরাসরি সেভ (নতুন প্রশ্ন, বা পুরোনোর বদল — একই id): ছোট নামে, লেখা সাধারণ আর ছোট করা,
 * কারণ cookie-তে জায়গা কম (শেষের `QB_ADDED_MAX`টা থাকে)। Backend-এ `POST/PUT /qb/questions`।
 */
export type QbAddedRecord = {
  id: string;
  ty: QbQuestionType;
  tx: string;
  op: string[];
  an: number | null;
  ex: string;
  pt: string[];
  t: string;
  bd: string | null;
  yr: number | null;
  df: QbDifficulty;
  by: string;
  at: string;
  /** নিজের বানানো ধরনের id (Q-08) */
  ct?: string;
};
export const QB_ADDED_MAX = 8;

/** Mock-এ bank-এর বদল (টপিক বদল, মোছা, টপিকের ক্রম, Super Admin-এর হাতে লেখা) cookie-তে; backend এলে এগুলো DB-তে */
export type QbBankChanges = { topics: Record<string, string>; deleted: string[]; order: Record<string, string[]>; added: QbAddedRecord[] };

export async function getMockQbBankChanges(): Promise<QbBankChanges> {
  try {
    const value = JSON.parse((await cookies()).get(MOCK_QB_BANK_COOKIE)?.value ?? "{}") as Partial<QbBankChanges>;
    return {
      topics: value.topics && typeof value.topics === "object" ? value.topics : {},
      deleted: Array.isArray(value.deleted) ? value.deleted.filter((id) => typeof id === "string") : [],
      order: value.order && typeof value.order === "object" ? value.order : {},
      added: Array.isArray(value.added) ? value.added.filter((item) => item && typeof item.id === "string" && typeof item.t === "string") : [],
    };
  } catch {
    return { topics: {}, deleted: [], order: {}, added: [] };
  }
}

/** টপিকের id থেকে [বিষয়, অধ্যায়] (Q-08-এ যোগ করা টপিকসহ; মোছা টপিকে null) */
export async function findMockQbTopicPlace(topicId: string): Promise<[string, string] | null> {
  return qbTopicPlaces(await getMockQbCatalog()).get(topicId) ?? null;
}

/**
 * Cookie-র বদল বসানো bank (মোছাগুলো বাদ)। টপিকের ভেতরে ক্রম আবার গোনা হয় (১ থেকে):
 * সেভ করা ক্রম আগে, তারপর টপিকের নিজের বাকি প্রশ্ন, আর অন্য টপিক থেকে সরিয়ে আনা প্রশ্ন সবার শেষে (Q2-3-এর dialog-এর কথা)।
 */
export async function getMockQbBank(): Promise<QbBankQuestion[]> {
  const [changes, catalog, extra, typeRows] = await Promise.all([getMockQbBankChanges(), getMockQbCatalog(), getMockQbAddedQuestions(), getMockQbTypeRows()]);
  const places = qbTopicPlaces(catalog);
  // Super Admin-এর হাতে লেখা (Q-03): নতুন হলে যোগ, পুরোনো id হলে সেই প্রশ্নের জায়গায়
  const written = new Map<string, QbBankQuestion>();
  for (const record of changes.added) {
    const place = places.get(record.t);
    if (!place) continue;
    const base = bank.find((question) => question.id === record.id);
    const author = person(record.by);
    written.set(record.id, {
      id: record.id,
      type: record.ty,
      text: record.tx,
      options: record.op,
      answer: record.an,
      explanation: record.ex,
      parts: record.pt,
      classId: "hsc",
      subjectId: place[0],
      chapterId: place[1],
      topicId: record.t,
      board: record.bd,
      year: record.yr,
      difficulty: record.df,
      status: "approved",
      source: base?.source ?? "manual",
      addedBy: base?.addedBy ?? author,
      addedAt: base?.addedAt ?? record.at,
      approvedBy: base?.approvedBy ?? null,
      approvedAt: base?.approvedAt ?? record.at,
      usedInExams: base?.usedInExams ?? 0,
      order: 0,
      ...(() => {
        const custom = record.ct ? typeRows.find((row) => row.custom && row.id === record.ct) : undefined;
        return custom ? { customType: { id: custom.id, name: custom.name ?? "" } } : {};
      })(),
    });
  }
  // অনুমোদিত (Q-04) আর AI-এর সরাসরি সেভ (Q-06): যে টপিক মুছে গেছে তার প্রশ্ন বাদ
  const known = extra.filter((question) => question.topicId && places.has(question.topicId));
  const list = [...bank.map((question) => written.get(question.id) ?? question), ...[...written.values()].filter((question) => !bank.some((item) => item.id === question.id)), ...known]
    .filter((question) => !changes.deleted.includes(question.id))
    .map((question) => {
      const topicId = changes.topics[question.id];
      const placeOf = topicId ? places.get(topicId) : undefined;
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

/** Filter, সাজানো আর পাতা ভাগ (server-এ)। `subjectIds` দিলে শুধু সেই বিষয়ের (Teacher-এর নিজের course) */
export async function getMockQbBankPage(filters: QbFilters, subjectIds?: string[]): Promise<QbBankPage> {
  const list = (await getMockQbBank()).filter((question) => (!subjectIds || subjectIds.includes(question.subjectId)) && matches(question, filters));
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
