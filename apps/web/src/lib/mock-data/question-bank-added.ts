import type { QbBankQuestion, QbBatchItem, QbQuestionType, StaffRole } from "@/lib/types";
import { getMockQbAiSavedItems, getMockQbAiSentBatches } from "./question-bank-ai";
import { findMockQbReviewSeed, getMockQbBatchSeeds, getMockQbReviewState } from "./question-bank-review";
import { mockStaffUsers } from "./staff";

// Mock-এ অন্য page-এ যোগ হওয়া প্রশ্ন Q-02-এর bank-এ তোলা (আগে শুধু seed ছিল, তাই "সব প্রশ্ন"-এ দেখাত না):
//   - Q-04-এ অনুমোদিত আলাদা প্রশ্ন (seed) আর AI ব্যাচের প্রশ্ন (seed ব্যাচ বা Q-06 থেকে পাঠানো)
//   - Q-06-এ Super Admin-এর সরাসরি সেভ
// Cookie-তে শুধু id থাকে; লেখা seed বা Q-06-এর কাজ থেকে আবার বানানো হয়। Backend-এ এগুলো একই `qb.questions` table।
// Bank-এর লেখা সাধারণ লেখা (Q-02-এর সারি), তাই HTML থেকে tag সরানো।

const ENTITIES: Record<string, string> = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'", "&nbsp;": " " };

/** লেখার ঘরের HTML → সাধারণ লেখা (mock-এর তালিকার জন্য যথেষ্ট; সমীকরণ/ছবি থাকলে তাদের লেখা অংশ) */
export function qbRichToPlain(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<\/(p|div|li)>/gi, " ")
    .replace(/<[^>]*>/g, "")
    .replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (match) => ENTITIES[match] ?? match)
    .replace(/\s+/g, " ")
    .trim();
}

const person = (id: string): { id: string; name: string; role: StaffRole } => {
  const user = Object.values(mockStaffUsers).find((item) => item.id === id) ?? mockStaffUsers.superAdmin;
  return { id: user.id, name: user.name, role: user.role };
};

type Place = { classId: string; subjectId: string; chapterId: string };

function fromBatchItem(item: QbBatchItem, place: Place, by: string, at: string, approver: [string, string] | null): QbBankQuestion {
  const approvedBy = approver ? person(approver[0]) : null;
  return {
    id: item.id,
    type: item.type as QbQuestionType,
    text: qbRichToPlain(item.text),
    options: item.options.map(qbRichToPlain),
    answer: item.answer,
    explanation: qbRichToPlain(item.explanation),
    parts: item.parts.map(qbRichToPlain),
    ...place,
    topicId: item.topicId,
    board: item.board,
    year: item.year,
    difficulty: item.difficulty,
    status: "approved",
    source: "ai",
    addedBy: person(by),
    addedAt: at,
    // Super Admin নিজে সেভ করলে আলাদা অনুমোদন নেই (seed-এর নিয়মের মতো null)
    approvedBy: approvedBy && approvedBy.role !== "superAdmin" ? { name: approvedBy.name, role: approvedBy.role } : null,
    approvedAt: approver?.[1] ?? at,
    usedInExams: 0,
    order: 0,
  };
}

/** Q-04-এ অনুমোদিত আর Q-06-এ সরাসরি সেভ করা প্রশ্ন (Q-02-এর bank-এ যোগ হবে) */
export async function getMockQbAddedQuestions(): Promise<QbBankQuestion[]> {
  const [state, sentBatches, saved] = await Promise.all([getMockQbReviewState(), getMockQbAiSentBatches(), getMockQbAiSavedItems()]);
  const list: QbBankQuestion[] = [];

  for (const id of state.a) {
    const seed = findMockQbReviewSeed(id);
    // Q-05-এর ঠিক করা প্রশ্ন bank-এর পুরোনো প্রশ্নই (নতুন সারি না), তাই শুধু seed
    if (!seed || seed.before) continue;
    const approver = state.ab[id] ?? null;
    list.push({
      id: seed.id,
      type: seed.type,
      text: seed.text,
      options: seed.options,
      answer: seed.answer,
      explanation: seed.explanation,
      parts: seed.parts,
      classId: seed.classId,
      subjectId: seed.subjectId,
      chapterId: seed.chapterId,
      topicId: seed.topicId,
      board: seed.board,
      year: seed.year,
      difficulty: seed.difficulty,
      status: "approved",
      source: "manual",
      addedBy: seed.sentBy,
      addedAt: seed.sentAt,
      approvedBy: approver && person(approver[0]).role !== "superAdmin" ? { name: person(approver[0]).name, role: person(approver[0]).role } : null,
      approvedAt: approver?.[1] ?? seed.sentAt,
      usedInExams: 0,
      order: 0,
    });
  }

  for (const batch of [...getMockQbBatchSeeds(), ...sentBatches]) {
    const approved = new Set(state.b[batch.id]?.a ?? []);
    if (approved.size === 0) continue;
    const place = { classId: batch.classId, subjectId: batch.subjectId, chapterId: batch.chapterId };
    for (const item of batch.items.filter((entry) => approved.has(entry.id))) {
      list.push(fromBatchItem(item, place, batch.sentBy.id, batch.sentAt, state.ab[item.id] ?? null));
    }
  }

  for (const entry of saved) {
    list.push(fromBatchItem(entry.item, { classId: entry.place.c, subjectId: entry.place.s, chapterId: entry.place.ch }, entry.by, entry.at, null));
  }
  return list;
}
