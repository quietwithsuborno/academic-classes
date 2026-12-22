// Mock: D-08 প্র্যাকটিস (XM-B14, B15)। লেকচারের প্র্যাকটিস (id = লেকচারের id) আর নিজে বাছা প্র্যাকটিস (D-04-এর filter থেকে)।
// Timer নেই, যতবার খুশি; ভুলে কাটা নেই। এই device-এর ফল `mock_practice_<key>` cookie-তে: কততম বার, শেষ জমার উত্তর,
// নিজের সর্বোচ্চ; নিজে বাছা প্র্যাকটিসে বাছাইটাও (query), যাতে পরে একই প্রশ্ন আবার বানানো যায়।
// Backend এলে `GET /me/practice/:id`, `POST /me/practice/:id/submit` (Assessment context)।

import { cookies } from "next/headers";
import type { CourseLecture, LocalizedText, QuestionKind, SelfPractice } from "@/lib/types";
import { getMockAccount } from "./auth";
import { getMockQuestionBank, getMockSubjectChapters } from "./course-subjects";
import { type ExamRef, getMockAnswerKey, getMockExamQuestions } from "./exam-questions";

export const MOCK_PRACTICE_COOKIE_PREFIX = "mock_practice_";
/** নিজে বাছা প্র্যাকটিসের key-র শুরু */
const SELF_PREFIX = "spn_";

type CookieStore = Awaited<ReturnType<typeof cookies>>;

export type PracticeState = {
  /** কততম বার দিচ্ছে (আবার দিলে বাড়ে; device-এর উত্তরের key আলাদা হয়) */
  attempt: number;
  /** এই device-এ নিজের সর্বোচ্চ */
  best: number | null;
  /** শেষ জমা; "আবার দাও" চাপলে null */
  result: { answers: number[]; at: number; prevBest: number | null } | null;
  /** নিজে বাছা প্র্যাকটিসের বাছাই (URL-এর query) */
  query?: string;
};

export type PracticeSet = {
  key: string;
  kind: "lecture" | "self";
  courseSlug: string;
  subjectId: string;
  subjectName: LocalizedText;
  /** লেকচারের: "অধ্যায় ৩ · লেকচার ২: নাম"-এর অংশ */
  lecture: { chapterNumber: number; chapterTitle: LocalizedText; lectureNumber: number; title: LocalizedText } | null;
  chapterNumbers: number[];
  /** প্রশ্নের ধরন আর সংখ্যা; শুধু MCQ হলে জমা ও নম্বর আছে */
  kinds: { kind: QuestionKind; count: number }[];
  /** MCQ অংশ (প্রশ্ন বানাতে ও নম্বর গুনতে) */
  mcq: ExamRef;
  /** ডেটার নমুনা সর্বোচ্চ (D-04-এর তালিকার), device-এর না */
  seedBest: number | null;
  /** নিজে বাছা হলে query */
  query: string | null;
};

const QUESTION_KINDS: QuestionKind[] = ["creative", "mcq", "short", "knowledge", "comprehension", "math"];

function readState(store: CookieStore, key: string): PracticeState {
  const empty: PracticeState = { attempt: 1, best: null, result: null };
  const raw = store.get(MOCK_PRACTICE_COOKIE_PREFIX + key)?.value;
  if (!raw) return empty;
  try {
    const value = JSON.parse(raw) as Partial<PracticeState>;
    return {
      attempt: Number.isInteger(value.attempt) && (value.attempt as number) > 0 ? (value.attempt as number) : 1,
      best: typeof value.best === "number" ? value.best : null,
      result:
        value.result && Array.isArray(value.result.answers) && typeof value.result.at === "number"
          ? { answers: value.result.answers.map(Number), at: value.result.at, prevBest: value.result.prevBest ?? null }
          : null,
      ...(typeof value.query === "string" && { query: value.query }),
    };
  } catch {
    return empty;
  }
}

export async function getMockPracticeState(key: string): Promise<PracticeState> {
  return readState(await cookies(), key);
}

export function practiceStateCookieValue(state: PracticeState): string {
  return JSON.stringify(state);
}

function mcqRef(key: string, subjectId: string, count: number): ExamRef {
  return {
    examId: key,
    subjectId,
    setup: { format: "mcq", mcqCount: count, cqCount: 0, totalMarks: count, durationMinutes: 0, negativePerWrong: 0 },
  };
}

async function enrolledCourses(): Promise<string[]> {
  const account = await getMockAccount();
  return account?.account === "student" ? account.enrolled : [];
}

/** লেকচারের প্র্যাকটিস; `seedPractice` = D-04/D-09-এর প্রশ্নসংখ্যা আর সেরা নম্বর */
export async function getMockLecturePracticeSet(
  lectureId: string,
  seedPractice: (lecture: CourseLecture) => { questionCount: number; bestScore: number | null } | null
): Promise<PracticeSet | null> {
  for (const courseSlug of await enrolledCourses()) {
    for (const subject of getMockSubjectChapters(courseSlug)) {
      for (const [chapterIndex, chapter] of subject.chapters.entries()) {
        const lectureIndex = chapter.lectures.findIndex((lecture) => lecture.id === lectureId);
        if (lectureIndex < 0) continue;
        const lecture = chapter.lectures[lectureIndex];
        const seed = seedPractice(lecture);
        if (!seed) return null;
        return {
          key: lectureId,
          kind: "lecture",
          courseSlug,
          subjectId: subject.id,
          subjectName: subject.name,
          lecture: { chapterNumber: chapterIndex + 1, chapterTitle: chapter.title, lectureNumber: lectureIndex + 1, title: lecture.title },
          chapterNumbers: [chapterIndex + 1],
          kinds: [{ kind: "mcq", count: seed.questionCount }],
          mcq: mcqRef(`practice_${lectureId}`, subject.id, seed.questionCount),
          seedBest: seed.bestScore,
          query: null,
        };
      }
    }
  }
  return null;
}

/** ছোট, স্থির key: একই বাছাই = একই প্রশ্ন আর একই ফল */
function hashKey(text: string): string {
  let hash = 5381;
  for (const char of text) hash = (hash * 33 + char.charCodeAt(0)) >>> 0;
  return SELF_PREFIX + hash.toString(36);
}

/**
 * নিজে বাছা প্র্যাকটিস, D-04-এর filter-এর query থেকে (`course`, `subject`, `chapters`, `questions`)।
 * `questions` = "mcq:20,creative:2" বা বোর্ড কাঠামো "board:creative,mcq"। ভুল বা অন্যের কোর্স হলে null।
 */
export async function getMockSelfPracticeSet(query: string): Promise<PracticeSet | null> {
  const params = new URLSearchParams(query);
  const courseSlug = params.get("course") ?? "";
  if (!(await enrolledCourses()).includes(courseSlug)) return null;
  const subject = getMockQuestionBank([courseSlug]).find((item) => item.id === params.get("subject"));
  if (!subject) return null;
  const chapterIds = (params.get("chapters") ?? "").split(",");
  const chapterNumbers = subject.chapters.filter((chapter) => chapterIds.includes(chapter.id)).map((chapter) => chapter.number);
  if (chapterNumbers.length === 0) return null;

  const raw = params.get("questions") ?? "";
  let kinds: { kind: QuestionKind; count: number }[];
  if (raw.startsWith("board:")) {
    const keep = raw.slice("board:".length).split(",");
    kinds = (["creative", "short", "mcq"] as const)
      .filter((kind) => keep.includes(kind))
      .map((kind) => ({ kind, count: subject.boardCounts[kind] }));
  } else {
    kinds = raw.split(",").flatMap((part) => {
      const [kind, count] = part.split(":");
      const value = Math.min(100, Math.floor(Number(count)));
      return QUESTION_KINDS.includes(kind as QuestionKind) && value > 0 ? [{ kind: kind as QuestionKind, count: value }] : [];
    });
  }
  if (kinds.length === 0) return null;

  const key = hashKey(params.toString());
  const mcqCount = kinds.find((item) => item.kind === "mcq")?.count ?? 0;
  return {
    key,
    kind: "self",
    courseSlug,
    subjectId: subject.id,
    subjectName: subject.name,
    lecture: null,
    chapterNumbers,
    kinds,
    mcq: mcqRef(key, subject.id, mcqCount),
    seedBest: null,
    query: params.toString(),
  };
}

/** `takePractice(id)`-এর id নিজে বাছা প্র্যাকটিসের হলে, cookie-তে রাখা বাছাই থেকে আবার বানানো */
export async function getMockSavedSelfPracticeSet(key: string): Promise<PracticeSet | null> {
  if (!key.startsWith(SELF_PREFIX)) return null;
  const { query } = await getMockPracticeState(key);
  const set = query ? await getMockSelfPracticeSet(query) : null;
  return set?.key === key ? set : null;
}

/** শুধু MCQ হলে জমা ও নম্বর আছে; অন্য ধরন থাকলে খাতায় লিখে নিজে মেলানো (XM-B15) */
export function isMcqOnly(set: PracticeSet): boolean {
  return set.kinds.every((item) => item.kind === "mcq");
}

/** নম্বর: সঠিকে ১, ভুলে কাটা নেই */
export function gradePractice(set: PracticeSet, answers: number[]) {
  const questions = getMockExamQuestions(set.mcq);
  const key = getMockAnswerKey(set.mcq);
  let correct = 0;
  let wrong = 0;
  for (const [index, question] of questions.entries()) {
    const answer = answers[index] ?? -1;
    if (answer < 0) continue;
    if (answer === key[question.id]) correct += 1;
    else wrong += 1;
  }
  return { score: correct, total: questions.length, correct, wrong, skipped: questions.length - correct - wrong };
}

/** D-04: লেকচারের প্র্যাকটিসের সেরা নম্বর, এই device-এর ফল মিলিয়ে */
export function bestWithDevice(store: CookieStore, key: string, seedBest: number | null): number | null {
  const { best } = readState(store, key);
  if (best === null) return seedBest;
  return seedBest === null ? best : Math.max(best, seedBest);
}

/** এই device-এ জমা দেওয়া সব প্র্যাকটিস (লেকচারের আর নিজে বাছা) আর কখন: "আজকের কাজ" (D-01) আর ভুলের খাতা (D-19) */
export async function getMockDevicePracticeResults(): Promise<{ key: string; at: number }[]> {
  const store = await cookies();
  return store.getAll().flatMap(({ name }) => {
    if (!name.startsWith(MOCK_PRACTICE_COOKIE_PREFIX)) return [];
    const key = name.slice(MOCK_PRACTICE_COOKIE_PREFIX.length);
    const { result } = readState(store, key);
    return result ? [{ key, at: result.at }] : [];
  });
}

/** D-04-এর "দেওয়া প্র্যাকটিস": এই device-এ নিজে বাছা প্র্যাকটিস যেগুলো জমা হয়েছে */
export async function getMockDeviceSelfPractices(): Promise<SelfPractice[]> {
  const store = await cookies();
  const items: SelfPractice[] = [];
  for (const { name } of store.getAll()) {
    if (!name.startsWith(MOCK_PRACTICE_COOKIE_PREFIX + SELF_PREFIX)) continue;
    const key = name.slice(MOCK_PRACTICE_COOKIE_PREFIX.length);
    const state = readState(store, key);
    if (!state.result || !state.query) continue;
    const set = await getMockSelfPracticeSet(state.query);
    if (!set) continue;
    const graded = gradePractice(set, state.result.answers);
    items.push({
      id: key,
      courseSlug: set.courseSlug,
      subjectId: set.subjectId,
      chapterNumbers: set.chapterNumbers,
      questions: set.kinds,
      difficulties: (new URLSearchParams(state.query).get("levels") ?? "").split(",").filter(
        (level): level is SelfPractice["difficulties"][number] => level === "easy" || level === "medium" || level === "hard"
      ),
      takenAt: new Date(state.result.at).toISOString(),
      score: { score: graded.score, total: graded.total },
    });
  }
  return items;
}
