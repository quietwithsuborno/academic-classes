// Mock: Dashboard (D-01)-এর data — সারাংশের সংখ্যা, নোটিশ, লাইভ ক্লাস/পরীক্ষা, সাম্প্রতিক কার্যক্রম,
// (ঘণ্টা আর নোটিশ এখন `notifications.ts`-এ, D-13)। সব শুধু student-এর (portal-এ পাহারা আছে, D-135)।
// Backend এলে: `/me/dashboard/summary`, `/me/notices`, `/me/live-sessions`, `/me/activities`, `/me/notifications`।
//
// সময়গুলো এখনকার সময় থেকে বানানো (যাতে "এখন চলছে" সবসময় চলমান দেখায়), তাই শুধু page-এর
// `await connection()`-এর পরে ডাকতে হবে (D-96)।

import { daysFromToday } from "@/lib/schedule-format";
import type { DashboardActivity, DashboardSummary, LiveSession, Notice, TodayTaskItem } from "@/lib/types";
import { getMockAccount } from "./auth";
import { getMockEnrolledCourses } from "./enrolled-courses";
import { getMockPracticeExams } from "./exams";
import { countPendingHomework, getMockHomework } from "./homework";
import { mockCoursePosition } from "./leaderboard";
import { liveCourseSlugs } from "./live-exams";
import { getMockNoticeList } from "./notifications";
import { getMockDevicePracticeResults } from "./practice";
import { getMockStudentRoutines, routineEntryEnd } from "./routine";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

/** নমুনা student account-এর বাড়তি data আছে কি না; ফ্রি এনরোল করে student হওয়া নতুন account-এ এগুলো ফাঁকা */
async function isSeedStudent() {
  return (await getMockAccount())?.account === "student";
}

export async function getMockDashboardSummary(): Promise<DashboardSummary> {
  const activeCourseCount = (await getMockEnrolledCourses()).filter((course) => course.status === "active").length;
  if (!(await isSeedStudent())) {
    return { activeCourseCount, homeworkPending: 0, practiceExamsPending: 0, averageScorePercent: null, leaderboard: null };
  }
  return {
    activeCourseCount,
    // D-05 আর D-04-এর একই data থেকে, যাতে সংখ্যা মেলে
    homeworkPending: await countPendingHomework(),
    practiceExamsPending: (await getMockPracticeExams()).filter((exam) => exam.bestScore === null).length,
    averageScorePercent: 72,
    // প্রথম লাইভ কোর্সের লিডারবোর্ডে (D-07)
    leaderboard: mockCoursePosition(liveCourseSlugs[0]),
  };
}

/** নোটিশ, নতুন আগে (D-B18) — D-13-এর নোটিফিকেশনের নোটিশগুলো (spec 11 Dec: নোটিশ নোটিফিকেশনের ভেতরে) */
export async function getMockNotices(limit: number): Promise<Notice[]> {
  return getMockNoticeList(limit);
}

/**
 * Student-এর কোর্সের লাইভ ক্লাস ও পরীক্ষা, শুরুর সময়ের ক্রমে। "এখন চলছে" = শুরু হয়েছে, শেষ হয়নি;
 * "আসন্ন" = এখনো শুরু হয়নি (D-B06, D-B23)। রুটিনের data থেকেই আসবে (D-03)।
 */
export async function getMockLiveSessions(): Promise<LiveSession[]> {
  // রুটিন (D-03) থেকে: যা এখনো শেষ হয়নি, সব কোর্স মিলিয়ে সময়ের ক্রমে (D-143)
  const routines = await getMockStudentRoutines();
  const now = Date.now();
  return routines
    .flatMap((routine) => routine.entries)
    // জমা দেওয়া পরীক্ষা আর "এখন চলছে"-তে না
    .filter((entry) => Date.parse(routineEntryEnd(entry)) > now && !(entry.kind === "live-exam" && entry.submittedAt))
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt))
    .map((entry): LiveSession => {
      const base = { id: entry.id, courseSlug: entry.courseSlug, startsAt: entry.startsAt, endsAt: routineEntryEnd(entry) };
      return entry.kind === "live-class"
        ? {
            ...base,
            kind: "class",
            title: { bn: `${entry.subject.bn} · ${entry.topic.bn}`, en: `${entry.subject.en ?? entry.subject.bn} · ${entry.topic.en ?? entry.topic.bn}` },
            teacherName: entry.mentorName,
          }
        : { ...base, kind: "exam", title: entry.topic, questionCount: entry.questionCount, durationMinutes: entry.durationMinutes };
    });
}

/**
 * "আজকের কাজ" (D-240): আজকের ক্লাস ও পরীক্ষা (রুটিন থেকে), আজ বা কালকের মধ্যে জমার হোমওয়ার্ক (আজ জমা দিলে টিকসহ), আর একটা
 * প্র্যাকটিস (আজ দিলে সেটাই টিকসহ)। ক্লাসে কে ছিল সেই তথ্য এখনো নেই, তাই ক্লাস শেষ হলে টিক। বাকিগুলো আগে, সময়ের ক্রমে।
 * Backend এলে `/me/today`।
 */
export async function getMockTodayTasks(): Promise<TodayTaskItem[]> {
  if (!(await isSeedStudent())) return [];
  const now = Date.now();
  const tasks: TodayTaskItem[] = [];
  for (const entry of (await getMockStudentRoutines()).flatMap((routine) => routine.entries)) {
    if (daysFromToday(entry.startsAt) !== 0) continue;
    const ended = Date.parse(routineEntryEnd(entry)) <= now;
    tasks.push({
      id: entry.id,
      kind: entry.kind === "live-class" ? "class" : "exam",
      courseSlug: entry.courseSlug,
      title: { bn: `${entry.subject.bn}: ${entry.topic.bn}`, en: `${entry.subject.en ?? entry.subject.bn}: ${entry.topic.en ?? entry.topic.bn}` },
      at: entry.startsAt,
      done: entry.kind === "live-class" ? ended : Boolean(entry.submittedAt),
    });
  }
  for (const homework of await getMockHomework()) {
    const submittedToday = homework.submission !== null && daysFromToday(homework.submission.submittedAt) === 0;
    const dueSoon = Date.parse(homework.dueAt) > now && daysFromToday(homework.dueAt) <= 1;
    if (!submittedToday && !(homework.submission === null && dueSoon)) continue;
    tasks.push({ id: homework.id, kind: "homework", courseSlug: homework.courseSlug, title: homework.title, at: homework.dueAt, done: submittedToday });
  }
  const practices = await getMockPracticeExams();
  const takenToday = new Set(
    (await getMockDevicePracticeResults()).filter(({ at }) => daysFromToday(new Date(at).toISOString()) === 0).map(({ key }) => key)
  );
  const practice = practices.find((item) => takenToday.has(item.id)) ?? practices.find((item) => item.bestScore === null);
  if (practice) {
    tasks.push({ id: practice.id, kind: "practice", courseSlug: practice.courseSlug, title: practice.lectureTitle, at: null, done: takenToday.has(practice.id) });
  }
  return tasks.sort((a, b) => Number(a.done) - Number(b.done) || (a.at ?? "9999").localeCompare(b.at ?? "9999"));
}

/** সাম্প্রতিক কার্যক্রম, নতুন আগে (D-B10) */
export async function getMockActivities(limit: number): Promise<DashboardActivity[]> {
  if (!(await isSeedStudent())) return [];
  const now = Date.now();
  const activities: DashboardActivity[] = [
    {
      id: "act_1",
      kind: "result",
      courseSlug: "ssc-physics-full-course",
      examTitle: { bn: "ভৌত রাশি ও পরিমাপ পরীক্ষার", en: "Physical quantities and measurement exam" },
      score: 18,
      total: 25,
      at: new Date(now - 2 * HOUR).toISOString(),
    },
    {
      id: "act_2",
      kind: "homework-comment",
      courseSlug: "ssc-general-math",
      comment: "সমাধানের ধাপগুলো ঠিক আছে, তবে শেষ লাইনে এককটা লিখতে ভুলে গেছ…",
      at: new Date(now - 22 * HOUR).toISOString(),
    },
    {
      id: "act_3",
      kind: "lecture-complete",
      courseSlug: "ssc-physics-full-course",
      lectureTitle: { bn: "দ্রুতি, বেগ ও ত্বরণ", en: "Speed, Velocity and Acceleration" },
      at: new Date(now - 26 * HOUR).toISOString(),
    },
  ];
  return activities.slice(0, limit);
}
