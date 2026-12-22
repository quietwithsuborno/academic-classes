// Mock: Student portal-এর রুটিন (D-03)। নমুনা student-এর লাইভ কোর্সের (পদার্থ) ক্লাস ও পরীক্ষা, আর গণিতের পরীক্ষা, আগের আর সামনের দিন মিলিয়ে।
// Dashboard-এর "এখন চলছে" আর "আসন্ন" (D-01) এখান থেকেই আসে, যাতে দুই page একই কথা বলে (D-143)।
// Backend এলে: `/me/routines` (কোর্স ধরে entry আর নোটিশ), PDF `/me/routines/:slug/pdf`।
//
// সময়গুলো এখনকার সময় থেকে বানানো (যেদিনই দেখা হোক, কিছু আগের, একটা এখন চলমান, কিছু সামনের থাকে),
// তাই শুধু page-এর `await connection()`-এর পরে ডাকতে হবে (D-96)।

import { dayKey } from "@/lib/schedule-format";
import type { LocalizedText, RoutineEntry, RoutineNotice, StudentCourseRoutine } from "@/lib/types";
import { getMockAccount } from "./auth";
import { getMockEnrolledCourses } from "./enrolled-courses";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** বাংলাদেশের সময়ে আজ থেকে `daysAhead` দিন পরের "HH:MM" (ISO) */
function dhakaTime(now: number, daysAhead: number, clock: string) {
  return new Date(`${dayKey(now + daysAhead * DAY)}T${clock}:00+06:00`).toISOString();
}

const sakib: LocalizedText = { bn: "তানভীর হাসান", en: "Tanvir Hasan" };
const nusrat: LocalizedText = { bn: "নুসরাত জাহান", en: "Nusrat Jahan" };
const physics: LocalizedText = { bn: "পদার্থবিজ্ঞান", en: "Physics" };
const math: LocalizedText = { bn: "গণিত", en: "Mathematics" };
const higherMath: LocalizedText = { bn: "উচ্চতর গণিত", en: "Higher Mathematics" };
const chapter = (bn: string, en: string): LocalizedText => ({ bn: `অধ্যায় ${bn}`, en: `Chapter ${en}` });

function buildEntries(now: number): RoutineEntry[] {
  const physicsCourse = "ssc-physics-full-course";
  const mathCourse = "ssc-general-math";
  return [
    // ---------- পদার্থবিজ্ঞান ----------
    { id: "rt_phy_1", kind: "live-class", courseSlug: physicsCourse, startsAt: dhakaTime(now, -6, "19:00"), durationMinutes: 90, subjectId: "physics", subject: physics, chapter: chapter("১", "1"), topic: { bn: "ভৌত রাশি ও পরিমাপ", en: "Physical quantities and measurement" }, mentorName: sakib },
    { id: "rt_phy_2", kind: "live-class", courseSlug: physicsCourse, startsAt: dhakaTime(now, -4, "19:00"), durationMinutes: 90, subjectId: "physics", subject: physics, chapter: chapter("২", "2"), topic: { bn: "গতি ও বেগ", en: "Motion and velocity" }, mentorName: sakib },
    { id: "rt_phy_3", kind: "live-exam", courseSlug: physicsCourse, startsAt: dhakaTime(now, -2, "21:00"), durationMinutes: 30, questionCount: 25, subjectId: "physics", subject: physics, chapter: chapter("১–২", "1–2"), topic: { bn: "MCQ পরীক্ষা", en: "MCQ exam" }, mentorName: sakib },
    { id: "live_class_now", kind: "live-class", courseSlug: physicsCourse, startsAt: new Date(now - 5 * MINUTE).toISOString(), durationMinutes: 60, subjectId: "physics", subject: physics, chapter: chapter("২", "2"), topic: { bn: "গতির সমীকরণ", en: "Equations of motion" }, mentorName: sakib },
    { id: "live_class_next", kind: "live-class", courseSlug: physicsCourse, startsAt: dhakaTime(now, 1, "21:00"), durationMinutes: 60, subjectId: "physics", subject: physics, chapter: chapter("২", "2"), topic: { bn: "পড়ন্ত বস্তু", en: "Falling bodies" }, mentorName: sakib },
    { id: "rt_phy_6", kind: "live-class", courseSlug: physicsCourse, startsAt: dhakaTime(now, 3, "19:00"), durationMinutes: 90, subjectId: "physics", subject: physics, chapter: chapter("৩", "3"), topic: { bn: "বল ও ভরবেগ", en: "Force and momentum" }, mentorName: sakib },
    // D-08 XM-5: এখন চলা MCQ + CQ পরীক্ষা
    { id: "live_exam_cq_now", kind: "live-exam", courseSlug: physicsCourse, startsAt: new Date(now - 5 * MINUTE).toISOString(), durationMinutes: 60, windowMinutes: 90, questionCount: 29, subjectId: "physics", subject: physics, chapter: chapter("১–২", "1–2"), topic: { bn: "MCQ ও সৃজনশীল পরীক্ষা", en: "MCQ and CQ exam" }, mentorName: sakib },
    { id: "rt_phy_7", kind: "live-exam", courseSlug: physicsCourse, startsAt: dhakaTime(now, 5, "21:00"), durationMinutes: 60, questionCount: 40, subjectId: "physics", subject: physics, chapter: chapter("১–৩", "1–3"), topic: { bn: "মডেল টেস্ট", en: "Model test" }, mentorName: sakib },
    { id: "rt_phy_8", kind: "live-class", courseSlug: physicsCourse, startsAt: dhakaTime(now, 6, "19:00"), durationMinutes: 90, subjectId: "physics", subject: physics, chapter: chapter("৪", "4"), topic: { bn: "কাজ, শক্তি ও ক্ষমতা", en: "Work, energy and power" }, mentorName: sakib },
    { id: "rt_phy_9", kind: "live-class", courseSlug: physicsCourse, startsAt: dhakaTime(now, -5, "19:00"), durationMinutes: 60, subjectId: "physics", subject: physics, chapter: chapter("২", "2"), topic: { bn: "স্থিতি ও গতি", en: "Rest and motion" }, mentorName: sakib },
    { id: "rt_phy_10", kind: "live-class", courseSlug: physicsCourse, startsAt: dhakaTime(now, 4, "19:00"), durationMinutes: 60, subjectId: "physics", subject: physics, chapter: chapter("৩", "3"), topic: { bn: "ভরবেগ ও সংঘর্ষ", en: "Momentum and collisions" }, mentorName: sakib },
    { id: "rt_phy_11", kind: "live-class", courseSlug: physicsCourse, startsAt: dhakaTime(now, 5, "19:00"), durationMinutes: 60, subjectId: "physics", subject: physics, chapter: chapter("৩", "3"), topic: { bn: "ঘর্ষণ", en: "Friction" }, mentorName: sakib },
    { id: "rt_phy_12", kind: "live-class", courseSlug: physicsCourse, startsAt: dhakaTime(now, 8, "19:00"), durationMinutes: 60, subjectId: "physics", subject: physics, chapter: chapter("৪", "4"), topic: { bn: "ক্ষমতা ও কর্মদক্ষতা", en: "Power and efficiency" }, mentorName: sakib },
    { id: "rt_phy_13", kind: "live-class", courseSlug: physicsCourse, startsAt: dhakaTime(now, 10, "19:00"), durationMinutes: 60, subjectId: "physics", subject: physics, chapter: chapter("৪", "4"), topic: { bn: "শক্তির রূপান্তর", en: "Transformation of energy" }, mentorName: sakib },
    // ---------- গণিত ----------
    { id: "rt_math_2", kind: "live-exam", courseSlug: mathCourse, startsAt: dhakaTime(now, -3, "08:00"), durationMinutes: 30, questionCount: 20, subjectId: "math", subject: math, chapter: chapter("১", "1"), topic: { bn: "বাস্তব সংখ্যা MCQ পরীক্ষা", en: "Real numbers MCQ exam" }, mentorName: nusrat },
    { id: "live_exam_now", kind: "live-exam", courseSlug: mathCourse, startsAt: new Date(now - 10 * MINUTE).toISOString(), durationMinutes: 30, windowMinutes: 60, questionCount: 25, subjectId: "math", subject: math, chapter: chapter("২", "2"), topic: { bn: "বীজগাণিতিক রাশি MCQ পরীক্ষা", en: "Algebraic expressions MCQ exam" }, mentorName: nusrat },
    { id: "live_exam_submitted", kind: "live-exam", courseSlug: mathCourse, startsAt: new Date(now - 60 * MINUTE).toISOString(), durationMinutes: 90, questionCount: 29, windowMinutes: 120, submittedAt: new Date(now - 15 * MINUTE).toISOString(), subjectId: "higher-math", subject: higherMath, chapter: chapter("১–৩", "1–3"), topic: { bn: "মডেল টেস্ট", en: "Model test" }, mentorName: nusrat },
    { id: "rt_math_quiz", kind: "live-exam", courseSlug: mathCourse, startsAt: dhakaTime(now, 1, "08:00"), durationMinutes: 30, questionCount: 25, windowMinutes: 60, subjectId: "math", subject: math, chapter: chapter("২", "2"), topic: { bn: "সাপ্তাহিক পরীক্ষা", en: "Weekly exam" }, mentorName: nusrat },
    { id: "live_exam_next", kind: "live-exam", courseSlug: mathCourse, startsAt: dhakaTime(now, 3, "08:00"), durationMinutes: 40, questionCount: 30, subjectId: "math", subject: math, chapter: chapter("৩", "3"), topic: { bn: "সূচক ও লগারিদম MCQ পরীক্ষা", en: "Exponents and logarithms MCQ exam" }, mentorName: nusrat },
    { id: "rt_math_hm_quiz", kind: "live-exam", courseSlug: mathCourse, startsAt: dhakaTime(now, 3, "21:00"), durationMinutes: 15, questionCount: 15, windowMinutes: 30, subjectId: "higher-math", subject: higherMath, chapter: chapter("৪", "4"), topic: { bn: "কুইজ", en: "Quiz" }, mentorName: nusrat },
    { id: "rt_math_model", kind: "live-exam", courseSlug: mathCourse, startsAt: dhakaTime(now, 5, "10:00"), durationMinutes: 90, questionCount: 29, windowMinutes: 120, subjectId: "math", subject: math, chapter: chapter("১–৩", "1–3"), topic: { bn: "মডেল টেস্ট", en: "Model test" }, mentorName: nusrat },
    { id: "rt_math_review", kind: "live-exam", courseSlug: mathCourse, startsAt: dhakaTime(now, 8, "16:00"), durationMinutes: 60, questionCount: 17, subjectId: "higher-math", subject: higherMath, chapter: chapter("৪–৫", "4–5"), topic: { bn: "রিভিউ টেস্ট", en: "Review test" }, mentorName: nusrat },
  ];
}

function buildNotices(now: number): Record<string, RoutineNotice[]> {
  return {
    "ssc-physics-full-course": [
      {
        id: "rn_phy_1",
        text: {
          bn: "মডেল টেস্টের সময় ৩০ মিনিট থেকে বাড়িয়ে ৬০ মিনিট করা হয়েছে",
          en: "The model test is now 60 minutes instead of 30",
        },
        publishedAt: new Date(now - 3 * HOUR).toISOString(),
        read: false,
      },
      {
        id: "rn_phy_2",
        text: {
          bn: "আগামীকালের ক্লাস সন্ধ্যা ৭টার বদলে রাত ৯টায়",
          en: "Tomorrow's class moves from 7 PM to 9 PM",
        },
        publishedAt: new Date(now - 26 * HOUR).toISOString(),
        read: true,
      },
    ],
    "ssc-general-math": [],
  };
}

/**
 * Student-এর লাইভ কোর্সগুলোর রুটিন, চলমান (active) কোর্সের মধ্যে যেগুলোর রুটিন আছে। রেকর্ডেড কোর্সের
 * রুটিন নেই (RT-B02), তাই ফ্রি এনরোল করে আসা নতুন account-এ ফাঁকা তালিকা। ক্রম এখানে না — page ঠিক করে।
 */
export async function getMockStudentRoutines(): Promise<StudentCourseRoutine[]> {
  if ((await getMockAccount())?.account !== "student") return [];
  const active = new Set(
    (await getMockEnrolledCourses()).filter((course) => course.status === "active").map((course) => course.courseSlug)
  );
  const now = Date.now();
  const entries = buildEntries(now).sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  const notices = buildNotices(now);
  return Object.keys(notices)
    .filter((slug) => active.has(slug))
    .map((slug) => ({
      courseSlug: slug,
      pdfUrl: "/mock/routines/hsc-physics-1st-paper.pdf",
      notices: notices[slug],
      entries: entries.filter((entry) => entry.courseSlug === slug),
    }));
}

/** শেষ হওয়ার সময় (ISO) */
export function routineEntryEnd(entry: RoutineEntry): string {
  // পরীক্ষায় window (যেমন ৮:০০–৯:০০) পরীক্ষার সময়ের চেয়ে বড় হতে পারে (EX-B03)
  const minutes = (entry.kind === "live-exam" ? entry.windowMinutes : undefined) ?? entry.durationMinutes;
  return new Date(Date.parse(entry.startsAt) + minutes * MINUTE).toISOString();
}
