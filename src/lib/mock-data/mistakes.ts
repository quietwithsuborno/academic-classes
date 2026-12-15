// Mock: ভুলের খাতা (D-19, D-242)। আলাদা data না: লাইভ পরীক্ষার সমাধান আর এই device-এ দেওয়া প্র্যাকটিস থেকে ভুল MCQ-গুলো,
// একই প্রশ্ন একবার। আবার করে ঠিক হলে সরে যায় (`study-state.ts`); পরে কোনো প্র্যাকটিসে আবার ভুল হলে ফিরে আসে।
// সঠিক উত্তর এখান থেকে client-এ যায় না, উত্তর দেওয়ার পরে action জানায়।
// Backend এলে `GET /me/mistakes`, `POST /me/mistakes/:id/retry` (Assessment context)।

import { cookies } from "next/headers";
import type { LocalizedText, MistakeQuestion } from "@/lib/types";
import { getMockAccount } from "./auth";
import { getMockLecturePracticeSeed } from "./exams";
import { exams } from "./live-exams";
import { getMockDevicePracticeResults, getMockLecturePracticeSet, getMockPracticeState, getMockSavedSelfPracticeSet, isMcqOnly } from "./practice";
import { getMockExamSolution, getMockPracticeSolution, type Solution } from "./solution";
import { MOCK_FIXED_MISTAKES_COOKIE, MOCK_REPORTS_COOKIE, parseFixedMistakes, parseReports, shortHash } from "./study-state";

type MistakeWithKey = MistakeQuestion & {
  answer: number;
  explanation: LocalizedText | null;
  /** এই device-এ শেষ কবে ভুল হয়েছে (ms); লাইভ পরীক্ষায় ০, তাই একবার ঠিক হলে আর ফেরে না */
  lastAt: number;
};

type Origin = Pick<MistakeQuestion, "courseSlug" | "subjectId"> & { source: MistakeQuestion["sources"][number]; at: number };

async function collect(): Promise<MistakeWithKey[]> {
  if ((await getMockAccount())?.account !== "student") return [];
  const found = new Map<string, MistakeWithKey>();

  const add = (mcq: Solution["mcq"], { courseSlug, subjectId, source, at }: Origin) => {
    for (const [index, question] of (mcq?.questions ?? []).entries()) {
      const mine = mcq?.answers[index] ?? -1;
      const answer = mcq?.key[question.id] ?? 0;
      if (!mcq || mine < 0 || mine === answer) continue;
      const id = shortHash(`${courseSlug}/${subjectId}/${question.text.bn}`);
      const known = found.get(id);
      if (known) {
        if (known.sources.some((item) => item.id === source.id)) continue;
        known.sources.push(source);
        known.lastAt = Math.max(known.lastAt, at);
        continue;
      }
      found.set(id, {
        id,
        courseSlug,
        subjectId,
        text: question.text,
        options: question.options,
        figure: question.figure ?? null,
        myAnswer: mine,
        sources: [source],
        answer,
        explanation: mcq.explanations[question.id] ?? null,
        lastAt: at,
      });
    }
  };

  for (const exam of [...exams].sort((a, b) => a.daysAgo - b.daysAgo)) {
    // দাওনি এমন পরীক্ষায় উত্তর নেই, তাই ভুলও নেই
    if (exam.format === "cq" || exam.status === "absent") continue;
    const solution = await getMockExamSolution(exam.examId);
    add(solution?.mcq ?? null, {
      courseSlug: exam.courseSlug,
      subjectId: exam.subjectId,
      source: { id: exam.examId, kind: "exam", title: exam.title },
      at: 0,
    });
  }
  for (const { key, at } of await getMockDevicePracticeResults()) {
    const set = (await getMockSavedSelfPracticeSet(key)) ?? (await getMockLecturePracticeSet(key, getMockLecturePracticeSeed));
    if (!set || !isMcqOnly(set)) continue;
    add(getMockPracticeSolution(set, await getMockPracticeState(key)).mcq, {
      courseSlug: set.courseSlug,
      subjectId: set.subjectId,
      source: { id: key, kind: "practice", title: set.lecture?.title ?? null },
      at,
    });
  }

  const fixed = parseFixedMistakes((await cookies()).get(MOCK_FIXED_MISTAKES_COOKIE)?.value);
  return [...found.values()].filter((item) => {
    const fixedAt = fixed.get(item.id);
    return fixedAt === undefined || item.lastAt > fixedAt;
  });
}

/** খাতায় এখনো যেগুলো আছে, সঠিক উত্তর ছাড়া; নতুন পরীক্ষার ভুল আগে */
export async function getMockMistakes(): Promise<MistakeQuestion[]> {
  return (await collect()).map(({ id, courseSlug, subjectId, text, options, figure, myAnswer, sources }) => ({
    id,
    courseSlug,
    subjectId,
    text,
    options,
    figure,
    myAnswer,
    sources,
  }));
}

/** একটা প্রশ্নের সঠিক উত্তর আর ব্যাখ্যা (শুধু action-এর জন্য); খাতায় না থাকলে null */
export async function getMockMistakeAnswer(id: string): Promise<{ answer: number; explanation: LocalizedText | null } | null> {
  const item = (await collect()).find((mistake) => mistake.id === id);
  return item ? { answer: item.answer, explanation: item.explanation } : null;
}

/** যে প্রশ্নগুলোতে ভুল আছে বলে এই student জানিয়েছে (FR-QB-19) */
export async function getMockReportedQuestions(): Promise<Set<string>> {
  return parseReports((await cookies()).get(MOCK_REPORTS_COOKIE)?.value);
}
