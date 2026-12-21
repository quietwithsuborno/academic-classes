import { cookies } from "next/headers";
import type { QbExamBatch, QbPaper, QbPaperQuestion, StaffUser } from "@/lib/types";
import { getMockQbCatalog } from "./question-bank-catalog";
import { getMockQbBank } from "./question-bank-list";

// Q-07 প্রশ্নপত্রের mock (spec §৯, wireframe Q07-Rules/Paper/Pin/Publish/Published)। Backend এলে:
//   প্রশ্নের জোগান   → `GET /qb/papers/pool?subject=` (অনুমোদিত প্রশ্ন; বাছাই server-এ)
//   বানানো           → `POST /qb/papers` (নিয়ম; server প্রশ্ন বাছে)
//   বদল (ক্রম, বদলে দিন, বাদ) → `PATCH /qb/papers/:id`
//   অনলাইন পরীক্ষা    → `POST /qb/papers/:id/exam` (খসড়া বা প্রকাশ; প্রকাশে প্রশ্নপত্রের কপি, D-250)
// Mock-এ প্রতিজনের একটাই প্রশ্নপত্র, cookie `mock_qb_papers`-এ (staff id ধরে)। Cookie ছোট রাখতে প্রকাশ হওয়া
// পরীক্ষার কপিতে শুধু প্রশ্নের id আর ক্রম রাখা (backend-এ পুরো লেখার কপি, যাতে bank বদলালেও পরীক্ষা না বদলায়)।

export const MOCK_QB_PAPERS_COOKIE = "mock_qb_papers";

/** প্রকাশ হওয়া পরীক্ষা: প্রশ্নপত্রের কপি (id-এর ক্রম) */
export type QbPublishedExam = { name: string; date: string; start: string; batchId: string; ids: string[] };
type Entry = { paper: QbPaper | null; exams: QbPublishedExam[] };
type State = Record<string, Entry>;

async function readState(): Promise<State> {
  try {
    const parsed = JSON.parse((await cookies()).get(MOCK_QB_PAPERS_COOKIE)?.value ?? "null") as unknown;
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as State) : {};
  } catch {
    return {};
  }
}

export async function getMockQbPaperEntry(user: StaffUser): Promise<Entry> {
  const entry = (await readState())[user.id] ?? { paper: null, exams: [] };
  if (!entry.paper) return entry;
  // নিয়মে মোছা অধ্যায়/টপিক থাকলে বাদ (Q-08-এ পরে মোছা হলে "আবার বানান"-এ ভুল নাম না দেখায়)
  const subject = (await getMockQbCatalog()).subjects.find((item) => item.id === entry.paper?.rules.subjectId);
  const chapters = new Set(subject?.chapters.map((chapter) => chapter.id) ?? []);
  const topics = new Set(subject?.chapters.flatMap((chapter) => chapter.topics.map((topic) => topic.id)) ?? []);
  const rules = entry.paper.rules;
  return {
    ...entry,
    paper: {
      ...entry.paper,
      rules: { ...rules, chapterIds: rules.chapterIds.filter((id) => chapters.has(id)), topicIds: rules.topicIds.filter((id) => topics.has(id)) },
    },
  };
}

/** Server action থেকে: এই জনের প্রশ্নপত্র বা পরীক্ষা বদলে cookie-তে রাখা */
export async function mockQbPaperState(user: StaffUser) {
  const state = await readState();
  return {
    entry: state[user.id] ?? { paper: null, exams: [] },
    save: (entry: Entry) => JSON.stringify({ ...state, [user.id]: entry }),
  };
}

/** নমুনা: আগের পরীক্ষায় আসা প্রশ্ন ("আমার আগের পরীক্ষায় আসা প্রশ্ন বাদ দিন" দেখাতে) */
const EARLIER_EXAM_IDS = ["bq_001", "bq_011", "bq_027"];

/** আমার আগের পরীক্ষায় আসা প্রশ্ন (নমুনা + এখানে প্রকাশ করা পরীক্ষা) */
export function mockQbMyExamQuestionIds(entry: Entry): string[] {
  return [...new Set([...EARLIER_EXAM_IDS, ...entry.exams.flatMap((exam) => exam.ids)])];
}

/** প্রশ্নপত্রে যাওয়ার মতো প্রশ্ন: অনুমোদিত (ভুল জানানো প্রশ্ন ঠিক না হওয়া পর্যন্ত বাদ) */
export async function getMockQbPaperPool(): Promise<QbPaperQuestion[]> {
  return (await getMockQbBank())
    .filter((question) => question.status === "approved" && question.chapterId && question.topicId)
    .sort((a, b) => a.order - b.order)
    .map((question) => ({
      id: question.id,
      type: question.type,
      text: question.text,
      options: question.options,
      answer: question.answer,
      explanation: question.explanation,
      parts: question.parts,
      subjectId: question.subjectId,
      chapterId: question.chapterId ?? "",
      topicId: question.topicId ?? "",
      difficulty: question.difficulty,
      board: question.board,
      year: question.year,
    }));
}

/** কোন ব্যাচ পরীক্ষা দেবে (mock; backend-এ বিষয়ের course-এর ব্যাচ) */
export const QB_EXAM_BATCHES: QbExamBatch[] = [
  { id: "b-hsc27-phy", name: "HSC ২০২৭ · পদার্থবিজ্ঞান ব্যাচ", students: 185 },
  { id: "b-hsc26-phy", name: "HSC ২০২৬ · পদার্থবিজ্ঞান ব্যাচ", students: 142 },
  { id: "b-hsc27-all", name: "HSC ২০২৭ · সব শিক্ষার্থী", students: 326 },
];
