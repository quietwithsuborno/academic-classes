// Mock: D-08 পরীক্ষা জমা (XM-B10–B13)। শুরু করার সময় `mock_exam_<examId>` cookie-তে, জমা দিলে উত্তর `mock_exam_done_<examId>`-এ
// (প্রশ্নের ক্রমে option-এর index, -1 = দাওনি)। নম্বর server-এ সঠিক উত্তরের সাথে মিলিয়ে, client-এ সঠিক উত্তর যায় না।
// সময় শেষের পর page বন্ধ থাকলে: আসল server শেষ সেভ করা উত্তর জমা করে (XM-B11); mock-এর কাছে device-এর উত্তর নেই, তাই ফাঁকা জমা।
// Backend এলে `POST /me/exams/:id/submit` আর `GET /me/exams/:id/attempt`।

import type { cookies } from "next/headers";
import type { LiveExam } from "@/lib/types";
import { getMockAnswerKey, getMockExamQuestions } from "./exam-questions";

export const MOCK_EXAM_COOKIE_PREFIX = "mock_exam_";
export const MOCK_EXAM_DONE_COOKIE_PREFIX = "mock_exam_done_";

/** সময় শেষের পরেও এতক্ষণ জমা নেওয়া হয় (দুর্বল internet-এ শেষ মুহূর্তের জমা, XM-B10); তারপর server নিজে জমা করে */
export const SUBMIT_GRACE_MS = 60_000;

type CookieStore = Awaited<ReturnType<typeof cookies>>;
type ExamWithoutSubmission = Omit<LiveExam, "submission">;

/** শুরু থেকে শেষ সময়: শুরু + পরীক্ষার সময়, তবে window শেষের পরে না */
export function attemptEnd(exam: ExamWithoutSubmission, startedAt: number): string {
  return new Date(Math.min(startedAt + exam.setup.durationMinutes * 60_000, Date.parse(exam.endsAt))).toISOString();
}

/** শুরু করার সময় (ms), শুরু না করলে null */
export function readAttemptStart(store: CookieStore, examId: string): number | null {
  const started = Number(store.get(MOCK_EXAM_COOKIE_PREFIX + examId)?.value);
  return Number.isFinite(started) && started > 0 ? started : null;
}

type StoredSubmission = { at: number; answers: number[]; auto: boolean; pages: number };

function readStored(store: CookieStore, examId: string): StoredSubmission | null {
  const raw = store.get(MOCK_EXAM_DONE_COOKIE_PREFIX + examId)?.value;
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<StoredSubmission>;
    if (typeof value.at !== "number" || !Array.isArray(value.answers)) return null;
    return { at: value.at, answers: value.answers.map(Number), auto: value.auto === true, pages: Math.max(0, Math.floor(Number(value.pages) || 0)) };
  } catch {
    return null;
  }
}

/** উত্তর ঠিক রূপে: প্রশ্নের ক্রমে ০–৩, বাকিগুলো -1 */
export function cleanAnswers(exam: { setup: { mcqCount: number } }, answers: unknown): number[] {
  const list = Array.isArray(answers) ? answers : [];
  return Array.from({ length: exam.setup.mcqCount }, (_, index) => {
    const value = list[index];
    return Number.isInteger(value) && value >= 0 && value <= 3 ? (value as number) : -1;
  });
}

/** নম্বর গোনা: সঠিকে প্রশ্নের নম্বর, ভুলে `negativePerWrong` কাটা, না দিলে ০ (FR-EXM-03) */
function gradeMcq(exam: ExamWithoutSubmission, answers: number[]) {
  const questions = getMockExamQuestions(exam);
  const key = getMockAnswerKey(exam);
  let correct = 0;
  let wrong = 0;
  let score = 0;
  for (const [index, question] of questions.entries()) {
    const answer = answers[index] ?? -1;
    if (answer < 0) continue;
    if (answer === key[question.id]) {
      correct += 1;
      score += question.marks;
    } else {
      wrong += 1;
      score -= exam.setup.negativePerWrong;
    }
  }
  const total = questions.reduce((sum, question) => sum + question.marks, 0);
  return {
    score: Math.max(0, Math.round(score * 100) / 100),
    total,
    correct,
    wrong,
    skipped: questions.length - correct - wrong,
    markPerCorrect: questions[0]?.marks ?? 1,
  };
}

/**
 * এই device-এর mock জমা: জমা দিলে তার নম্বর; শুরু করে সময় (+ grace) পেরিয়ে গেলে নিজে জমা (ফাঁকা)। কিছু না হলে null।
 * `now` = এখনকার সময় (ms)।
 */
export function mockSubmissionFromCookies(
  store: CookieStore,
  exam: ExamWithoutSubmission,
  now: number
): LiveExam["submission"] {
  let stored = readStored(store, exam.examId);
  if (!stored) {
    const started = readAttemptStart(store, exam.examId);
    if (started === null) return null;
    const end = Date.parse(attemptEnd(exam, started));
    if (now < end + SUBMIT_GRACE_MS) return null;
    stored = { at: end, answers: [], auto: true, pages: 0 };
  }
  const graded = exam.setup.mcqCount > 0 ? gradeMcq(exam, cleanAnswers(exam, stored.answers)) : null;
  return {
    submittedAt: new Date(stored.at).toISOString(),
    autoSubmitted: stored.auto,
    mcqScore: graded && { score: graded.score, total: graded.total },
    mcqBreakdown: graded && {
      correct: graded.correct,
      wrong: graded.wrong,
      skipped: graded.skipped,
      markPerCorrect: graded.markPerCorrect,
      negativePerWrong: exam.setup.negativePerWrong,
    },
    cqResultInDays: exam.setup.cqCount > 0 ? { min: 1, max: 2 } : null,
    cqPages: exam.setup.cqCount > 0 ? stored.pages : null,
  };
}

/** জমা cookie-র মান */
export function mockSubmissionCookieValue(at: number, answers: number[], auto: boolean, pages: number): string {
  return JSON.stringify({ at, answers, auto, pages } satisfies StoredSubmission);
}
