// Mock: student-এর ভর্তি হওয়া কোর্স (D-02)। কোর্সের ভেতরের data (D-09, D-11) আর "চালিয়ে যাও": `course-learning.ts`।
// চলমান কোর্স = mock account-এর enrolled cookie (`auth.ts`, D-123) — ফ্রি এনরোল করলে নতুন কোর্স ০% নিয়ে আসে।
// পুরোনো কোর্স (ইতিহাস) শুধু নমুনা student account-এ। Backend এলে `/me/courses`।
//
// "কত আগে খোলা"-র সময় এখনকার সময় থেকে বানানো, তাই এই file-এর function শুধু page-এর `await connection()`-এর
// পরে ডাকতে হবে (D-96)।

import type { EnrolledCourse } from "@/lib/types";
import { getMockAccount } from "./auth";
import { getMockLectureProgress, getMockProgressPercent } from "./lecture-progress";

const HOUR = 3_600_000;

/** পুরোনো কোর্স (নমুনা student): একটা এখনো দেখা যায়, একটার দেখার সময় শেষ (MC-B05) */
const oldCourses: Omit<EnrolledCourse, "lastOpenedAt" | "progressPercent">[] = [
  {
    courseSlug: "ssc-ict-basics",
    status: "old",
    endedAt: "2026-06-30T00:00:00+06:00",
    watchUntil: "2027-06-30T00:00:00+06:00",
    canWatch: true,
  },
  {
    courseSlug: "ssc-bangla-1st-paper",
    status: "old",
    endedAt: "2025-02-28T00:00:00+06:00",
    watchUntil: null,
    canWatch: false,
  },
];

/** সব ভর্তি কোর্স, সবচেয়ে সম্প্রতি খোলা আগে (MC-B02)। Student না হলে ফাঁকা। */
export async function getMockEnrolledCourses(): Promise<EnrolledCourse[]> {
  const data = await getMockAccount();
  if (!data) return [];
  const now = Date.now();
  // Cookie-র ক্রম = ভর্তির ক্রম; নমুনা না থাকা (নতুন ফ্রি এনরোল) কোর্স সবচেয়ে নতুন ধরা
  const openedAt = async (courseSlug: string) =>
    new Date(now - (await getMockLectureProgress(courseSlug)).hoursAgo * HOUR).toISOString();
  const active = data.enrolled.map(async (courseSlug): Promise<EnrolledCourse> => ({
    courseSlug,
    status: "active",
    progressPercent: await getMockProgressPercent(courseSlug),
    lastOpenedAt: await openedAt(courseSlug),
    endedAt: null,
    watchUntil: null,
    canWatch: true,
  }));
  const old =
    data.account === "student"
      ? oldCourses
          // পুরোনো কোর্সটায় আবার ভর্তি হলে শুধু চলমানটা
          .filter((course) => !data.enrolled.includes(course.courseSlug))
          .map(async (course): Promise<EnrolledCourse> => ({
            ...course,
            progressPercent: await getMockProgressPercent(course.courseSlug),
            lastOpenedAt: await openedAt(course.courseSlug),
          }))
      : [];
  return (await Promise.all([...active, ...old])).sort((a, b) => b.lastOpenedAt.localeCompare(a.lastOpenedAt));
}
