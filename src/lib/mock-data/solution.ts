// Mock: D-08 সমাধান (XM-B16, RS-B07)। লাইভ পরীক্ষার (D-06-এর রেজাল্ট থেকে) আর প্র্যাকটিসের।
// MCQ: প্রশ্ন, সঠিক উত্তর, student-এর উত্তর, ব্যাখ্যা। CQ: প্রশ্ন ও নমুনা উত্তর।
// লাইভ পরীক্ষায় student-এর উত্তর mock-এ মার্কশিটের সঠিক/ভুল/দাওনি-র সংখ্যা মিলিয়ে বানানো; দাওনি এমন পরীক্ষারও খোলে (UI-67)।
// Backend এলে `GET /me/results/:examId/solution`, `GET /me/practice/:id/solution`।

import type { CqQuestion, LocalizedText, McqQuestion } from "@/lib/types";
import { getMockAccount } from "./auth";
import { getMockEnrolledCourses } from "./enrolled-courses";
import {
  type ExamRef,
  getMockAnswerKey,
  getMockCqSampleAnswers,
  getMockExamCqQuestions,
  getMockExamQuestions,
  getMockExplanations,
} from "./exam-questions";
import { exams } from "./live-exams";
import { type PracticeSet, type PracticeState, gradePractice } from "./practice";

export type Solution = {
  title: LocalizedText | null;
  mcq: {
    questions: McqQuestion[];
    key: Record<string, number>;
    explanations: Record<string, LocalizedText>;
    /** student-এর উত্তর, প্রশ্নের ক্রমে; -1 = দেয়নি */
    answers: number[];
    markPerCorrect: number;
    negativePerWrong: number;
    /** উপরে "১৭/২৫ পেয়েছ"; দেয়নি এমন পরীক্ষায় null */
    score: { score: number; total: number } | null;
  } | null;
  cq: { questions: CqQuestion[]; answers: LocalizedText[][] } | null;
};

/** সঠিক/ভুল/দাওনি-র সংখ্যা মিলিয়ে student-এর উত্তর (ক্রম ছড়ানো, প্রতিবার একই) */
function spreadAnswers(questions: McqQuestion[], key: Record<string, number>, correct: number, wrong: number): number[] {
  const order = questions.map((_, index) => index).sort((a, b) => ((a * 7) % 11) - ((b * 7) % 11) || a - b);
  const answers = questions.map(() => -1);
  for (const [position, index] of order.entries()) {
    const right = key[questions[index].id] ?? 0;
    if (position < correct) answers[index] = right;
    else if (position < correct + wrong) answers[index] = (right + 1 + (index % 3)) % 4;
  }
  return answers;
}

function cqPart(ref: ExamRef): Solution["cq"] {
  if (ref.setup.cqCount === 0) return null;
  return { questions: getMockExamCqQuestions(ref), answers: getMockCqSampleAnswers(ref) };
}

/** লাইভ পরীক্ষার সমাধান: প্রকাশিত, খাতা দেখা চলছে, বা দেয়নি (window শেষ, তাই খোলা); অন্যের কোর্স হলে null */
export async function getMockExamSolution(examId: string): Promise<Solution | null> {
  if ((await getMockAccount())?.account !== "student") return null;
  const exam = exams.find((item) => item.examId === examId);
  if (!exam) return null;
  const active = (await getMockEnrolledCourses()).some((course) => course.courseSlug === exam.courseSlug && course.status === "active");
  if (!active) return null;

  const hasMcq = exam.format !== "cq";
  const hasCq = exam.format !== "mcq";
  const sheet = exam.status === "published" ? exam.marksheet : null;
  const mcqCount = sheet?.mcq?.questionCount ?? (exam.status === "reviewing" ? exam.mcqScore?.total : null) ?? 25;
  const cqCount = sheet?.cq?.questions.length ?? 4;
  const ref: ExamRef = {
    examId,
    subjectId: exam.subjectId,
    setup: {
      format: exam.format,
      mcqCount: hasMcq ? mcqCount : 0,
      cqCount: hasCq ? cqCount : 0,
      totalMarks: mcqCount,
      durationMinutes: 0,
      negativePerWrong: sheet?.mcq?.negativePerWrong ?? 0,
    },
  };

  let mcq: Solution["mcq"] = null;
  if (hasMcq) {
    const questions = getMockExamQuestions(ref);
    const key = getMockAnswerKey(ref);
    const markPerCorrect = sheet?.mcq?.markPerCorrect ?? 1;
    const negativePerWrong = sheet?.mcq?.negativePerWrong ?? 0;
    // খাতা দেখা চলছে: MCQ-এর নম্বর জানা, তাই সঠিক = নম্বর, ভুল ২টি (mock)
    const counts = sheet?.mcq
      ? { correct: sheet.mcq.correct, wrong: sheet.mcq.wrong }
      : exam.status === "reviewing" && exam.mcqScore
        ? { correct: exam.mcqScore.score, wrong: Math.min(2, questions.length - exam.mcqScore.score) }
        : { correct: 0, wrong: 0 };
    mcq = {
      questions,
      key,
      explanations: getMockExplanations(ref),
      answers: spreadAnswers(questions, key, counts.correct, counts.wrong),
      markPerCorrect,
      negativePerWrong,
      score: sheet?.mcq
        ? { score: sheet.mcq.score, total: sheet.mcq.totalMarks }
        : exam.status === "reviewing" && exam.mcqScore
          ? exam.mcqScore
          : null,
    };
  }
  return { title: exam.title, mcq, cq: hasCq ? cqPart(ref) : null };
}

/** প্র্যাকটিসের সমাধান: শেষ জমার উত্তর ধরে; জমা না থাকলে শুধু সঠিক উত্তর আর ব্যাখ্যা */
export function getMockPracticeSolution(set: PracticeSet, state: PracticeState): Solution {
  const questions = getMockExamQuestions(set.mcq);
  const answers = state.result?.answers ?? questions.map(() => -1);
  const graded = state.result ? gradePractice(set, answers) : null;
  return {
    title: null,
    mcq: {
      questions,
      key: getMockAnswerKey(set.mcq),
      explanations: getMockExplanations(set.mcq),
      answers,
      markPerCorrect: 1,
      negativePerWrong: 0,
      score: graded && { score: graded.score, total: graded.total },
    },
    cq: null,
  };
}
