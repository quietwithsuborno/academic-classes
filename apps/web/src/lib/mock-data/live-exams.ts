// Mock: নমুনা student-এর লাইভ পরীক্ষাগুলো — রেজাল্ট (`results.ts`, D-06) আর লিডারবোর্ড (`leaderboard.ts`, D-07) দুটোই
// এখান থেকে নেয়, তাই দুই page-এর নম্বর মেলে।

import { dayKey } from "@/lib/schedule-format";
import type { LiveExamResult, LocalizedText, Marksheet } from "@/lib/types";

const DAY = 24 * 60 * 60_000;

/** বাংলাদেশের সময়ে আজ থেকে `daysAhead` দিন পরের "HH:MM" (ISO) */
export function dhakaTime(now: number, daysAhead: number, clock: string) {
  return new Date(`${dayKey(now + daysAhead * DAY)}T${clock}:00+06:00`).toISOString();
}

const PHYSICS = "ssc-physics-full-course";
const MATH = "ssc-general-math";

export type MockExam = {
  examId: string;
  courseSlug: string;
  subjectId: string;
  title: LocalizedText;
  /** কোন কোন অধ্যায়ের (অগ্রগতি D-18) */
  chapters: number[];
  format: LiveExamResult["format"];
  daysAgo: number;
  clock: string;
} & (
  | { status: "published"; isNew: boolean; publishedAfterDays: number; marksheet: Pick<Marksheet, "rank" | "participants" | "highestScore" | "mcq" | "cq"> }
  | { status: "reviewing"; mcqScore: { score: number; total: number } | null }
  /** student দেয়নি, কিন্তু অন্যদের রেজাল্ট প্রকাশিত → লিডারবোর্ডে আসে (D-07) */
  | { status: "absent"; participants: number; highestScore: number; totalMarks: number }
);

export const exams: MockExam[] = [
  // ---------- পদার্থবিজ্ঞান ----------
  {
    examId: "ex_phy_model_2",
    courseSlug: PHYSICS,
    subjectId: "physics",
    title: { bn: "অধ্যায় ১–২ মডেল টেস্ট", en: "Chapters 1–2 model test" },
    chapters: [1, 2],
    format: "mcq-cq",
    daysAgo: 1,
    clock: "10:00",
    status: "reviewing",
    mcqScore: { score: 20, total: 25 },
  },
  {
    // রুটিনের আগের পরীক্ষা `rt_phy_3`
    examId: "rt_phy_3",
    courseSlug: PHYSICS,
    subjectId: "physics",
    title: { bn: "অধ্যায় ১–২ MCQ পরীক্ষা", en: "Chapters 1–2 MCQ exam" },
    chapters: [1, 2],
    format: "mcq",
    daysAgo: 2,
    clock: "21:00",
    status: "published",
    isNew: true,
    publishedAfterDays: 0,
    marksheet: {
      rank: 5,
      participants: 120,
      highestScore: 25,
      mcq: { questionCount: 25, correct: 23, wrong: 2, skipped: 0, markPerCorrect: 1, negativePerWrong: 0.5, score: 22, totalMarks: 25 },
      cq: null,
    },
  },
  {
    examId: "ex_phy_written_1",
    courseSlug: PHYSICS,
    subjectId: "physics",
    title: { bn: "অধ্যায় ১ লিখিত পরীক্ষা", en: "Chapter 1 written exam" },
    chapters: [1],
    format: "cq",
    daysAgo: 9,
    clock: "21:00",
    status: "published",
    isNew: false,
    publishedAfterDays: 2,
    marksheet: {
      rank: 8,
      participants: 108,
      highestScore: 38,
      mcq: null,
      cq: {
        questions: [9, 8, 7, 8].map((score, index) => ({ number: index + 1, score, totalMarks: 10 })),
        score: 32,
        totalMarks: 40,
        teacherComment: "৩ নম্বর প্রশ্নে একক লেখোনি, তাই ২ নম্বর কাটা। বাকি উত্তর গোছানো।",
        hasAnnotatedScript: true,
      },
    },
  },
  {
    examId: "ex_phy_model_1",
    courseSlug: PHYSICS,
    subjectId: "physics",
    title: { bn: "অধ্যায় ১ মডেল টেস্ট", en: "Chapter 1 model test" },
    chapters: [1],
    format: "mcq-cq",
    daysAgo: 12,
    clock: "10:00",
    status: "published",
    isNew: false,
    publishedAfterDays: 2,
    marksheet: {
      rank: 12,
      participants: 115,
      highestScore: 92,
      mcq: { questionCount: 30, correct: 24, wrong: 4, skipped: 2, markPerCorrect: 1, negativePerWrong: 0.25, score: 23, totalMarks: 30 },
      cq: {
        questions: [9, 8, 7, 10, 6, 5, 6].map((score, index) => ({ number: index + 1, score, totalMarks: 10 })),
        score: 51,
        totalMarks: 70,
        teacherComment: "৬ নম্বর প্রশ্নে চিত্র দাওনি; চিত্রসহ লিখলে পুরো নম্বর পেতে।",
        hasAnnotatedScript: true,
      },
    },
  },
  {
    examId: "ex_phy_weekly_1",
    courseSlug: PHYSICS,
    subjectId: "physics",
    title: { bn: "অধ্যায় ১ সাপ্তাহিক পরীক্ষা", en: "Chapter 1 weekly exam" },
    chapters: [1],
    format: "mcq",
    daysAgo: 15,
    clock: "21:00",
    status: "absent",
    participants: 112,
    highestScore: 25,
    totalMarks: 25,
  },
  // ---------- গণিত ----------
  {
    // রুটিনের আগের পরীক্ষা `rt_math_2`
    examId: "rt_math_2",
    courseSlug: MATH,
    subjectId: "math",
    title: { bn: "বাস্তব সংখ্যা MCQ পরীক্ষা", en: "Real numbers MCQ exam" },
    chapters: [1],
    format: "mcq",
    daysAgo: 3,
    clock: "08:00",
    status: "published",
    isNew: false,
    publishedAfterDays: 0,
    marksheet: {
      rank: 9,
      participants: 96,
      highestScore: 20,
      mcq: { questionCount: 20, correct: 18, wrong: 2, skipped: 0, markPerCorrect: 1, negativePerWrong: 0.5, score: 17, totalMarks: 20 },
      cq: null,
    },
  },
  {
    examId: "ex_math_written_1",
    courseSlug: MATH,
    subjectId: "math",
    title: { bn: "অধ্যায় ১ লিখিত পরীক্ষা", en: "Chapter 1 written exam" },
    chapters: [1],
    format: "cq",
    daysAgo: 10,
    clock: "19:00",
    status: "published",
    isNew: false,
    publishedAfterDays: 1,
    marksheet: {
      rank: 18,
      participants: 90,
      highestScore: 29,
      mcq: null,
      cq: {
        questions: [8, 7, 9].map((score, index) => ({ number: index + 1, score, totalMarks: 10 })),
        score: 24,
        totalMarks: 30,
        teacherComment: null,
        // CQ প্রকাশিত হলে শিক্ষকের দেখা খাতা সবসময় থাকে (developer, D-206)
        hasAnnotatedScript: true,
      },
    },
  },
];

export const liveCourseSlugs = [PHYSICS, MATH];

/** কোর্সের একটা বিষয়ে এখন পর্যন্ত কয়টা লাইভ পরীক্ষা হয়েছে (D-09-এর "বিষয়ের তথ্য", D-198) */
export function countMockHeldLiveExams(courseSlug: string, subjectId: string) {
  return exams.filter((exam) => exam.courseSlug === courseSlug && exam.subjectId === subjectId).length;
}

export type PublishedExamFacts = Pick<MockExam, "examId" | "title" | "daysAgo" | "clock"> & {
  participants: number;
  highestScore: number;
  totalMarks: number;
  mine: { score: number; rank: number } | null;
};

/** লিডারবোর্ডের mock (D-07)-এর জন্য: এক কোর্সের প্রকাশিত পরীক্ষা আর student-এর ফল (না দিলে `mine` null), নতুনটা আগে */
export function publishedExamFacts(courseSlug: string): PublishedExamFacts[] {
  return exams
    .flatMap((exam): PublishedExamFacts[] => {
      if (exam.courseSlug !== courseSlug || exam.status === "reviewing") return [];
      const base = { examId: exam.examId, title: exam.title, daysAgo: exam.daysAgo, clock: exam.clock };
      if (exam.status === "absent") {
        const { participants, highestScore, totalMarks } = exam;
        return [{ ...base, participants, highestScore, totalMarks, mine: null }];
      }
      const { mcq, cq, rank, participants, highestScore } = exam.marksheet;
      return [
        {
          ...base,
          participants,
          highestScore,
          totalMarks: (mcq?.totalMarks ?? 0) + (cq?.totalMarks ?? 0),
          mine: { score: (mcq?.score ?? 0) + (cq?.score ?? 0), rank },
        },
      ];
    })
    .sort((a, b) => a.daysAgo - b.daysAgo);
}
