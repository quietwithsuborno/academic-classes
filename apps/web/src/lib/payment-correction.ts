import type { CorrectionPreview, CorrectionPreviewRequest } from "@/lib/api/staff-types";
import { inEnglishDigits } from "@/lib/payment-check";

// G-27-এ ভুল পেমেন্ট ঠিক করার ঘর থেকে API-র কাছে পাঠানোর তথ্য।

/** টাকা অন্য অর্ডারের (বা ক্রেতা পাওয়া গেছে), কার তা জানা নেই, আসেইনি */
export type CorrectionChoice = "move" | "unknown" | "never";

/** "AC-1040", "ac 1040", "1040" বা "১০৪০"; অর্ডার নম্বর না হলে null */
export function readOrderNumber(text: string): string | null {
  const number = /^(?:AC-?)?([1-9]\d{0,14})$/i.exec(inEnglishDigits(text).replace(/\s/g, ""))?.[1];
  return number ? `AC-${number}` : null;
}

/** এখনো কিছু বাকি থাকলে null */
export function correctionOf(choice: CorrectionChoice | null, toOrder: string | null): CorrectionPreviewRequest | null {
  if (choice === "never") return { kind: "neverCame" };
  if (choice === "unknown") return { kind: "moved", toOrder: null };
  return choice === "move" && toOrder ? { kind: "moved", toOrder } : null;
}

/** যার কাছ থেকে টাকা যাচ্ছে তার কোন কোর্স বন্ধ হবে। একই মানুষের অন্য অর্ডারে একই কোর্স থাকলে সেটা খোলাই থাকে। */
export function splitCourses({ from, to }: Pick<CorrectionPreview, "from" | "to">) {
  const again = to && from && to.student.id === from.student.id ? to.courses.map(({ id }) => id) : [];
  const staysOpen = (course: { id: string; staysOpen: boolean }) => course.staysOpen || again.includes(course.id);
  const courses = from?.courses ?? [];
  return { closing: courses.filter((course) => !staysOpen(course)), staying: courses.filter(staysOpen) };
}
