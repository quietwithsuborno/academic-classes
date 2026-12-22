// Mock: লগইন করা শিক্ষার্থী কোন course-এ enrolled, কোনটা cart-এ, কোন লেকচার দেখা শেষ।
// Enrolled আর cart আসে mock account-এর cookie থেকে (`auth.ts`, D-123); visitor হলে সব false।
// Backend এলে API থেকে আসবে।

import { getMockAccount } from "@/lib/mock-data/auth";
import { getMockLectureProgress } from "@/lib/mock-data/lecture-progress";
import { getMockOrders } from "@/lib/mock-data/orders";
import type { CourseAccess } from "@/lib/types";

const noAccess: CourseAccess = { enrolled: false, inCart: false, paymentPending: false, watchedLectureIds: [] };

export async function getMockCourseAccess(courseSlug: string): Promise<CourseAccess> {
  const data = await getMockAccount();
  if (!data) return noAccess;
  if (data.enrolled.includes(courseSlug)) {
    return { ...noAccess, enrolled: true, watchedLectureIds: (await getMockLectureProgress(courseSlug)).completed };
  }
  // ম্যানুয়াল পেমেন্ট দিয়েছে, যাচাই বাকি (spec 3.4, PU-B10), বা bKash-এর উত্তর এখনো আসেনি (PU-B12)
  const pending = (await getMockOrders()).some(
    (order) => (order.status === "reviewing" || order.status === "checking") && order.courseSlugs.includes(courseSlug)
  );
  if (pending) return { ...noAccess, paymentPending: true };
  return { ...noAccess, inCart: data.cart.includes(courseSlug) };
}
