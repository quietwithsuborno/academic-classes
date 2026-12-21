// Q-07 প্রশ্নপত্রের হিসাব (spec §৯): নিয়ম থেকে bank-এর প্রশ্ন বাছা, পূর্ণমান, সময়, একটা প্রশ্ন বদলানো।
// Server (প্রশ্নপত্র বানানো) আর client (নিয়মের পাতায় "bank-এ আছে", "বদলে দিন") দুই জায়গায় একই হিসাব, তাই এখানে,
// কোনো `Date`/random ছাড়া: এলোমেলো করা হয় দেওয়া `seed` থেকে (একই seed = একই প্রশ্নপত্র)।
// Backend এলে বাছাই server-এ হবে (`POST /qb/papers`), নিয়ম একই।

import type { QbDifficulty, QbPaperQuestion, QbPaperRules, QbPaperSection, QbPaperTypeRule, QbQuestionType } from "@/lib/types";

export const QB_DIFFICULTIES: readonly QbDifficulty[] = ["easy", "medium", "hard"];

/** কত মিনিট লাগে (admin বদলাতে পারেন, `qbPaperSettings.minutes`) */
export type QbPaperMinutes = { mcq: number; cq: number; other: number };

/** উত্তর দিতে হবে কয়টা (সৃজনশীলে বাছা যায়, বাকিগুলোতে সবগুলো) */
export const qbAnswerCount = (rule: Pick<QbPaperTypeRule, "count" | "answer">) => Math.min(rule.count, rule.answer ?? rule.count);

/** পূর্ণমান: প্রতিটা ধরনে (উত্তর দিতে হবে কয়টা) × নম্বর */
export function qbPaperMarks(types: Pick<QbPaperTypeRule, "count" | "answer" | "marks">[]): number {
  return types.reduce((sum, rule) => sum + qbAnswerCount(rule) * rule.marks, 0);
}

/** পরীক্ষার সময় (মিনিট): MCQ প্রতিটা, সৃজনশীল উত্তর দিতে হবে এমন প্রতিটা, বাকিগুলো প্রতিটা */
export function qbPaperMinutes(types: Pick<QbPaperTypeRule, "type" | "count" | "answer">[], minutes: QbPaperMinutes): number {
  return types.reduce((sum, rule) => {
    if (rule.type === "mcq") return sum + rule.count * minutes.mcq;
    if (rule.type === "cq") return sum + qbAnswerCount(rule) * minutes.cq;
    return sum + rule.count * minutes.other;
  }, 0);
}

/** নিয়মে যে প্রশ্ন নেওয়া যায় (বাছা অধ্যায়, দরকার হলে আমার আগের পরীক্ষার প্রশ্ন বাদ) */
export function qbPaperCandidates(rules: Pick<QbPaperRules, "chapterIds" | "topicIds" | "skipMine">, pool: QbPaperQuestion[], mine: string[]) {
  const chapters = new Set(rules.chapterIds);
  const topics = new Set(rules.topicIds);
  const skip = rules.skipMine ? new Set(mine) : null;
  return pool.filter(
    (question) => chapters.has(question.chapterId) && (topics.size === 0 || topics.has(question.topicId)) && !skip?.has(question.id)
  );
}

/** প্রতিটা ধরনে কয়টা লাগবে আর কয়টা আছে */
export function qbPaperAvailability(rules: QbPaperRules, pool: QbPaperQuestion[], mine: string[]) {
  const candidates = qbPaperCandidates(rules, pool, mine);
  return rules.types.map((rule) => ({ type: rule.type, need: rule.count, have: candidates.filter((question) => question.type === rule.type).length }));
}

// ছোট deterministic random (mulberry32): একই seed = একই ক্রম
function random(seed: number) {
  let value = seed >>> 0;
  return () => {
    value = (value + 0x6d2b79f5) >>> 0;
    let t = value;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function shuffled<T>(list: T[], seed: number): T[] {
  const next = random(seed);
  const out = [...list];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(next() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** কঠিনতার ভাগে কয়টা (মোট ঠিক রাখতে মধ্যম বাকিটা) */
export function qbDifficultyQuota(count: number, mix: QbPaperRules["mix"]): Record<QbDifficulty, number> {
  const easy = Math.round((count * mix.easy) / 100);
  const hard = Math.min(count - easy, Math.round((count * mix.hard) / 100));
  return { easy, medium: count - easy - hard, hard };
}

function pick(rule: QbPaperTypeRule, rules: QbPaperRules, candidates: QbPaperQuestion[], seed: number): string[] {
  let list = shuffled(candidates, seed);
  // বোর্ডের প্রশ্ন আগে: এলোমেলো করার পরে স্থির sort, তাই বোর্ডেরগুলোর ভেতরেও এলোমেলো
  if (rules.boardFirst) list = [...list].sort((a, b) => Number(b.board !== null) - Number(a.board !== null));
  const chosen: QbPaperQuestion[] = [];
  const take = (question: QbPaperQuestion) => {
    chosen.push(question);
    list = list.filter((item) => item.id !== question.id);
  };
  // প্রতি টপিক থেকে অন্তত একটা (জায়গা থাকা পর্যন্ত)
  if (rules.eachTopic) {
    for (const topic of new Set(list.map((question) => question.topicId))) {
      if (chosen.length >= rule.count) break;
      const first = list.find((question) => question.topicId === topic);
      if (first) take(first);
    }
  }
  const quota = qbDifficultyQuota(rule.count, rules.mix);
  for (const level of QB_DIFFICULTIES) {
    const already = chosen.filter((question) => question.difficulty === level).length;
    for (const question of list.filter((item) => item.difficulty === level).slice(0, Math.max(0, quota[level] - already))) {
      if (chosen.length < rule.count) take(question);
    }
  }
  // ভাগমতো না মিললে বাকি জায়গা যেকোনো কঠিনতার প্রশ্নে
  for (const question of [...list]) {
    if (chosen.length >= rule.count) break;
    take(question);
  }
  // প্রশ্নপত্রে অধ্যায়ের ক্রমে, অধ্যায়ের ভেতরে সহজ থেকে কঠিন
  const chapterRank = (question: QbPaperQuestion) => rules.chapterIds.indexOf(question.chapterId);
  return chosen
    .sort((a, b) => chapterRank(a) - chapterRank(b) || QB_DIFFICULTIES.indexOf(a.difficulty) - QB_DIFFICULTIES.indexOf(b.difficulty))
    .map((question) => question.id);
}

export type QbPaperBuild = { ok: true; sections: QbPaperSection[] } | { ok: false; short: { type: QbQuestionType; need: number; have: number }[] };

/** নিয়ম থেকে প্রশ্নপত্র; কোনো ধরনে প্রশ্ন কম পড়লে কোনটায় কয়টা কম */
export function qbBuildPaper(rules: QbPaperRules, pool: QbPaperQuestion[], mine: string[], seed: number): QbPaperBuild {
  const short = qbPaperAvailability(rules, pool, mine).filter((item) => item.have < item.need);
  if (short.length > 0) return { ok: false, short };
  const candidates = qbPaperCandidates(rules, pool, mine);
  const sections = rules.types.map((rule, index) => ({
    type: rule.type,
    marks: rule.marks,
    answer: rule.type === "cq" ? qbAnswerCount(rule) : null,
    ids: pick(rule, rules, candidates.filter((question) => question.type === rule.type), seed + index * 7919),
    replaced: [],
  }));
  return { ok: true, sections };
}

/** একটা অংশ আবার বাছা ("সব আবার বাছুন"): একই নিয়ম, নতুন seed; বাদ দেওয়াগুলোও ফেরে (নিয়মের সংখ্যা) */
export function qbRepickSection(rules: QbPaperRules, section: QbPaperSection, pool: QbPaperQuestion[], mine: string[], seed: number): string[] {
  const rule = rules.types.find((item) => item.type === section.type) ?? { type: section.type, count: section.ids.length, marks: section.marks, answer: section.answer };
  const candidates = qbPaperCandidates(rules, pool, mine).filter((question) => question.type === section.type);
  return pick(rule, rules, candidates, seed);
}

/**
 * একটা প্রশ্নের জায়গায় আরেকটা ("বদলে দিন", নিবিড়): একই ধরন, প্রশ্নপত্রে নেই আর আগে বাদ দেওয়া না।
 * আগে একই অধ্যায় আর চাওয়া কঠিনতা (না বললে একই কঠিনতা), না পেলে একই অধ্যায়, না পেলে যেকোনো।
 */
export function qbReplacement(
  question: QbPaperQuestion,
  rules: QbPaperRules,
  pool: QbPaperQuestion[],
  mine: string[],
  exclude: Set<string>,
  level: QbDifficulty = question.difficulty
): QbPaperQuestion | null {
  const candidates = qbPaperCandidates(rules, pool, mine).filter((item) => item.type === question.type && !exclude.has(item.id));
  return (
    candidates.find((item) => item.chapterId === question.chapterId && item.difficulty === level) ??
    candidates.find((item) => item.difficulty === level) ??
    candidates.find((item) => item.chapterId === question.chapterId) ??
    candidates[0] ??
    null
  );
}

/** সেট খ: প্রশ্নের ক্রম আলাদা (একই প্রশ্ন, স্থির এলোমেলো ক্রম) */
export function qbSetOrder(ids: string[], set: number): string[] {
  return set === 0 ? ids : shuffled(ids, 104729 * set + ids.length);
}

// ---------- অনলাইন পরীক্ষার তারিখ (Q07-Publish-এর calendar) ----------
// তারিখ "YYYY-MM-DD" লেখা হিসেবে (বাংলাদেশের দিন); হিসাব UTC-তে, তাই computer-এর time zone লাগে না।

const toUtc = (key: string) => {
  const [y, m, d] = key.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
};
const fromUtc = (time: number) => new Date(time).toISOString().slice(0, 10);

/** মাসের প্রথম দিন ("2026-12-01") থেকে `delta` মাস পরের প্রথম দিন */
export function qbMonthShift(monthKey: string, delta: number): string {
  const [y, m] = monthKey.split("-").map(Number);
  return fromUtc(Date.UTC(y, m - 1 + delta, 1));
}

/** মাসের ঘর: শনিবার থেকে সপ্তাহ (বাংলাদেশে সপ্তাহ শনিবারে শুরু), মাসের বাইরের ঘর null */
export function qbMonthGrid(monthKey: string): (string | null)[][] {
  const first = toUtc(monthKey.slice(0, 7) + "-01");
  const [y, m] = monthKey.split("-").map(Number);
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const lead = (new Date(first).getUTCDay() + 1) % 7; // শনি = ০
  const cells: (string | null)[] = [...Array.from({ length: lead }, () => null), ...Array.from({ length: days }, (_, i) => fromUtc(first + i * 86_400_000))];
  while (cells.length % 7) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, row) => cells.slice(row * 7, row * 7 + 7));
}

/** দিন ধরে ISO সময় (বাংলাদেশ +06:00), তারিখ-সময় দেখানোর helper-এ দিতে */
export const qbDhakaIso = (date: string, time = "12:00") => `${date}T${time}:00+06:00`;

/** "08:00" থেকে "21:00" পর্যন্ত প্রতি ৩০ মিনিট */
export function qbHalfHours(from: string, to: string): string[] {
  const minutes = (value: string) => Number(value.slice(0, 2)) * 60 + Number(value.slice(3));
  const out: string[] = [];
  for (let value = minutes(from); value <= minutes(to); value += 30) {
    out.push(`${String(Math.floor(value / 60)).padStart(2, "0")}:${String(value % 60).padStart(2, "0")}`);
  }
  return out;
}
