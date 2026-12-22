import type { MyCourseReview } from "@/lib/types";

// D-17 রিভিউয়ের mock cookie: কোর্স প্রতি আলাদা (`mock_review_<slug>`), ভেতরে base64url JSON — বাংলা ৫০০ অক্ষর
// URL-encode করলে ৪KB-র বেশি হয়, base64-এ ~২KB। `next/headers` ছাড়া, যাতে mock-session আর action দুই জায়গায় চলে।

export const MOCK_REVIEW_COOKIE_PREFIX = "mock_review_";

type Stored = { r: number; t: string; a: boolean; at: string };

export function encodeReview(review: MyCourseReview): string {
  const data: Stored = { r: review.rating, t: review.text, a: review.anonymous, at: review.updatedAt };
  return Buffer.from(JSON.stringify(data), "utf8").toString("base64url");
}

export function decodeReview(courseSlug: string, value: string | undefined): MyCourseReview | null {
  if (!value) return null;
  try {
    const data = JSON.parse(Buffer.from(value, "base64url").toString("utf8")) as Stored;
    if (![1, 2, 3, 4, 5].includes(data.r) || typeof data.t !== "string") return null;
    return {
      courseSlug,
      rating: data.r as MyCourseReview["rating"],
      text: data.t,
      anonymous: Boolean(data.a),
      updatedAt: data.at,
    };
  } catch {
    return null;
  }
}
