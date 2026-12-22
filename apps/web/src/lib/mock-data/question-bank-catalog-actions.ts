"use server";

import { cookies } from "next/headers";
import { MOCK_QB_BANK_COOKIE } from "./question-bank";
import { getMockQbCatalog, getMockQbTopicChanges, getMockQbTypeRows, MOCK_QB_TOPICS_COOKIE, type QbTopicChanges } from "./question-bank-catalog";
import { getMockQbBank, getMockQbBankChanges } from "./question-bank-list";
import { mockCookieOptions } from "./mock-session";
import { getMockStaff, hasQbPermission } from "./staff";

// Q-08-এর কাজ (mock)। Server action বাইরে থেকেও ডাকা যায়, তাই সব আবার যাচাই: login, `topics` permission
// (শুরুতে শুধু Super Admin), id আছে কিনা, নাম ঠিক আছে কিনা।

export type QbTopicResult = { ok: true } | { ok: false; reason: "invalid" | "permission" | "empty" | "long" | "duplicate" | "inUse" | "target" | "lastType" };

const NAME_MAX = 80;
const TEMPLATE_MAX = 120;
const BN_DIGITS = "০১২৩৪৫৬৭৮৯";

async function allowed(): Promise<boolean> {
  const user = await getMockStaff();
  return !!user && hasQbPermission(user, "topics");
}

async function save(changes: QbTopicChanges) {
  (await cookies()).set(MOCK_QB_TOPICS_COOKIE, JSON.stringify(changes), mockCookieOptions);
}

const newId = (prefix: string) => `${prefix}-${crypto.randomUUID().slice(0, 8)}`;

/** নাম যাচাই: খালি না, ৮০ অক্ষরের বেশি না, একই জায়গায় একই নাম না (অক্ষরের ছোট-বড় না ধরে) */
function checkName(name: unknown, siblings: string[]): QbTopicResult | string {
  if (typeof name !== "string") return { ok: false, reason: "invalid" };
  const clean = name.replace(/\s+/g, " ").trim();
  if (!clean) return { ok: false, reason: "empty" };
  if (clean.length > NAME_MAX) return { ok: false, reason: "long" };
  if (siblings.some((other) => other.toLocaleLowerCase() === clean.toLocaleLowerCase())) return { ok: false, reason: "duplicate" };
  return clean;
}

/** অধ্যায়ের নামের শুরুর "৩. " (বইয়ের অধ্যায় নম্বর) আলাদা করা */
function chapterNumber(name: string): { number: string; title: string } {
  const match = /^([০-৯0-9]+)\.\s*(.*)$/.exec(name);
  return match ? { number: match[1], title: match[2] } : { number: "", title: name };
}

const toNumber = (text: string) => Number.parseInt(text.replace(/[০-৯]/g, (digit) => String(BN_DIGITS.indexOf(digit))), 10);

export async function qbAddChapter(subjectId: unknown, name: unknown): Promise<QbTopicResult> {
  if (!(await allowed())) return { ok: false, reason: "permission" };
  const subject = (await getMockQbCatalog()).subjects.find((item) => item.id === subjectId);
  if (!subject) return { ok: false, reason: "invalid" };
  const parts = subject.chapters.map((chapter) => chapterNumber(chapter.name));
  const checked = checkName(name, parts.map((part) => part.title));
  if (typeof checked !== "string") return checked;
  // নতুন অধ্যায়ের নম্বর = সবচেয়ে বড় নম্বরের পরেরটা (বইয়ের অধ্যায়, তাই অধ্যায়ের ক্রম টেনে বদলায় না)
  const next = Math.max(0, ...parts.map((part) => toNumber(part.number)).filter((value) => Number.isFinite(value))) + 1;
  const number = String(next).replace(/\d/g, (digit) => BN_DIGITS[Number(digit)]);
  const changes = await getMockQbTopicChanges();
  changes.added.push({ id: newId("ch"), kind: "chapter", parent: subject.id, name: `${number}. ${checked}` });
  await save(changes);
  return { ok: true };
}

export async function qbAddTopic(chapterId: unknown, name: unknown): Promise<QbTopicResult> {
  if (!(await allowed())) return { ok: false, reason: "permission" };
  const chapter = (await getMockQbCatalog()).subjects.flatMap((subject) => subject.chapters).find((item) => item.id === chapterId);
  if (!chapter) return { ok: false, reason: "invalid" };
  const checked = checkName(name, chapter.topics.map((topic) => topic.name));
  if (typeof checked !== "string") return checked;
  const changes = await getMockQbTopicChanges();
  changes.added.push({ id: newId("t"), kind: "topic", parent: chapter.id, name: checked });
  await save(changes);
  return { ok: true };
}

/** অধ্যায় বা টপিকের নাম বদল। অধ্যায়ে শুধু নাম আসে, নম্বর আগের মতো থাকে। */
export async function qbRenameCatalogItem(id: unknown, name: unknown): Promise<QbTopicResult> {
  if (!(await allowed())) return { ok: false, reason: "permission" };
  const catalog = await getMockQbCatalog();
  const changes = await getMockQbTopicChanges();
  for (const subject of catalog.subjects) {
    const chapter = subject.chapters.find((item) => item.id === id);
    if (chapter) {
      const own = chapterNumber(chapter.name);
      const checked = checkName(
        name,
        subject.chapters.filter((item) => item.id !== chapter.id).map((item) => chapterNumber(item.name).title)
      );
      if (typeof checked !== "string") return checked;
      changes.names[chapter.id] = own.number ? `${own.number}. ${checked}` : checked;
      await save(changes);
      return { ok: true };
    }
    for (const item of subject.chapters) {
      const topic = item.topics.find((entry) => entry.id === id);
      if (!topic) continue;
      const checked = checkName(name, item.topics.filter((entry) => entry.id !== topic.id).map((entry) => entry.name));
      if (typeof checked !== "string") return checked;
      changes.names[topic.id] = checked;
      await save(changes);
      return { ok: true };
    }
  }
  return { ok: false, reason: "invalid" };
}

/** অধ্যায়ের ভেতরে টপিকের ক্রম (পুরো তালিকা, একটাও কম-বেশি না) */
export async function qbOrderTopics(chapterId: unknown, ids: unknown): Promise<QbTopicResult> {
  if (!(await allowed())) return { ok: false, reason: "permission" };
  const chapter = (await getMockQbCatalog()).subjects.flatMap((subject) => subject.chapters).find((item) => item.id === chapterId);
  if (!chapter || !Array.isArray(ids)) return { ok: false, reason: "invalid" };
  const own = chapter.topics.map((topic) => topic.id);
  if (ids.length !== own.length || own.some((topicId) => !ids.includes(topicId))) return { ok: false, reason: "invalid" };
  const changes = await getMockQbTopicChanges();
  changes.order[chapter.id] = ids as string[];
  await save(changes);
  return { ok: true };
}

/**
 * টপিক মোছা (Q08-Delete, Q08-Delete-Forever)। প্রশ্ন থাকলে হয় `moveTo` (একই বিষয়ের অন্য টপিকে সরে, প্রশ্ন থাকে),
 * নয় `forever` (প্রশ্নও মোছে; আগের পরীক্ষার নিজের কপি থাকে, তাই সেগুলো বদলায় না)। প্রশ্ন না থাকলে সরাসরি।
 */
export async function qbDeleteTopic(topicId: unknown, how: unknown): Promise<QbTopicResult & { count?: number }> {
  if (!(await allowed())) return { ok: false, reason: "permission" };
  const catalog = await getMockQbCatalog();
  const subject = catalog.subjects.find((item) => item.chapters.some((chapter) => chapter.topics.some((topic) => topic.id === topicId)));
  if (!subject || typeof topicId !== "string") return { ok: false, reason: "invalid" };
  const option = how && typeof how === "object" ? (how as { moveTo?: unknown; forever?: unknown }) : {};
  const questions = (await getMockQbBank()).filter((question) => question.topicId === topicId);

  if (questions.length > 0) {
    const bank = await getMockQbBankChanges();
    if (option.forever === true) {
      bank.deleted.push(...questions.map((question) => question.id));
    } else {
      const target = subject.chapters.flatMap((chapter) => chapter.topics).find((topic) => topic.id === option.moveTo);
      if (!target || target.id === topicId) return { ok: false, reason: "target" };
      for (const question of questions) bank.topics[question.id] = target.id;
    }
    delete bank.order[topicId];
    (await cookies()).set(MOCK_QB_BANK_COOKIE, JSON.stringify(bank), mockCookieOptions);
  }
  const changes = await getMockQbTopicChanges();
  changes.removed.push(topicId);
  for (const order of Object.values(changes.order)) {
    const at = order.indexOf(topicId);
    if (at >= 0) order.splice(at, 1);
  }
  await save(changes);
  return { ok: true, count: questions.length };
}

/**
 * অধ্যায় মোছা (client-এর উত্তর, 21 Dec)। টপিকের মতোই: প্রশ্ন থাকলে `moveTo` (একই বিষয়ের অন্য অধ্যায়ের কোনো টপিকে
 * সব প্রশ্ন) বা `forever`; প্রশ্ন না থাকলে সরাসরি। অধ্যায়ের সব টপিকও যায়।
 */
export async function qbDeleteChapter(chapterId: unknown, how: unknown): Promise<QbTopicResult & { count?: number }> {
  if (!(await allowed())) return { ok: false, reason: "permission" };
  const catalog = await getMockQbCatalog();
  const subject = catalog.subjects.find((item) => item.chapters.some((chapter) => chapter.id === chapterId));
  const chapter = subject?.chapters.find((item) => item.id === chapterId);
  if (!subject || !chapter || typeof chapterId !== "string") return { ok: false, reason: "invalid" };
  const option = how && typeof how === "object" ? (how as { moveTo?: unknown; forever?: unknown }) : {};
  const topicIds = new Set(chapter.topics.map((topic) => topic.id));
  const questions = (await getMockQbBank()).filter((question) => question.topicId && topicIds.has(question.topicId));

  if (questions.length > 0) {
    const bank = await getMockQbBankChanges();
    if (option.forever === true) {
      bank.deleted.push(...questions.map((question) => question.id));
    } else {
      const target = subject.chapters
        .filter((item) => item.id !== chapter.id)
        .flatMap((item) => item.topics)
        .find((topic) => topic.id === option.moveTo);
      if (!target) return { ok: false, reason: "target" };
      for (const question of questions) bank.topics[question.id] = target.id;
    }
    for (const id of topicIds) delete bank.order[id];
    (await cookies()).set(MOCK_QB_BANK_COOKIE, JSON.stringify(bank), mockCookieOptions);
  }
  const changes = await getMockQbTopicChanges();
  changes.removed.push(chapter.id, ...topicIds);
  delete changes.order[chapter.id];
  await save(changes);
  return { ok: true, count: questions.length };
}

/** ধরন চালু/বন্ধ। অন্তত একটা চালু থাকতে হবে, নইলে প্রশ্ন লেখাই যায় না। */
export async function qbToggleType(id: unknown, enabled: unknown): Promise<QbTopicResult> {
  if (!(await allowed())) return { ok: false, reason: "permission" };
  const rows = await getMockQbTypeRows();
  if (!rows.some((row) => row.id === id) || typeof enabled !== "boolean" || typeof id !== "string") return { ok: false, reason: "invalid" };
  if (!enabled && rows.filter((row) => row.enabled && !row.custom && row.id !== id).length === 0) return { ok: false, reason: "lastType" };
  const changes = await getMockQbTopicChanges();
  changes.typesOff = changes.typesOff.filter((item) => item !== id);
  if (!enabled) changes.typesOff.push(id);
  await save(changes);
  return { ok: true };
}

export async function qbAddType(name: unknown, template: unknown): Promise<QbTopicResult> {
  if (!(await allowed())) return { ok: false, reason: "permission" };
  const changes = await getMockQbTopicChanges();
  // শুরুর ধরনের নাম UI-র লেখায়, তাই mock-এ শুধু নিজের যোগ করাগুলোর সাথে মিল দেখা
  const checked = checkName(
    name,
    changes.typesAdded.filter((type) => !changes.typesRemoved.includes(type.id)).map((type) => type.name)
  );
  if (typeof checked !== "string") return checked;
  const clean = typeof template === "string" ? template.replace(/\s+/g, " ").trim() : "";
  if (clean.length > TEMPLATE_MAX) return { ok: false, reason: "long" };
  changes.typesAdded.push({ id: newId("type"), name: checked, template: clean });
  await save(changes);
  return { ok: true };
}

/** প্রশ্ন আছে এমন ধরন মোছা যায় না (spec §১০) */
export async function qbDeleteType(id: unknown): Promise<QbTopicResult> {
  if (!(await allowed())) return { ok: false, reason: "permission" };
  const rows = await getMockQbTypeRows();
  const row = rows.find((item) => item.id === id);
  if (!row || typeof id !== "string") return { ok: false, reason: "invalid" };
  if ((await getMockQbBank()).some((question) => (question.customType?.id ?? question.type) === id)) return { ok: false, reason: "inUse" };
  if (row.enabled && !row.custom && rows.filter((item) => item.enabled && !item.custom && item.id !== id).length === 0) return { ok: false, reason: "lastType" };
  const changes = await getMockQbTopicChanges();
  changes.typesRemoved.push(id);
  changes.typeOrder = changes.typeOrder.filter((item) => item !== id);
  await save(changes);
  return { ok: true };
}

export async function qbOrderTypes(ids: unknown): Promise<QbTopicResult> {
  if (!(await allowed())) return { ok: false, reason: "permission" };
  const own = (await getMockQbTypeRows()).map((row) => row.id);
  if (!Array.isArray(ids) || ids.length !== own.length || own.some((id) => !ids.includes(id))) return { ok: false, reason: "invalid" };
  const changes = await getMockQbTopicChanges();
  changes.typeOrder = ids as string[];
  await save(changes);
  return { ok: true };
}
