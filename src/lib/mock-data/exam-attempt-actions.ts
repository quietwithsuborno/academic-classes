"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { routes } from "@/config/site";
import { getMockExamToTake } from "./exam-attempt";
import {
  MOCK_EXAM_COOKIE_PREFIX,
  MOCK_EXAM_DONE_COOKIE_PREFIX,
  SUBMIT_GRACE_MS,
  cleanAnswers,
  mockSubmissionCookieValue,
} from "./exam-submission";
import { mockCookieOptions } from "./mock-session";

/**
 * "পরীক্ষা শুরু করো" (XM-B02): এখান থেকে সময় গোনা শুরু। আগেই শুরু করা থাকলে আগের সময়ই থাকে (অন্য tab/device-এও একই
 * পরীক্ষা, XM-B09)। Backend এলে `POST /me/exams/:id/attempt`।
 */
export async function mockStartExam(examId: string) {
  const toTake = await getMockExamToTake(examId);
  if (toTake && !toTake.attempt && toTake.availableSeconds > 0) {
    (await cookies()).set(MOCK_EXAM_COOKIE_PREFIX + examId, String(Date.now()), mockCookieOptions);
  }
  redirect(routes.takeExam(examId));
}

/**
 * জমা দাও (XM-B10) বা সময় শেষে নিজে জমা (XM-B11, `auto`)। `answers` = প্রশ্নের ক্রমে option-এর index, -1 = দাওনি;
 * `scriptPages` = CQ খাতার যে কয়টি পাতা server-এ উঠেছে (ছবিগুলো আগেই আলাদা করে upload হয়, XM-B06)।
 * একবারই: আগে জমা থাকলে বা grace পেরোলে কিছু বদলায় না। তারপর একই page — server তখন জমার পরের page দেখায় (XM-B12)।
 * Backend এলে `POST /me/exams/:id/submit`।
 */
export async function mockSubmitExam(examId: string, answers: number[], auto: boolean, scriptPages: number) {
  const toTake = await getMockExamToTake(examId);
  const now = Date.now();
  if (toTake?.attempt && now < Date.parse(toTake.attempt.endsAt) + SUBMIT_GRACE_MS) {
    const at = Math.min(now, Date.parse(toTake.attempt.endsAt));
    (await cookies()).set(
      MOCK_EXAM_DONE_COOKIE_PREFIX + examId,
      mockSubmissionCookieValue(
        at,
        cleanAnswers(toTake.exam, answers),
        auto,
        toTake.exam.setup.cqCount > 0 ? Math.min(Math.max(0, Math.floor(Number(scriptPages) || 0)), 100) : 0
      ),
      mockCookieOptions
    );
  }
  redirect(routes.takeExam(examId));
}
