// Mock: হোমওয়ার্ক (D-05)। জমা দিলে প্রতিটার জন্য আলাদা cookie (`mock_hw_<id>`; এক cookie-র ৪KB সীমা), logout-এ মোছে।
// File নিজে কোথাও যায় না, শুধু নাম আর আকার। সময় এখনকার থেকে বানানো: `await connection()`-এর পরে ডাকতে হবে (D-96)।

import { cookies } from "next/headers";
import type { Homework, HomeworkFile } from "@/lib/types";
import { getMockAccount } from "./auth";

export const MOCK_HOMEWORK_COOKIE_PREFIX = "mock_hw_";

/** Cookie-তে যা থাকে: কখন, আর [নাম, আকার] */
export type MockHomeworkCookie = { at: string; files: [string, number][] };

const HOUR = 60 * 60_000;
const DAY = 24 * HOUR;
const PHYSICS = "ssc-physics-full-course";
const MATH = "ssc-general-math";
const ENGLISH = "ssc-english-grammar";
const SAMPLE_PDF = "/mock/routines/hsc-physics-1st-paper.pdf";

function parseCookie(value: string | undefined): { submittedAt: string; files: HomeworkFile[]; review: null } | null {
  if (!value) return null;
  try {
    const data = JSON.parse(value) as MockHomeworkCookie;
    return { submittedAt: data.at, files: data.files.map(([name, sizeBytes]) => ({ name, sizeBytes })), review: null };
  } catch {
    return null;
  }
}

const photos = (count: number): HomeworkFile[] =>
  Array.from({ length: count }, (_, index) => ({ name: `page-${index + 1}.jpg`, sizeBytes: 1_150_000 + index * 60_000 }));

function buildHomework(now: number): Homework[] {
  const at = (offset: number) => new Date(now + offset).toISOString();
  return [
    { id: "hw1", courseSlug: PHYSICS, subjectId: "physics", title: { bn: "অধ্যায় ৩ হোমওয়ার্ক: নিউটনের গতিসূত্র", en: "Chapter 3 homework: Newton's laws of motion" }, totalMarks: 20, dueAt: at(5 * HOUR + 20 * 60_000), question: { text: { bn: "১. নিউটনের দ্বিতীয় সূত্র থেকে F = ma প্রমাণ করো।\n২. ৫ কেজি ভরের বস্তুর উপর ২০ N বল ৪ সেকেন্ড কাজ করলে শেষ বেগ কত?\n৩. ক্রিয়া ও প্রতিক্রিয়া বলের দুটি বাস্তব উদাহরণ চিত্রসহ লেখো।", en: "1. Derive F = ma from Newton's second law.\n2. A 20 N force acts on a 5 kg body for 4 seconds. Find the final velocity.\n3. Give two real examples of action and reaction, with diagrams." }, pdfUrl: SAMPLE_PDF }, submission: null },
    { id: "hw2", courseSlug: MATH, subjectId: "higher-math", title: { bn: "অধ্যায় ২ হোমওয়ার্ক: বহুপদী", en: "Chapter 2 homework: Polynomials" }, totalMarks: 10, dueAt: at(2 * DAY + 3 * HOUR), question: { text: { bn: "অনুশীলনী ২-এর ৫ থেকে ১০ নম্বর অঙ্ক করো। প্রতিটি ধাপ দেখাবে।", en: "Solve problems 5 to 10 of exercise 2. Show every step." }, pdfUrl: null }, submission: null },
    { id: "hw3", courseSlug: MATH, subjectId: "math", title: { bn: "অধ্যায় ৩ হোমওয়ার্ক: সূচক ও লগারিদম", en: "Chapter 3 homework: Exponents and logarithms" }, totalMarks: 15, dueAt: at(4 * DAY + 2 * HOUR), question: { text: null, pdfUrl: SAMPLE_PDF }, submission: null },
    { id: "hw4", courseSlug: ENGLISH, subjectId: "english", title: { bn: "অধ্যায় ১ হোমওয়ার্ক: Right form of verbs", en: "Chapter 1 homework: Right form of verbs" }, totalMarks: 10, dueAt: at(6 * DAY + HOUR), question: { text: { bn: "লেকচার শিটের ২০টি বাক্য পূরণ করো।", en: "Fill in the 20 sentences of the lecture sheet." }, pdfUrl: null }, submission: null },
    { id: "hw5", courseSlug: MATH, subjectId: "math", title: { bn: "অধ্যায় ২ হোমওয়ার্ক: বীজগাণিতিক রাশি", en: "Chapter 2 homework: Algebraic expressions" }, totalMarks: 20, dueAt: at(DAY), question: { text: null, pdfUrl: SAMPLE_PDF }, submission: { submittedAt: at(-DAY), files: photos(2), review: null } },
    { id: "hw6", courseSlug: PHYSICS, subjectId: "physics", title: { bn: "অধ্যায় ২ হোমওয়ার্ক: গতির সমীকরণ", en: "Chapter 2 homework: Equations of motion" }, totalMarks: 20, dueAt: at(-2 * DAY), question: { text: null, pdfUrl: SAMPLE_PDF }, submission: { submittedAt: at(-3 * DAY), files: photos(3), review: { score: 18, comment: "২ নম্বর প্রশ্নে একক লেখোনি। বাকি উত্তর গোছানো।", hasAnnotatedScript: true } } },
    { id: "hw7", courseSlug: MATH, subjectId: "higher-math", title: { bn: "অধ্যায় ১ হোমওয়ার্ক: সেট ও ফাংশন", en: "Chapter 1 homework: Sets and functions" }, totalMarks: 10, dueAt: at(-6 * DAY), question: { text: null, pdfUrl: SAMPLE_PDF }, submission: null },
    { id: "hw8", courseSlug: PHYSICS, subjectId: "physics", title: { bn: "অধ্যায় ১ হোমওয়ার্ক: পরিমাপের ত্রুটি", en: "Chapter 1 homework: Errors in measurement" }, totalMarks: 10, dueAt: at(-9 * DAY), question: { text: null, pdfUrl: SAMPLE_PDF }, submission: { submittedAt: at(-10 * DAY), files: photos(1), review: { score: 8, comment: null, hasAnnotatedScript: false } } },
  ];
}

/** Student-এর কোর্সের সব হোমওয়ার্ক; নমুনা student ছাড়া ফাঁকা */
export async function getMockHomework(): Promise<Homework[]> {
  const account = await getMockAccount();
  if (account?.account !== "student") return [];
  const store = await cookies();
  return buildHomework(Date.now())
    .filter((item) => account.enrolled.includes(item.courseSlug))
    .map((item) => ({
      ...item,
      submission: item.submission ?? parseCookie(store.get(MOCK_HOMEWORK_COOKIE_PREFIX + item.id)?.value),
    }));
}

export async function countPendingHomework(): Promise<number> {
  const now = Date.now();
  return (await getMockHomework()).filter((item) => !item.submission && Date.parse(item.dueAt) > now).length;
}
