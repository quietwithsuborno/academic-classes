import { connection } from "next/server";
import { loadMyCourse, loadMyCourses, loadMyProfile, type MyCourse, type MyCourseDetails } from "./api/me";
import type { Loaded } from "./api/public";
import { usesApi } from "./api/session";
import { getMockCourseDetail } from "./mock-data/course-details";
import { getMockCourseLearning } from "./mock-data/course-learning";
import { getMockEnrolledCourses } from "./mock-data/enrolled-courses";
import { getMockProfile } from "./mock-data/profile";
import { getCourses, getGrades } from "./public-site";
import type { Course, CourseLearning, LocalizedText } from "./types";

// শিক্ষার্থীর কোর্স আর তার লেকচার: API থাকলে আসল, না থাকলে mock। কতটুকু দেখা হলো, আগের বছরের ক্লাস আর প্র্যাকটিস
// API-তে এখনো নেই; সেগুলো `null` বা ফাঁকা হয়ে আসে, আর page তখন ওই অংশ দেখায় না।

export type StudiedCourse = {
  slug: string;
  title: LocalizedText;
  imageUrl: string;
  gradeSlug: string;
  /** কোর্স site-এ না থাকলে জানা যায় না */
  kind: "free" | "live" | "recorded" | null;
  /** ০–১০০; null = হিসাব রাখা হয় না */
  progressPercent: number | null;
  status: "active" | "old";
  /** পুরোনো কোর্স কবে শেষ (ISO) */
  endedAt: string | null;
  canWatch: boolean;
};

const kindOf = (course: Course): StudiedCourse["kind"] =>
  course.price === 0 ? "free" : course.deliveryType === "live" ? "live" : "recorded";

export async function getStudiedCourses(): Promise<Loaded<StudiedCourse[]>> {
  if (!usesApi()) {
    const [enrolled, all] = await Promise.all([getMockEnrolledCourses(), getCourses()]);
    const courses = new Map(all?.map((course) => [course.slug, course]));
    return {
      state: "ok",
      data: enrolled.flatMap((item) => {
        const course = courses.get(item.courseSlug);
        if (!course) return [];
        const isLive = getMockCourseDetail(course.slug)?.detail.deliveryType === "live";
        const { slug, title, imageUrl, gradeSlug } = course;
        const { status, progressPercent, endedAt, canWatch } = item;
        const kind = course.price === 0 ? "free" : isLive ? "live" : "recorded";
        return { slug, title, imageUrl, gradeSlug, kind, status, progressPercent, endedAt, canWatch };
      }),
    };
  }
  const [mine, all] = await Promise.all([loadMyCourses(), getCourses()]);
  if (mine.state !== "ok") return mine;
  const courses = new Map(all?.map((course) => [course.id, course]));
  return { state: "ok", data: mine.data.courses.map((course) => toStudied(course, courses.get(course.id))) };
}

function toStudied(mine: MyCourse, course: Course | undefined): StudiedCourse {
  return {
    slug: mine.slug,
    title: mine.title,
    imageUrl: mine.image.url,
    gradeSlug: mine.grade.slug,
    kind: course ? kindOf(course) : null,
    progressPercent: null,
    status: mine.isOpen ? "active" : "old",
    endedAt: mine.lastDay && `${mine.lastDay}T00:00:00+06:00`,
    canWatch: mine.isOpen,
  };
}

/** শিক্ষার্থীর শ্রেণি: সে নিজে যা দিয়েছে (D-321); না দিলে, বা সেটা এখন site-এ না থাকলে, তালিকার প্রথম কোর্সেরটা */
export async function getStudentGrade(courses: StudiedCourse[]): Promise<string | null> {
  const chosen = usesApi() ? await getChosenGrade() : (await getMockProfile())?.profile.gradeSlug;
  return chosen ?? courses[0]?.gradeSlug ?? null;
}

async function getChosenGrade(): Promise<string | undefined> {
  const [mine, grades] = await Promise.all([loadMyProfile(), getGrades()]);
  const id = mine.state === "ok" ? mine.data.grade?.id : undefined;
  return grades?.find((grade) => grade.id === id)?.slug;
}

export type CourseStudy = { course: { slug: string; title: LocalizedText }; learning: CourseLearning };

/** `missing`: কোর্সটা নেই, বা এই শিক্ষার্থীর না। সময় পড়তে পারে, তাই `await connection()`-এর পরে ডাকা। */
export async function getCourseStudy(slug: string): Promise<Loaded<CourseStudy>> {
  if (!usesApi()) {
    const course = getMockCourseDetail(slug)?.course;
    const learning = course && (await getMockCourseLearning(slug));
    return learning ? { state: "ok", data: { course, learning } } : { state: "missing" };
  }
  const answer = await loadMyCourse(slug);
  if (answer.state !== "ok") return answer;
  return { state: "ok", data: { course: answer.data, learning: toLearning(answer.data) } };
}

/** Browser-এর tab-এর নাম; আনা না গেলে null */
export async function getStudyTitle(slug: string): Promise<LocalizedText | null> {
  if (!usesApi()) return getMockCourseDetail(slug)?.course.title ?? null;
  await connection(); // metadata আগে থেকে বানানোর চেষ্টা হয়, আর API ডাকা এখনকার সময় পড়ে (D-96)
  const answer = await loadMyCourse(slug);
  return answer.state === "ok" ? answer.data.title : null;
}

function toLearning({ slug, syllabus }: MyCourseDetails): CourseLearning {
  // ক্রম ধরে খোলা (২) শেষ দেখার হিসাব ছাড়া হয় না, আর লাইভ ক্লাস (৪) এখনো নেই। দুটোতেই API সব ভিডিও দেয়,
  // তাই page-ও সব খোলা দেখায়।
  const layout = syllabus.layout === 3 ? 3 : 1;
  return {
    courseSlug: slug,
    layout,
    access: "active",
    tracksProgress: false,
    endsAt: null,
    watchUntil: null,
    mentorNames: [],
    lastSubjectId: null,
    archive: [],
    subjects: syllabus.subjects.map((subject) => ({
      id: subject.id,
      name: subject.name,
      lastLectureId: null,
      chapters: subject.chapters.map((chapter, index) => ({
        id: chapter.id,
        number: index + 1,
        title: chapter.title,
        lectures: chapter.lectures.map((lecture) => ({
          id: lecture.id,
          title: lecture.title,
          isFree: lecture.isFree,
          topics: lecture.topics,
          partCount: lecture.parts,
          durationMinutes: lecture.durationSeconds && Math.max(1, Math.round(lecture.durationSeconds / 60)),
          hasPracticeExam: false,
          completed: false,
          resumeAtSeconds: 0,
          // ফ্রি লেকচার তারিখের আগেও দেখা যায়
          startsAt: lecture.isFree ? null : lecture.opensAt,
          isUndated: lecture.parts === 0 || (layout === 3 && !lecture.isFree && !lecture.opensAt),
          endsAt: null,
          mentorName: null,
          practice: null,
        })),
      })),
    })),
  };
}
