// D-10: দেখার অবস্থান আর "শেষ" cookie-তে রাখা (mock)। Route handler (অবস্থান) আর server action (শেষ) দুটোই এটা ডাকে।
// Backend এলে `PUT /me/lectures/:id/progress` আর `POST /me/lectures/:id/complete`।

import { cookies } from "next/headers";
import { archiveLearning, lectureStatus, lecturesOf } from "@/lib/course-learning";
import type { LearningSubject } from "@/lib/types";
import { getMockAuth } from "./auth";
import { getMockCourseLearning } from "./course-learning";
import { MOCK_LECTURE_PROGRESS_COOKIE, archiveProgressKey, decodeProgress, encodeProgress } from "./lecture-progress-state";
import { mockCookieOptions } from "./mock-session";

/** `seconds` = "done" হলে লেকচার শেষ। লেকচারটা student-এর জন্য খোলা না হলে কিছুই করে না → false */
export async function saveMockLectureProgress(courseSlug: unknown, lectureId: unknown, seconds: unknown): Promise<boolean> {
  if (typeof courseSlug !== "string" || typeof lectureId !== "string") return false;
  const finished = seconds === "done";
  if (!finished && !(typeof seconds === "number" && Number.isFinite(seconds) && seconds >= 0)) return false;
  if ((await getMockAuth()).status !== "student") return false;
  const course = await getMockCourseLearning(courseSlug);
  if (!course) return false;
  const has = (item: LearningSubject) => lecturesOf(item).some(({ lecture }) => lecture.id === lectureId);
  // আর্কাইভের ক্লাস (D-243) আলাদা নামে save হয়
  const archived = course.archive.some(has);
  const learning = archived ? archiveLearning(course) : course;
  const key = archived ? archiveProgressKey(courseSlug) : courseSlug;
  const subject = learning.subjects.find(has);
  const lecture = subject && lecturesOf(subject).find((item) => item.lecture.id === lectureId)?.lecture;
  if (!subject || !lecture || learning.access === "expired") return false;
  const status = lectureStatus(learning, subject, lecture, Date.now());
  if (status === "locked" || status === "scheduled" || status === "live") return false;

  const store = await cookies();
  const all = decodeProgress(store.get(MOCK_LECTURE_PROGRESS_COOKIE)?.value);
  const before = all[key] ?? { done: [], at: {}, last: {}, subject: subject.id, seen: 0 };
  all[key] = {
    // আগে থেকেই শেষ থাকলে আবার লেখা লাগে না
    done: finished && !lecture.completed ? [...before.done, lectureId] : before.done,
    // ০ = আবার শুরু থেকে (নমুনা অগ্রগতির থামার জায়গাও এতে ঢাকা পড়ে)
    at: { ...before.at, [lectureId]: finished ? 0 : Math.floor(seconds as number) },
    last: { ...before.last, [subject.id]: lectureId },
    subject: subject.id,
    seen: Date.now(),
  };
  store.set(MOCK_LECTURE_PROGRESS_COOKIE, encodeProgress(all), mockCookieOptions);
  return true;
}
