import type { QbEditableQuestion } from "@/lib/types";

// প্রশ্নের কোন ঘর বাকি (server আর client দুটোতেই একই হিসাব): ড্যাশবোর্ডের সারিতে "বাকি: …" আর পাঠানোর আগে যাচাই।
export type QbMissingField = "text" | "options" | "answer" | "explanation" | "parts" | "topic";

export function qbMissingFields(question: QbEditableQuestion): QbMissingField[] {
  const missing: QbMissingField[] = [];
  const empty = (value: string) => value.trim() === "";
  if (empty(question.text)) missing.push("text");
  if (question.type === "mcq") {
    if (question.options.some(empty)) missing.push("options");
    if (question.answer === null) missing.push("answer");
  }
  if (question.type !== "cq" && empty(question.explanation)) missing.push("explanation");
  if (question.type === "cq" && question.parts.some(empty)) missing.push("parts");
  if (!question.topicId) missing.push("topic");
  return missing;
}
