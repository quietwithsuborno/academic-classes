// D-10: student এই browser-এ যা দেখেছে (mock cookie)। `lecture-progress.ts`-এর নমুনা অগ্রগতির উপরে বসে।
// নামের শুরু `mock_lecture_`, তাই logout আর "সব mock data মুছে ফেলো"-তে মোছে (`lecture-watch-state.ts`)।

import { MOCK_LECTURE_COOKIE_PREFIX } from "./lecture-watch-state";

export const MOCK_LECTURE_PROGRESS_COOKIE = `${MOCK_LECTURE_COOKIE_PREFIX}progress`;

export type StoredCourseProgress = {
  /** নতুন শেষ করা লেকচার */
  done: string[];
  /** লেকচার → কোন সেকেন্ডে থেমেছে */
  at: Record<string, number>;
  /** বিষয় → শেষ দেখা লেকচার */
  last: Record<string, string>;
  subject: string;
  /** শেষ কবে দেখেছে (ms) */
  seen: number;
};
export type StoredProgress = Record<string, StoredCourseProgress>;

/** আর্কাইভের ক্লাস কোথায় থেমেছে তা আলাদা নামে, যাতে কোর্সের অগ্রগতিতে না মেশে (D-243) */
export const archiveProgressKey = (courseSlug: string) => `archive:${courseSlug}`;

export function decodeProgress(value: string | undefined): StoredProgress {
  if (!value) return {};
  try {
    const data: unknown = JSON.parse(Buffer.from(value, "base64url").toString("utf8"));
    return data && typeof data === "object" ? (data as StoredProgress) : {};
  } catch {
    return {};
  }
}

export const encodeProgress = (progress: StoredProgress) =>
  Buffer.from(JSON.stringify(progress), "utf8").toString("base64url");
