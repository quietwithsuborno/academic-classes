import type { QbDifficulty, QbQuestionType, QbStatus } from "@/lib/types";

// Q-02 সব প্রশ্নের filter (spec §৪, wireframe Q02-List): সব URL-এ, তাই পেছনে গেলে একই filter আর link ভাগ করা যায়।
// Server (তালিকা ছাঁকা) আর client (filter বার) দুজনেই এই এক জায়গা থেকে পড়ে-লেখে।

export const QB_FILTER_KEYS = ["q", "class", "subject", "chapter", "topic", "board", "year", "difficulty", "type", "status", "by"] as const;
export type QbFilterKey = (typeof QB_FILTER_KEYS)[number];
export type QbSort = "new" | "old" | "order";
export const QB_SORTS: readonly QbSort[] = ["new", "old", "order"];
export const QB_DIFFICULTIES: readonly QbDifficulty[] = ["easy", "medium", "hard"];
export const QB_TYPES: readonly QbQuestionType[] = ["mcq", "multi", "shared", "cq", "knowledge", "comprehension", "short", "math", "trueFalse"];
export const QB_STATUSES: readonly QbStatus[] = ["approved", "pending", "draft", "returned", "reported"];
/** বোর্ডের প্রশ্ন নয় (board = null) বাছার মান */
export const QB_NOT_BOARD = "none";

export type QbFilters = Record<QbFilterKey, string> & { sort: QbSort; page: number };

type Params = Record<string, string | string[] | undefined> | URLSearchParams;

function read(params: Params, key: string): string {
  const value = params instanceof URLSearchParams ? params.get(key) : params[key];
  const first = Array.isArray(value) ? value[0] : value;
  // অচেনা বা অনেক লম্বা মান বাদ (URL হাতে বদলানো যায়)
  return typeof first === "string" ? first.slice(0, 80) : "";
}

export function parseQbFilters(params: Params): QbFilters {
  const filters = Object.fromEntries(QB_FILTER_KEYS.map((key) => [key, read(params, key)])) as Record<QbFilterKey, string>;
  if (filters.difficulty && !QB_DIFFICULTIES.includes(filters.difficulty as QbDifficulty)) filters.difficulty = "";
  if (filters.type && !QB_TYPES.includes(filters.type as QbQuestionType)) filters.type = "";
  if (filters.status && !QB_STATUSES.includes(filters.status as QbStatus)) filters.status = "";
  if (filters.year && !/^\d{4}$/.test(filters.year)) filters.year = "";
  const sort = read(params, "sort") as QbSort;
  const page = Number.parseInt(read(params, "page"), 10);
  return { ...filters, sort: QB_SORTS.includes(sort) ? sort : "new", page: Number.isFinite(page) && page > 0 ? page : 1 };
}

/** URL-এর query (খালি মান আর শুরুর মান বাদ) */
export function qbFiltersToQuery(filters: QbFilters): string {
  const query = new URLSearchParams();
  for (const key of QB_FILTER_KEYS) if (filters[key]) query.set(key, filters[key]);
  if (filters.sort !== "new") query.set("sort", filters.sort);
  if (filters.page > 1) query.set("page", String(filters.page));
  const text = query.toString();
  return text ? `?${text}` : "";
}

/** কয়টা filter চালু (খোঁজা আর সাজানো বাদে) — ছোট screen-এ "ফিল্টার (৩)" */
export function countQbFilters(filters: QbFilters): number {
  return QB_FILTER_KEYS.filter((key) => key !== "q" && filters[key] !== "").length;
}
