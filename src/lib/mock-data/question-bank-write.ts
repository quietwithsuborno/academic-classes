import { qbPlainToRich } from "@/lib/qb-rich";
import { emptyQbWriteForm, type QbWriteForm } from "@/lib/qb-write";
import type { QbBankQuestion, QbStatus, StaffUser } from "@/lib/types";
import { canEditQbQuestion, getMockQbBank } from "./question-bank-list";

// Q-03 হাতে লিখুন (mock): Q-02-এর "বদলান" (`?edit=`) আর "এর মতো আরেকটি প্রশ্ন লিখুন" (`?copy=`) থেকে ফর্ম ভরা।
// Backend এলে `GET /qb/questions/:id` (বদলানোর অধিকারসহ)।

export type QbWriteSource =
  | { mode: "new"; form: QbWriteForm; missing: boolean }
  | { mode: "edit"; id: string; status: QbStatus; form: QbWriteForm }
  | { mode: "copy"; form: QbWriteForm };

function toForm(question: QbBankQuestion): QbWriteForm {
  const blank = emptyQbWriteForm(question.type);
  // mock-এর প্রশ্ন সাধারণ লেখা; ঘরে বসানোর আগে HTML (escape করে)
  const four = (list: string[]) => [0, 1, 2, 3].map((index) => qbPlainToRich(list[index] ?? ""));
  return {
    ...blank,
    customType: question.customType?.id ?? "",
    text: qbPlainToRich(question.text),
    // অপশন কমপক্ষে ৪টা ঘর (বেশি থাকলে সব)
    options: question.options.length
      ? question.options.length > 4
        ? question.options.map(qbPlainToRich)
        : four(question.options)
      : blank.options,
    answer: question.answer,
    explanation: qbPlainToRich(question.explanation),
    // সৃজনশীলের অংশ: mock-এ শুধু লেখা আছে, নম্বর বোর্ডের শুরুর মান (backend-এ প্রতিটা অংশের নম্বর আর নমুনা উত্তর আসবে)
    parts: question.parts.length ? blank.parts.map((part, index) => ({ ...part, text: qbPlainToRich(question.parts[index] ?? "") })) : blank.parts,
    classId: question.classId,
    subjectId: question.subjectId,
    chapterId: question.chapterId,
    topicId: question.topicId ?? "",
    board: question.board ?? "",
    year: question.year === null ? "" : String(question.year),
    difficulty: question.difficulty,
  };
}

/**
 * কোন প্রশ্ন দিয়ে ফর্ম খুলবে। `edit`: বদলানোর অধিকার লাগে (D-245)। `copy`: যে কেউ যাঁর প্রশ্ন যোগের অধিকার আছে
 * (কপি নতুন প্রশ্ন, আসলটা বদলায় না)। id না মিললে বা অধিকার না থাকলে নতুন ফর্ম, সাথে `missing` (উপরে ছোট নোট)।
 */
export async function getMockQbWriteSource(user: StaffUser, edit: string | null, copy: string | null): Promise<QbWriteSource> {
  const id = edit ?? copy;
  if (!id) return { mode: "new", form: emptyQbWriteForm(), missing: false };
  const question = (await getMockQbBank()).find((item) => item.id === id);
  if (!question || (edit && !canEditQbQuestion(user, question))) return { mode: "new", form: emptyQbWriteForm(), missing: true };
  return edit ? { mode: "edit", id, status: question.status, form: toForm(question) } : { mode: "copy", form: toForm(question) };
}
