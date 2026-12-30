// Mock: কোর্সের ভেতরের data (D-09, D-11) আর Dashboard-এর "চালিয়ে যাও" (D-01)। সময় এখনকার থেকে, তাই শুধু page-এর
// `await connection()`-এর পরে (D-96)। Backend এলে `/me/courses/:slug`, `/me/courses/continue`।

import { archiveSettings } from "@/config/site";
import { lectureStatus, lecturesOf, resumeTarget } from "@/lib/course-learning";
import type { ContinueWatchingItem, CourseLearning, LearningAccess } from "@/lib/types";
import { getMockCourseAccess } from "./course-access";
import { getMockCourseArchive } from "./course-archive";
import { getMockCourseDetail, getMockLectureTimes } from "./course-details";
import { getMockSubjectChapters } from "./course-subjects";
import { getMockEnrolledCourses } from "./enrolled-courses";
import { getMockLecturePractice } from "./exams";
import { getMockLectureProgress } from "./lecture-progress";
import { archiveProgressKey } from "./lecture-progress-state";
import { getMockMentors } from "./mentors";

const ACTIVE_UNTIL = "2027-06-30T00:00:00+06:00";

/** কোর্সটা না থাকলে বা student এতে ভর্তি না হলে null */
export async function getMockCourseLearning(courseSlug: string): Promise<CourseLearning | null> {
  const found = getMockCourseDetail(courseSlug);
  if (!found) return null;
  const { detail } = found;
  const enrolled = (await getMockEnrolledCourses()).find((course) => course.courseSlug === courseSlug);
  if (!enrolled && !(await getMockCourseAccess(courseSlug)).paymentPending) return null;
  const access: LearningAccess = !enrolled
    ? "payment-pending"
    : enrolled.status === "active"
      ? "active"
      : enrolled.canWatch
        ? "old"
        : "expired";

  const progress = await getMockLectureProgress(courseSlug);
  const completed = new Set(progress.completed);
  // পুরোনো কোর্সে সব ক্লাস হয়ে গেছে, তারিখ আর দরকার নেই
  const times = detail.layout >= 3 && access === "active" ? getMockLectureTimes(detail) : new Map<string, string>();
  const mentors = detail.mentorSlugs.flatMap((slug) => getMockMentors().find((mentor) => mentor.slug === slug)?.name ?? []);

  const subjects = getMockSubjectChapters(courseSlug);
  const archiveChapters = archiveSettings.enabled ? getMockCourseArchive(courseSlug) : [];
  const archiveProgress = await getMockLectureProgress(archiveProgressKey(courseSlug));

  return {
    courseSlug,
    layout: detail.layout,
    access,
    tracksProgress: true,
    endsAt: enrolled?.endedAt ?? (access === "active" ? ACTIVE_UNTIL : null),
    watchUntil: enrolled?.watchUntil ?? null,
    mentorNames: mentors,
    lastSubjectId: progress.lastSubjectId,
    archive: subjects.flatMap((subject) => {
      const chapters = archiveChapters.filter((chapter) => chapter.subjectId === subject.id);
      if (chapters.length === 0) return [];
      return {
        id: subject.id,
        name: subject.name,
        lastLectureId: archiveProgress.lastLecture[subject.id] ?? null,
        chapters: chapters.map(({ id, number, title, forChapterId, lectures }) => ({
          id,
          number,
          title,
          forChapterId,
          lectures: lectures.map((lecture) => ({
            ...lecture,
            completed: archiveProgress.completed.includes(lecture.id),
            resumeAtSeconds: archiveProgress.resumeAt[lecture.id] ?? 0,
            startsAt: null,
            endsAt: null,
            mentorName: null,
            practice: null,
          })),
        })),
      };
    }),
    subjects: subjects.map((subject) => ({
      id: subject.id,
      name: subject.name,
      lastLectureId: progress.lastLecture[subject.id] ?? null,
      chapters: subject.chapters.map((chapter, chapterIndex) => ({
        id: chapter.id,
        number: chapterIndex + 1,
        title: chapter.title,
        lectures: chapter.lectures.map((lecture) => {
          const startsAt = times.get(lecture.id) ?? null;
          return {
            ...lecture,
            completed: completed.has(lecture.id),
            resumeAtSeconds: progress.resumeAt[lecture.id] ?? 0,
            startsAt,
            endsAt:
              detail.layout === 4 && startsAt
                ? new Date(Date.parse(startsAt) + (lecture.durationMinutes ?? 60) * 60_000).toISOString()
                : null,
            mentorName: detail.layout === 4 ? (mentors[0] ?? null) : null,
            practice: getMockLecturePractice(lecture),
          };
        }),
      })),
    })),
  };
}

/** প্রতি চলমান কোর্সে শেষ দেখা লেকচার, সম্প্রতি দেখা আগে (D-B04) */
export async function getMockContinueWatching(): Promise<ContinueWatchingItem[]> {
  const courses = (await getMockEnrolledCourses()).filter((course) => course.status === "active");
  const now = Date.now();
  const items = await Promise.all(
    courses.map(async (course): Promise<ContinueWatchingItem[]> => {
      const learning = await getMockCourseLearning(course.courseSlug);
      const subject = learning?.subjects.find((item) => item.id === learning.lastSubjectId) ?? learning?.subjects[0];
      if (!learning || !subject) return [];
      const next = resumeTarget(learning, subject, now);
      // পরের লেকচার এখনো প্রকাশ না হলে শেষ দেখাটাই
      const target =
        next && lectureStatus(learning, subject, next.lecture, now) === "scheduled"
          ? lecturesOf(subject).find(({ lecture }) => lecture.id === subject.lastLectureId)
          : next;
      if (!target) return [];
      return [
        {
          courseSlug: course.courseSlug,
          chapterNumber: target.chapter.number,
          lectureId: target.lecture.id,
          lectureTitle: target.lecture.title,
          progressPercent: course.progressPercent,
          resumeAtSeconds: target.lecture.resumeAtSeconds,
        },
      ];
    })
  );
  return items.flat();
}
