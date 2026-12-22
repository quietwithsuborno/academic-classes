"use server";

import { cookies } from "next/headers";
import { MOCK_QB_BANK_COOKIE } from "./question-bank";
import {
  canDeleteQbQuestion,
  canEditQbQuestion,
  canOrderQbTopic,
  findMockQbTopicPlace,
  getMockQbBank,
  getMockQbBankChanges,
  getMockQbTopicQuestions,
} from "./question-bank-list";
import { mockCookieOptions } from "./mock-session";
import { getMockStaff } from "./staff";

// Q-02-এর একসাথের কাজ (Q2-3, mock)। Backend এলে `POST /qb/questions/move-topic { ids, topicId }`।
// Server action বাইরে থেকেও ডাকা যায়, তাই সব আবার যাচাই: login, id-গুলো আছে কি না, একই বিষয়, বদলানোর অধিকার।

export type QbMoveResult = { ok: true; count: number } | { ok: false; reason: "invalid" | "subject" | "permission" };

export async function qbMoveQuestions(ids: unknown, topicId: unknown): Promise<QbMoveResult> {
  const user = await getMockStaff();
  if (!user || !Array.isArray(ids) || ids.length === 0 || ids.length > 200 || typeof topicId !== "string") {
    return { ok: false, reason: "invalid" };
  }
  const place = await findMockQbTopicPlace(topicId);
  const bank = await getMockQbBank();
  const questions = ids.map((id) => bank.find((question) => question.id === id));
  if (!place || questions.some((question) => !question)) return { ok: false, reason: "invalid" };
  const list = questions.filter((question) => question !== undefined);
  if (list.some((question) => question.subjectId !== place[0])) return { ok: false, reason: "subject" };
  if (list.some((question) => !canEditQbQuestion(user, question))) return { ok: false, reason: "permission" };

  const changes = await getMockQbBankChanges();
  for (const question of list) {
    changes.topics[question.id] = topicId;
    // আগের টপিকের সেভ করা ক্রম থেকে বাদ; নতুন টপিকে শেষে বসে (getMockQbBank)
    for (const ids of Object.values(changes.order)) {
      const at = ids.indexOf(question.id);
      if (at >= 0) ids.splice(at, 1);
    }
  }
  (await cookies()).set(MOCK_QB_BANK_COOKIE, JSON.stringify(changes), mockCookieOptions);
  return { ok: true, count: list.length };
}

export type QbDeleteResult = { ok: true; count: number } | { ok: false; reason: "invalid" | "permission" };

/**
 * প্রশ্ন মোছা (Q2-4)। Backend এলে `POST /qb/questions/delete { ids }`: bank আর filter থেকে সরে যায় (soft delete),
 * আগে যে পরীক্ষা/প্রশ্নপত্রে ব্যবহার হয়েছে, সেগুলোর নিজের কপি থাকে, তাই বদলায় না (spec §৪)।
 */
export async function qbDeleteQuestions(ids: unknown): Promise<QbDeleteResult> {
  const user = await getMockStaff();
  if (!user || !Array.isArray(ids) || ids.length === 0 || ids.length > 200) return { ok: false, reason: "invalid" };
  const bank = await getMockQbBank();
  const questions = ids.map((id) => bank.find((question) => question.id === id));
  if (questions.some((question) => !question)) return { ok: false, reason: "invalid" };
  const list = questions.filter((question) => question !== undefined);
  if (list.some((question) => !canDeleteQbQuestion(user, question))) return { ok: false, reason: "permission" };

  const changes = await getMockQbBankChanges();
  for (const question of list) {
    changes.deleted.push(question.id);
    delete changes.topics[question.id];
  }
  (await cookies()).set(MOCK_QB_BANK_COOKIE, JSON.stringify(changes), mockCookieOptions);
  return { ok: true, count: list.length };
}

export type QbOrderResult = { ok: true } | { ok: false; reason: "invalid" | "permission" | "changed" };

/**
 * টপিকের ভেতরে ক্রম সেভ (Q2-5)। Backend এলে `PUT /qb/topics/:topicId/order { ids }`।
 * পাঠানো id-গুলো ঠিক এই টপিকের এখনকার প্রশ্নগুলোই হতে হবে; এর মধ্যে কেউ প্রশ্ন যোগ/মুছে/সরিয়ে থাকলে "changed"
 * (আবার খুলে সাজাতে হবে), যাতে পুরোনো তালিকা দিয়ে কারও নতুন প্রশ্ন হারিয়ে না যায়।
 */
export async function qbSaveTopicOrder(topicId: unknown, ids: unknown): Promise<QbOrderResult> {
  const user = await getMockStaff();
  if (!user || typeof topicId !== "string" || !(await findMockQbTopicPlace(topicId)) || !Array.isArray(ids)) return { ok: false, reason: "invalid" };
  if (!canOrderQbTopic(user)) return { ok: false, reason: "permission" };
  const current = (await getMockQbTopicQuestions(topicId)).map((question) => question.id);
  const sent = ids.filter((id): id is string => typeof id === "string");
  if (sent.length !== ids.length || new Set(sent).size !== sent.length) return { ok: false, reason: "invalid" };
  if (sent.length !== current.length || sent.some((id) => !current.includes(id))) return { ok: false, reason: "changed" };

  const changes = await getMockQbBankChanges();
  changes.order[topicId] = sent;
  (await cookies()).set(MOCK_QB_BANK_COOKIE, JSON.stringify(changes), mockCookieOptions);
  return { ok: true };
}
