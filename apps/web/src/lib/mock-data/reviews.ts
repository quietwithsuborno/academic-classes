// Mock: student-এর নিজের কোর্স রিভিউ (D-17)। Backend এলে `/me/courses/:slug/review` (GET/PUT/DELETE)।
// কে দিতে পারে: ওই কোর্সে ভর্তি (enrolled) student, কমপক্ষে `reviewMinLectures`টা লেকচার শেষ হলে (কোর্সে কম থাকলে সবগুলো)।

import { cookies } from "next/headers";
import { openQuestionConfig } from "@/config/site";
import { allLectures, progressOf } from "@/lib/course-learning";
import type { MyCourseReview } from "@/lib/types";
import { getMockCourseLearning } from "./course-learning";
import { MOCK_REVIEW_COOKIE_PREFIX, decodeReview } from "./reviews-state";

export type ReviewEligibility =
  | { status: "not-enrolled" }
  | { status: "too-early"; required: number; remaining: number }
  | { status: "allowed" };

/** RV-B02: শেষ করা লেকচার গুনে */
export async function getMockReviewEligibility(courseSlug: string): Promise<ReviewEligibility> {
  const learning = await getMockCourseLearning(courseSlug);
  if (!learning || learning.access === "payment-pending") return { status: "not-enrolled" };
  const { completed, total } = progressOf(allLectures(learning));
  const required = Math.max(1, Math.min(openQuestionConfig.reviewMinLectures, total));
  return completed >= required ? { status: "allowed" } : { status: "too-early", required, remaining: required - completed };
}

/** এই কোর্সে নিজের রিভিউ (না থাকলে null) */
export async function getMockMyReview(courseSlug: string): Promise<MyCourseReview | null> {
  return decodeReview(courseSlug, (await cookies()).get(MOCK_REVIEW_COOKIE_PREFIX + courseSlug)?.value);
}
