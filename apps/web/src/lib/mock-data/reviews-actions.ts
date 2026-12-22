"use server";

import { cookies } from "next/headers";
import { openQuestionConfig } from "@/config/site";
import { getMockAccount } from "./auth";
import { mockCookieOptions } from "./mock-session";
import { getMockPageSettings } from "./pages";
import { getMockReviewEligibility } from "./reviews";
import { MOCK_REVIEW_COOKIE_PREFIX, encodeReview } from "./reviews-state";

// D-17 রিভিউ পাঠানো/বদলানো/মোছা (mock)। Client-এর যাচাই আবার এখানে (RV-B03)। Mock panel-এর
// "রিভিউ যাচ্ছে না" চালু থাকলে "failed" — লেখা client-এ থেকে যায় (RV-B08)।

export type ReviewInput = { rating: number; text: string; anonymous: boolean };
export type ReviewResult = { status: "saved" | "deleted" | "failed" | "invalid" | "not-allowed" };

export async function mockSaveReview(courseSlug: string, input: ReviewInput): Promise<ReviewResult> {
  if (!(await getMockAccount())) return { status: "not-allowed" };
  if ((await getMockReviewEligibility(courseSlug)).status !== "allowed") return { status: "not-allowed" };
  const rating = Number(input?.rating);
  const text = typeof input?.text === "string" ? input.text.trim() : "";
  if (![1, 2, 3, 4, 5].includes(rating) || [...text].length > openQuestionConfig.reviewMaxLength) return { status: "invalid" };
  if ((await getMockPageSettings()).reviewFail) return { status: "failed" };
  (await cookies()).set(
    MOCK_REVIEW_COOKIE_PREFIX + courseSlug,
    encodeReview({
      courseSlug,
      rating: rating as 1 | 2 | 3 | 4 | 5,
      text,
      anonymous: Boolean(input.anonymous),
      updatedAt: new Date().toISOString(),
    }),
    mockCookieOptions
  );
  return { status: "saved" };
}

export async function mockDeleteReview(courseSlug: string): Promise<ReviewResult> {
  if (!(await getMockAccount())) return { status: "not-allowed" };
  if ((await getMockPageSettings()).reviewFail) return { status: "failed" };
  (await cookies()).delete(MOCK_REVIEW_COOKIE_PREFIX + courseSlug);
  return { status: "deleted" };
}
