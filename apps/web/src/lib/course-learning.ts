// কোর্সের ভেতরের page-এর নিয়ম এক জায়গায় (D-09, D-11): কোন লেকচার খোলা, বড় button কোথায় যায়, অগ্রগতি কত।
// Backend এলে তালা দেওয়া server-ও যাচাই করবে; এখানকারটা শুধু দেখানোর জন্য।

import type { CourseLearning, LearningChapter, LearningLecture, LearningSubject } from "./types";

/** scheduled = তারিখ আসেনি (Layout-3, 4); live = ক্লাস এখন চলছে (Layout-4) */
export type LectureStatus = "completed" | "in-progress" | "open" | "locked" | "scheduled" | "live";

export type LecturePosition = { chapter: LearningChapter; lecture: LearningLecture; lectureNumber: number };

export function lecturesOf(subject: LearningSubject): LecturePosition[] {
  return subject.chapters.flatMap((chapter) =>
    chapter.lectures.map((lecture, index) => ({ chapter, lecture, lectureNumber: index + 1 }))
  );
}

const isAfter = (iso: string | null, now: number) => iso !== null && Date.parse(iso) > now;

/** লেকচার এখন পর্যন্ত আপলোড হয়েছে কিনা: রেকর্ডেড-এ খোলার তারিখ পার হলে, লাইভ কোর্সে ক্লাস শেষ হলে (রেকর্ডিং আছে) */
export function isUploaded(learning: CourseLearning, lecture: LearningLecture, now: number) {
  if (lecture.isUndated) return false;
  return learning.layout === 4 ? lecture.endsAt !== null && !isAfter(lecture.endsAt, now) : !isAfter(lecture.startsAt, now);
}

export function lectureStatus(
  learning: CourseLearning,
  subject: LearningSubject,
  lecture: LearningLecture,
  now: number
): LectureStatus {
  if (learning.access === "payment-pending") return lecture.isFree ? "open" : "locked";
  if (learning.access === "expired") return lecture.completed ? "completed" : "locked";
  if (learning.layout === 4 && !isAfter(lecture.startsAt, now) && isAfter(lecture.endsAt, now)) return "live";
  if (lecture.completed) return "completed";
  if (lecture.isUndated || isAfter(lecture.startsAt, now)) return "scheduled";
  if (learning.layout === 2) {
    // সবচেয়ে দূরের শেষ করা লেকচারের পরেরটা পর্যন্ত খোলা; তাই মাঝখানে নতুন লেকচার এলে এগিয়ে যাওয়া student-এর
    // কিছু বন্ধ হয় না (CC-B10)
    const lectures = lecturesOf(subject).map((item) => item.lecture);
    if (lectures.indexOf(lecture) > lectures.findLastIndex((item) => item.completed) + 1) return "locked";
  }
  return lecture.resumeAtSeconds > 0 ? "in-progress" : "open";
}

/**
 * বড় button কোন লেকচারে (CC-B01, SD-B04): যেখানে থেমেছিল; সেটা শেষ হলে তার পরের না-দেখাটা; কিছু শুরু না করলে প্রথমটা;
 * সব শেষ হলে শেষ দেখাটা। Layout-3-এ ফল "scheduled" হতে পারে, তখন prompt আসে (CC-B06)।
 */
export function resumeTarget(learning: CourseLearning, subject: LearningSubject, now: number): LecturePosition | null {
  const lectures = lecturesOf(subject).filter(
    // লাইভ কোর্সে শুধু যেগুলোর রেকর্ডিং আছে
    ({ lecture }) => learning.layout !== 4 || !isAfter(lecture.endsAt, now)
  );
  const last = lectures.findIndex(({ lecture }) => lecture.id === subject.lastLectureId);
  if (last < 0) return lectures[0] ?? null;
  const ordered = [...lectures.slice(last), ...lectures.slice(0, last)];
  return ordered.find(({ lecture }) => !lecture.completed) ?? lectures[last];
}

export type NextClass = LecturePosition & { subject: LearningSubject; live: boolean };

/** Layout-4: এখন চলছে বা সবচেয়ে কাছের লাইভ ক্লাস, সব বিষয় মিলিয়ে (CC-B07) */
export function nextLiveClass(learning: CourseLearning, now: number): NextClass | null {
  if (learning.layout !== 4 || learning.access !== "active") return null;
  const upcoming = learning.subjects
    .flatMap((subject) => lecturesOf(subject).map((item) => ({ ...item, subject })))
    .filter(({ lecture }) => isAfter(lecture.endsAt, now))
    .sort((a, b) => (a.lecture.startsAt ?? "").localeCompare(b.lecture.startsAt ?? ""));
  const next = upcoming[0];
  return next ? { ...next, live: !isAfter(next.lecture.startsAt, now) } : null;
}

/**
 * আর্কাইভকে কোর্সের মতো করে দেখা (D-243), যাতে একই তালিকা আর player চলে। কোর্সের নিয়ম (ক্রম বা তারিখ ধরে খোলা)
 * এখানে চলে না, সব ক্লাস খোলা; মেয়াদ শেষ বা পেমেন্ট বাকি থাকলে এগুলোও বন্ধ। লাইভ কোর্সে "ক্লাস/রেকর্ডিং" লেখার জন্য ৪ থাকে।
 */
export function archiveLearning(learning: CourseLearning): CourseLearning {
  return { ...learning, layout: learning.layout === 4 ? 4 : 1, subjects: learning.archive };
}

/** সামনের খোলার বা ক্লাসের সময়; তারিখ না থাকলে বা পেরিয়ে গেলে null */
export const upcomingTime = (lecture: LearningLecture, now: number) => (isAfter(lecture.startsAt, now) ? lecture.startsAt : null);

export function progressOf(lectures: LearningLecture[]) {
  const completed = lectures.filter((lecture) => lecture.completed).length;
  return {
    completed,
    total: lectures.length,
    percent: lectures.length > 0 ? Math.round((completed / lectures.length) * 100) : 0,
  };
}

export function allLectures(learning: CourseLearning): LearningLecture[] {
  return learning.subjects.flatMap((subject) => subject.chapters.flatMap((chapter) => chapter.lectures));
}

/** এরপর কখন কোনো লেকচার খুলবে বা ক্লাস শুরু/শেষ হবে (ms); তখন page নিজে নতুন হয় */
export function nextChangeAt(learning: CourseLearning, now: number): number | null {
  const times = allLectures(learning)
    .flatMap((lecture) => [lecture.startsAt, lecture.endsAt])
    .flatMap((iso) => (iso && Date.parse(iso) > now ? [Date.parse(iso)] : []));
  return times.length > 0 ? Math.min(...times) : null;
}
