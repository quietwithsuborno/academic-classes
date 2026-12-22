// Mock: D-08 পরীক্ষা দেওয়া। কোন পরীক্ষা এখন দেওয়া যায়, কত সময় পাবে (দেরিতে এলে কম), আর শুরু করা হয়েছে কিনা।
// শুরু করার সময় cookie-তে (`mock_exam_<examId>`); backend এলে `POST /me/exams/:id/attempt` — শেষ সময় server ঠিক করে
// (XM-B07, Architecture D-45), phone-এর ঘড়ি বদলালে লাভ নেই। সময় এখনকার থেকে, তাই `await connection()`-এর পরে ডাকতে হবে।
// জমার অংশ `exam-submission.ts`-এ।

import { cookies } from "next/headers";
import type { LiveExam } from "@/lib/types";
import { attemptEnd, readAttemptStart } from "./exam-submission";
import { getMockLiveExams } from "./exams";

export type ExamToTake = {
  exam: LiveExam;
  /** এখন শুরু করলে কত সেকেন্ড পাবে: পরীক্ষার সময়, তবে window শেষের পরে না (XM-B02) */
  availableSeconds: number;
  /** দেরিতে এসেছে → পুরো সময় পাবে না */
  isLate: boolean;
  /** শুরু করে থাকলে: কখন শুরু আর কখন শেষ (ISO) */
  attempt: { startedAt: string; endsAt: string } | null;
};

/** লাইভ পরীক্ষা (চলছে, আসন্ন বা এইমাত্র জমা দেওয়া); না থাকলে null */
export async function getMockLiveExam(examId: string): Promise<LiveExam | null> {
  return (await getMockLiveExams()).find((item) => item.examId === examId) ?? null;
}

/**
 * এখন দেওয়া যায় এমন পরীক্ষা: window চলছে (বা শুরু করা পরীক্ষার জমার grace) আর জমা দেওয়া হয়নি। না হলে null।
 * শুরু করা পরীক্ষার সময় শেষ হলেও grace-এর মধ্যে ফেরত আসে — client তখন নিজে জমা দেয় (XM-B11)।
 */
export async function getMockExamToTake(examId: string): Promise<ExamToTake | null> {
  const now = Date.now();
  const exam = await getMockLiveExam(examId);
  if (!exam || exam.submission || Date.parse(exam.startsAt) > now) return null;

  const started = readAttemptStart(await cookies(), examId);
  const attempt = started === null ? null : { startedAt: new Date(started).toISOString(), endsAt: attemptEnd(exam, started) };
  // শুরু না করে window শেষ: আর দেওয়া যায় না
  if (!attempt && Date.parse(exam.endsAt) <= now) return null;

  const fullSeconds = exam.setup.durationMinutes * 60;
  const leftSeconds = Math.max(0, Math.floor((Date.parse(exam.endsAt) - now) / 1000));
  return { exam, availableSeconds: Math.min(fullSeconds, leftSeconds), isLate: leftSeconds < fullSeconds, attempt };
}

/** এখনকার সময় (ISO) — দেরিতে আসার বার্তায় "এখন [৮:৫০]" */
export function nowIso(): string {
  return new Date().toISOString();
}
