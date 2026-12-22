// Course-এর filter-এর নিয়ম এক জায়গায় (D-67): home-এর কোর্সসমূহ আর P-02 দুটোই এখান থেকে।
// P-02-এর URL: /courses?grade=ssc&price=free (L-B04)। "সব" মানে parameter নেই।

import { routes } from "@/config/site";

export type PriceFilter = "all" | "free" | "paid";

export const PRICE_FILTERS: PriceFilter[] = ["all", "free", "paid"];

/** URL-এর লেখা থেকে নিরাপদে PriceFilter; অচেনা কিছু হলে "all" */
export function parsePriceFilter(value: string | null): PriceFilter {
  return value === "free" || value === "paid" ? value : "all";
}

/** URL-এর শ্রেণি: জানা শ্রেণির slug হলে সেটা, নইলে null (সব শ্রেণি) */
export function parseGradeFilter(value: string | null, gradeSlugs: string[]): string | null {
  return value && gradeSlugs.includes(value) ? value : null;
}

/** বাছাইসহ P-02-এর link, যেমন "/courses?grade=ssc&price=free" */
export function courseListHref(grade: string | null, price: PriceFilter): string {
  const params = new URLSearchParams();
  if (grade) params.set("grade", grade);
  if (price !== "all") params.set("price", price);
  const query = params.toString();
  return query ? `${routes.courses}?${query}` : routes.courses;
}

/** একটা course বাছাইয়ের সাথে মেলে কিনা (শ্রেণি আর ফ্রি/পেইড একসাথে, L-B03) */
export function matchesCourseFilters(
  course: { gradeSlug: string; isFree: boolean },
  grade: string | null,
  price: PriceFilter
): boolean {
  if (grade && course.gradeSlug !== grade) return false;
  if (price === "free") return course.isFree;
  if (price === "paid") return !course.isFree;
  return true;
}
