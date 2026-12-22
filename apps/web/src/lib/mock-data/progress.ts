// Mock: আমার অগ্রগতি (D-18, D-241)। আলাদা data না: প্রকাশিত লাইভ পরীক্ষা, লেকচারের প্র্যাকটিসের সেরা নম্বর আর নিজে বাছা
// MCQ প্র্যাকটিস — অধ্যায় ধরে প্রতিটার %-এর গড়। একাধিক অধ্যায়ের পরীক্ষা সব অধ্যায়েই গোনা হয় (প্রশ্ন ধরে অধ্যায় backend-এ
// Question Bank থেকে আসবে, তখন হিসাব আরো ঠিক হবে)। Backend এলে `GET /me/progress`।
// তারিখ আজ থেকে গোনা, তাই শুধু page-এর `await connection()`-এর পরে (D-96)।

import type { ChapterProgress, CourseProgress } from "@/lib/types";
import { getMockSubjectChapters } from "./course-subjects";
import { getMockEnrolledCourses } from "./enrolled-courses";
import { getMockPracticeExams, getMockSelfPractices } from "./exams";
import { mockExamAverage } from "./leaderboard";
import { exams } from "./live-exams";
import { getMockResults } from "./results";

type Test = { courseSlug: string; subjectId: string; chapters: number[]; percent: number };

const percentOf = (score: number, total: number) => Math.round((score / total) * 100);

/** চলমান যে কোর্সগুলোতে অন্তত একটা পরীক্ষা বা প্র্যাকটিস দেওয়া আছে */
export async function getMockProgress(): Promise<CourseProgress[]> {
  const [enrolled, results, practices, selfPractices] = await Promise.all([
    getMockEnrolledCourses(),
    getMockResults(),
    getMockPracticeExams(),
    getMockSelfPractices(),
  ]);
  const published = results
    .flatMap((course) => course.results)
    .flatMap((result) => (result.status === "published" ? [result] : []));

  const tests: Test[] = [
    ...published.map((result) => ({
      courseSlug: result.courseSlug,
      subjectId: result.subjectId,
      chapters: exams.find((exam) => exam.examId === result.examId)?.chapters ?? [],
      percent: percentOf(result.score, result.totalMarks),
    })),
    ...practices.flatMap(({ courseSlug, subjectId, chapterNumber, bestScore, questionCount }) =>
      bestScore === null ? [] : [{ courseSlug, subjectId, chapters: [chapterNumber], percent: percentOf(bestScore, questionCount) }]
    ),
    ...selfPractices.flatMap(({ courseSlug, subjectId, chapterNumbers, score }) =>
      score ? [{ courseSlug, subjectId, chapters: chapterNumbers, percent: percentOf(score.score, score.total) }] : []
    ),
  ];

  return enrolled
    .filter((course) => course.status === "active" && tests.some((test) => test.courseSlug === course.courseSlug))
    .map(({ courseSlug }) => ({
      courseSlug,
      subjects: getMockSubjectChapters(courseSlug).map((subject) => ({
        id: subject.id,
        name: subject.name,
        chapters: subject.chapters.map((chapter, index): ChapterProgress => {
          const ofChapter = tests.filter(
            (test) => test.courseSlug === courseSlug && test.subjectId === subject.id && test.chapters.includes(index + 1)
          );
          return {
            number: index + 1,
            title: chapter.title,
            percent: ofChapter.length > 0 ? Math.round(ofChapter.reduce((sum, test) => sum + test.percent, 0) / ofChapter.length) : null,
            testCount: ofChapter.length,
            firstLectureId: chapter.lectures[0]?.id ?? null,
          };
        }),
      })),
      trend: published
        .filter((result) => result.courseSlug === courseSlug)
        .sort((a, b) => a.examDate.localeCompare(b.examDate))
        .map((result) => ({
          examId: result.examId,
          title: result.title,
          examDate: result.examDate,
          percent: percentOf(result.score, result.totalMarks),
          classAveragePercent: percentOf(mockExamAverage(courseSlug, result.examId), result.totalMarks),
        })),
    }));
}
