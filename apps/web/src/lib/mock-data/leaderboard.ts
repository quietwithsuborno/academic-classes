// Mock: লিডারবোর্ড (D-07)। অন্য student-দের নম্বর বানানো, তবে প্রতিবার একই (seed দেওয়া random); নমুনা student-এর নম্বর ও
// মেধাক্রম `live-exams.ts` থেকে, তাই রেজাল্ট page-এর সাথে মেলে। Backend এলে: `/courses/:slug/leaderboard` আর
// `/exams/:id/leaderboard` (page ধরে)।
//
// পরীক্ষার তারিখ আজ থেকে গোনা, তাই `getMockLeaderboards` শুধু page-এর `await connection()`-এর পরে (D-96)।

import type { CourseLeaderboard, ExamLeaderboard, LeaderboardEntry } from "@/lib/types";
import { mockUsers, getMockAccount } from "./auth";
import { getMockEnrolledCourses } from "./enrolled-courses";
import { dhakaTime, liveCourseSlugs, publishedExamFacts, type PublishedExamFacts } from "./live-exams";

const me = mockUsers.student;

/** এক কোর্সে মোট student (নমুনা student-সহ) */
const COURSE_SIZE = 120;

const firstNames = [
  "আরিফ", "সাদিয়া", "তানভীর", "মেহজাবিন", "নাঈম", "ফারিহা", "ইমরান", "জান্নাত", "রাকিব", "তাসনিম", "সাকিব", "মাইশা",
  "হাসান", "নুসাইবা", "ফাহিম", "লামিয়া", "আবির", "সুমাইয়া", "জুবায়ের", "অনন্যা",
];
const lastNames = ["হোসেন", "আক্তার", "রহমান", "ইসলাম", "চৌধুরী", "খান", "সরকার"];

type Classmate = { id: string; name: string; skill: number };
type Attempt = { student: { id: string; name: string }; score: number; minutes: number };

/** একই seed-এ সবসময় একই ক্রমের ০–১ সংখ্যা (mulberry32) */
function seededRandom(text: string) {
  let state = 0;
  for (const char of text) state = (Math.imul(state, 31) + char.charCodeAt(0)) | 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function classmatesOf(courseSlug: string): Classmate[] {
  const random = seededRandom(courseSlug);
  return Array.from({ length: COURSE_SIZE - 1 }, (_, index) => ({
    id: `${courseSlug}_${index + 1}`,
    // ২০ × ৭ = ১৪০ জোড়া নাম, তাই এক কোর্সে নাম মেলে না
    name: `${firstNames[index % firstNames.length]} ${lastNames[index % lastNames.length]}`,
    skill: random(),
  })).sort((a, b) => b.skill - a.skill);
}

/** এক পরীক্ষার সবার ফল: নমুনা student যেন `mine.rank`-এই থাকে, আর প্রথম জনের নম্বর `highestScore` */
function attemptsOf(exam: PublishedExamFacts, classmates: Classmate[]): Attempt[] {
  const random = seededRandom(exam.examId);
  const { mine, highestScore: highest, totalMarks } = exam;
  const fullMinutes = Math.max(30, Math.round(totalMarks * 1.2));
  const myMinutes = Math.round(fullMinutes * 0.6);
  const anyMinutes = () => Math.round(fullMinutes * (0.45 + random() * 0.55));

  const others = [...classmates]
    .map((student) => ({ student, order: random() * 0.7 + (1 - student.skill) * 0.3 }))
    .sort((a, b) => a.order - b.order)
    .slice(0, exam.participants - (mine ? 1 : 0))
    .map(({ student }) => student)
    .sort((a, b) => b.skill - a.skill);

  const aheadCount = mine ? mine.rank - 1 : 0;
  const ahead = others.slice(0, aheadCount);
  const behind = others.slice(aheadCount);
  const attempts: Attempt[] = [];

  ahead.forEach((student, index) => {
    const floor = mine ? mine.score + 1 : 0;
    const score = Math.max(floor, Math.round(highest - ((highest - floor) * index) / aheadCount));
    // প্রথম দুজন নম্বর আর সময়ে সমান: দুজনই ১ম, পরের জন ৩য় (LB-B04)
    if (index === 1) attempts.push({ student, score: attempts[0].score, minutes: attempts[0].minutes });
    else attempts.push({ student, score, minutes: index === 0 ? Math.round(fullMinutes * 0.45) : anyMinutes() });
  });
  if (mine) attempts.push({ student: me, score: mine.score, minutes: myMinutes });

  const ceiling = mine ? mine.score : highest;
  behind.forEach((student, index) => {
    // প্রথম জনের নম্বর student-এর সমান, সময় বেশি (তাই পরে)
    const drop = (ceiling * 0.75 * index) / Math.max(1, behind.length) + (index > 0 ? random() * ceiling * 0.06 : 0);
    const score = Math.max(0, Math.round(ceiling - drop));
    const tied = mine !== null && score === mine.score;
    attempts.push({ student, score, minutes: tied ? Math.min(fullMinutes, myMinutes + 1 + Math.round(random() * 8)) : anyMinutes() });
  });
  return attempts;
}

/** সাজানো আর মেধাক্রম বসানো: `compare` ০ হলে একই rank, পরের জন ততজন বাদ দিয়ে (১, ১, ৩) */
function ranked(rows: Omit<LeaderboardEntry, "rank">[], compare: (a: Omit<LeaderboardEntry, "rank">, b: Omit<LeaderboardEntry, "rank">) => number) {
  const sorted = [...rows].sort((a, b) => compare(a, b));
  return sorted.map((row): LeaderboardEntry => ({ ...row, rank: sorted.findIndex((other) => compare(other, row) === 0) + 1 }));
}

function buildCourse(courseSlug: string) {
  const classmates = classmatesOf(courseSlug);
  const exams = publishedExamFacts(courseSlug).map((facts) => ({ facts, attempts: attemptsOf(facts, classmates) }));

  const byStudent = new Map<string, Attempt["student"] & { score: number; percents: number[] }>();
  for (const { facts, attempts } of exams) {
    for (const { student, score } of attempts) {
      const total = byStudent.get(student.id) ?? { id: student.id, name: student.name, score: 0, percents: [] };
      total.score += score;
      total.percents.push((score / facts.totalMarks) * 100);
      byStudent.set(student.id, total);
    }
  }
  // না দেওয়া পরীক্ষায় ০ (LB-B02): মোট নম্বরে যোগ হয় না; গড় শুধু দেওয়া পরীক্ষার (রেজাল্ট page-এর মতো)
  const entries = ranked(
    [...byStudent.values()].map(({ id, name, score, percents }) => ({
      studentId: id,
      name,
      score,
      examsTaken: percents.length,
      averagePercent: Math.round(percents.reduce((sum, value) => sum + value, 0) / percents.length),
    })),
    (a, b) => b.score - a.score
  );
  return { entries, exams };
}

/** নমুনা student পুরো কোর্সে কততম, কতজনের মধ্যে (Dashboard আর রেজাল্টের সারাংশে); কোনো পরীক্ষা না দিলে null */
export function mockCoursePosition(courseSlug: string): { rank: number; total: number } | null {
  const { entries } = buildCourse(courseSlug);
  const mine = entries.find((entry) => entry.studentId === me.id);
  return mine ? { rank: mine.rank, total: entries.length } : null;
}

/** এক পরীক্ষায় যারা দিয়েছে তাদের গড় নম্বর, এক দশমিক পর্যন্ত (মার্কশিট D-06, অগ্রগতি D-18); লিডারবোর্ডের একই নম্বর থেকে */
export function mockExamAverage(courseSlug: string, examId: string): number {
  const attempts = buildCourse(courseSlug).exams.find((exam) => exam.facts.examId === examId)?.attempts ?? [];
  if (attempts.length === 0) return 0;
  return Math.round((attempts.reduce((sum, attempt) => sum + attempt.score, 0) / attempts.length) * 10) / 10;
}

/** Student-এর চলমান লাইভ কোর্সগুলোর লিডারবোর্ড */
export async function getMockLeaderboards(): Promise<CourseLeaderboard[]> {
  if ((await getMockAccount())?.account !== "student") return [];
  const active = new Set(
    (await getMockEnrolledCourses()).filter((course) => course.status === "active").map((course) => course.courseSlug)
  );
  const now = Date.now();
  return liveCourseSlugs
    .filter((slug) => active.has(slug))
    .map((courseSlug) => {
      const { entries, exams } = buildCourse(courseSlug);
      return {
        courseSlug,
        studentId: me.id,
        publishedExamCount: exams.length,
        entries,
        exams: exams.map(
          ({ facts, attempts }): ExamLeaderboard => ({
            examId: facts.examId,
            title: facts.title,
            examDate: dhakaTime(now, -facts.daysAgo, facts.clock),
            totalMarks: facts.totalMarks,
            highestScore: facts.highestScore,
            entries: ranked(
              attempts.map(({ student, score, minutes }) => ({ studentId: student.id, name: student.name, score, minutes })),
              (a, b) => b.score - a.score || (a.minutes ?? 0) - (b.minutes ?? 0)
            ),
          })
        ),
      };
    });
}
