// Mock: Student-এর লাইভ পরীক্ষার রেজাল্ট আর মার্কশিট (D-06)। নমুনা student-এর দুই লাইভ কোর্স (D-147)।
// Backend এলে: `/me/results?course=`, `/me/results/:examId/marksheet`, `/me/leaderboard/summary`।
//
// পরীক্ষার তারিখ আজ থেকে গোনা (রুটিনের আগের পরীক্ষার সাথে মেলে, D-143), তাই শুধু page-এর
// `await connection()`-এর পরে ডাকতে হবে (D-96)।

import type { CourseResultSummary, LiveExamResult, Marksheet } from "@/lib/types";
import { getMockAccount, getMockAuth } from "./auth";
import { getMockEnrolledCourses } from "./enrolled-courses";
import { mockCoursePosition, mockExamAverage } from "./leaderboard";
import { dhakaTime, exams, liveCourseSlugs, type MockExam } from "./live-exams";

async function isSeedStudent() {
  return (await getMockAccount())?.account === "student";
}

async function activeCourseSlugs() {
  return new Set(
    (await getMockEnrolledCourses()).filter((course) => course.status === "active").map((course) => course.courseSlug)
  );
}

function toResult(exam: MockExam, now: number): LiveExamResult {
  const base = {
    examId: exam.examId,
    courseSlug: exam.courseSlug,
    subjectId: exam.subjectId,
    title: exam.title,
    format: exam.format,
    examDate: dhakaTime(now, -exam.daysAgo, exam.clock),
  };
  if (exam.status === "published") {
    const { rank, participants, mcq, cq } = exam.marksheet;
    return {
      ...base,
      status: "published",
      score: (mcq?.score ?? 0) + (cq?.score ?? 0),
      totalMarks: (mcq?.totalMarks ?? 0) + (cq?.totalMarks ?? 0),
      rank,
      participants,
      isNew: exam.isNew,
    };
  }
  return exam.status === "reviewing"
    ? { ...base, status: "reviewing", mcqScore: exam.mcqScore, resultInDays: { min: 1, max: 2 } }
    : { ...base, status: "absent" };
}

/** Student-এর চলমান লাইভ কোর্সের রেজাল্ট, কোর্স ধরে; প্রতিটার তালিকা নতুনটা আগে */
export async function getMockResults(): Promise<{ summary: CourseResultSummary; results: LiveExamResult[] }[]> {
  if (!(await isSeedStudent())) return [];
  const active = await activeCourseSlugs();
  const now = Date.now();
  return liveCourseSlugs
    .filter((slug) => active.has(slug))
    .map((slug) => ({
      summary: { courseSlug: slug, leaderboardRank: mockCoursePosition(slug)?.rank ?? null },
      results: exams
        .filter((exam) => exam.courseSlug === slug)
        .map((exam) => toResult(exam, now))
        .sort((a, b) => b.examDate.localeCompare(a.examDate)),
    }));
}

/** একটা প্রকাশিত পরীক্ষার মার্কশিট; না পেলে বা প্রকাশ না হলে null (page তখন 404) */
export async function getMockMarksheet(examId: string): Promise<Marksheet | null> {
  if (!(await isSeedStudent())) return null;
  const exam = exams.find((item) => item.examId === examId);
  if (!exam || exam.status !== "published" || !(await activeCourseSlugs()).has(exam.courseSlug)) return null;
  const auth = await getMockAuth();
  const now = Date.now();
  const { mcq, cq } = exam.marksheet;
  return {
    examId: exam.examId,
    courseSlug: exam.courseSlug,
    title: exam.title,
    format: exam.format,
    examDate: dhakaTime(now, -exam.daysAgo, exam.clock),
    publishedAt: dhakaTime(now, -exam.daysAgo + exam.publishedAfterDays, "18:00"),
    studentName: auth.status === "visitor" ? "" : auth.user.name,
    score: (mcq?.score ?? 0) + (cq?.score ?? 0),
    totalMarks: (mcq?.totalMarks ?? 0) + (cq?.totalMarks ?? 0),
    averageScore: mockExamAverage(exam.courseSlug, examId),
    ...exam.marksheet,
  };
}
