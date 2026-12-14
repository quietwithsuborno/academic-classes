"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { routes } from "@/config/site";
import { getMockLecturePracticeSeed } from "./exams";
import { cleanAnswers } from "./exam-submission";
import { mockCookieOptions } from "./mock-session";
import {
  MOCK_PRACTICE_COOKIE_PREFIX,
  type PracticeSet,
  getMockLecturePracticeSet,
  getMockPracticeState,
  getMockSavedSelfPracticeSet,
  getMockSelfPracticeSet,
  gradePractice,
  isMcqOnly,
  practiceStateCookieValue,
} from "./practice";

/** Client থেকে আসা key/query দিয়ে set আবার বানানো (client-এর কথায় বিশ্বাস না করে) */
async function findSet(key: string, query: string | null): Promise<PracticeSet | null> {
  if (query !== null) {
    const set = await getMockSelfPracticeSet(query);
    return set?.key === key ? set : null;
  }
  return (await getMockSavedSelfPracticeSet(key)) ?? (await getMockLecturePracticeSet(key, getMockLecturePracticeSeed));
}

/**
 * প্র্যাকটিস জমা (XM-B14): নম্বর server-এ, নিজের সর্বোচ্চ বদলায়। তারপর প্র্যাকটিসের নিজের URL-এ ফল
 * (নিজে বাছা প্র্যাকটিসেরও — key দিয়ে, যাতে "আবার দাও" আর সমাধানের ঠিকানা থাকে)।
 * `query` = নিজে বাছা প্র্যাকটিস প্রথমবার জমার সময় তার বাছাই; বাকি সময় null।
 * `attempt` = কততম বার: একই বারের জমা বারবার এলে (আবার চেষ্টা) একবারই নেয়।
 */
export async function mockSubmitPractice(key: string, query: string | null, attempt: number, answers: number[]) {
  const set = await findSet(key, query);
  if (!set || !isMcqOnly(set)) redirect(routes.practiceExams);
  const state = await getMockPracticeState(key);
  const fresh = attempt > state.attempt || (attempt === state.attempt && !state.result);
  if (fresh) {
    const clean = cleanAnswers(set.mcq, answers);
    const { score } = gradePractice(set, clean);
    const prevBest = state.best ?? set.seedBest;
    (await cookies()).set(
      MOCK_PRACTICE_COOKIE_PREFIX + key,
      practiceStateCookieValue({
        attempt,
        best: prevBest === null ? score : Math.max(prevBest, score),
        result: { answers: clean, at: Date.now(), prevBest },
        ...(set.query && { query: set.query }),
      }),
      mockCookieOptions
    );
  }
  redirect(routes.takePractice(key));
}

/** "আবার দাও": ফল সরিয়ে নতুন বার (device-এ নতুন key-তে ফাঁকা উত্তর); সর্বোচ্চ থাকে */
export async function mockRetryPractice(key: string) {
  const state = await getMockPracticeState(key);
  if (state.result) {
    (await cookies()).set(
      MOCK_PRACTICE_COOKIE_PREFIX + key,
      practiceStateCookieValue({ ...state, attempt: state.attempt + 1, result: null }),
      mockCookieOptions
    );
  }
  redirect(routes.takePractice(key));
}
