// পরীক্ষা page-এর server → client data: সব লেখা server-এ চালু ভাষায় তৈরি (D-32)

import type { BoardQuestionKind } from "@/lib/types";

type InCourse = { courseSlug: string; subjectId: string };

export type LiveExamItem = InCourse & {
  id: string;
  startsAt: number;
  endsAt: number;
  dayKey: string;
  dayHeading: string;
  title: string;
  formatLabel: string;
  windowText: string;
  /** "২৫টি প্রশ্ন", "মোট ২৫ নম্বর"… */
  facts: string[];
  href: string;
  submitted: {
    text: string;
    mcqScore: string | null;
    /** CQ-এর রেজাল্ট কবে; শুধু MCQ হলে null */
    cqNote: string | null;
    resultHref: string | null;
  } | null;
};

/** "দেওয়া পরীক্ষা" tab-এর সারি (D-205): কখন, বিষয়, নম্বর, খাতার button */
export type TakenExamItem = InCourse & {
  id: string;
  /** "১৩ ডিসেম্বর, রাত ৯:৪২" */
  when: string;
  subject: string;
  title: string;
  /** "১৭/২০"; রেজাল্টের আগে "MCQ ২০/২৫" বা null */
  score: string | null;
  /** "খাতা দেখা চলছে" — রেজাল্টের আগে */
  note: string | null;
  /** CQ থাকলে: আগে জমা দেওয়া খাতা, প্রকাশের পর দাগানো খাতা; শুধু MCQ হলে null */
  script: { href: string; label: string; marked: boolean } | null;
};

export type PracticeItem = InCourse & {
  id: string;
  href: string;
  chapterKey: string;
  chapterHeading: string;
  lectureText: string;
  pendingTitle: string;
  pendingMeta: string;
  meta: string;
  /** null = বাকি */
  bestText: string | null;
};

export type SelfPracticeItem = InCourse & {
  id: string;
  href: string;
  title: string;
  meta: string;
  date: string;
  scoreText: string | null;
};

export type Option = { id: string; label: string };

export type BankSubject = {
  id: string;
  name: string;
  courseSlug: string;
  boardCounts: Record<BoardQuestionKind, number>;
  chapters: (Option & { short: string; topics: Option[] })[];
};
