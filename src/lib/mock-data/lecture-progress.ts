// Mock: কোন কোর্সে student কোন লেকচার শেষ করেছে আর কোথায় থেমেছে। কোর্সের অগ্রগতির সব সংখ্যা (D-01, D-02, D-09, D-11,
// P-03) এখান থেকে গোনা, তাই সব page-এ মেলে (SD-B06)। তালিকায় না থাকলে কিছুই দেখেনি।
// D-10-এ এই browser-এ যা দেখা হয়েছে (cookie) তা নমুনার উপরে বসে। Backend এলে `/me/courses/:slug/progress`।

import { cookies } from "next/headers";
import { getMockCourseDetail } from "./course-details";
import { MOCK_LECTURE_PROGRESS_COOKIE, decodeProgress } from "./lecture-progress-state";

type MockProgress = {
  completed: string[];
  /** কোন লেকচারে কোন সেকেন্ডে থেমেছে */
  resumeAt: Record<string, number>;
  /** বিষয় → শেষ দেখা লেকচার */
  lastLecture: Record<string, string>;
  lastSubjectId: string | null;
  hoursAgo: number;
};

const ids = (prefix: string, count: number, from = 1) => Array.from({ length: count }, (_, index) => `${prefix}-l${from + index}`);

const progressBySlug: Record<string, MockProgress> = {
  "ssc-physics-full-course": {
    completed: [...ids("ssc-phy", 4), "ssc-phy-l6"],
    resumeAt: { "ssc-phy-l5": 750 },
    lastLecture: { physics: "ssc-phy-l5" },
    lastSubjectId: "physics",
    hoursAgo: 3,
  },
  // প্রকাশ হওয়া সব লেকচার শেষ, পরেরটা আগামীকাল (CC-B06-এর "এখনো প্রকাশ হয়নি")
  "ssc-general-math": {
    completed: [...ids("ssc-general-math", 8), "ssc-general-math-l13"],
    resumeAt: {},
    lastLecture: { math: "ssc-general-math-l8", "higher-math": "ssc-general-math-l13" },
    lastSubjectId: "math",
    hoursAgo: 26,
  },
  "ssc-science-combo": {
    completed: [...ids("combo-physics", 4), ...ids("combo-chemistry", 3), "combo-biology-l1", ...ids("combo-math", 6)],
    resumeAt: { "combo-physics-l5": 1080, "combo-biology-l2": 300 },
    lastLecture: {
      "combo-physics": "combo-physics-l5",
      "combo-chemistry": "combo-chemistry-l3",
      "combo-biology": "combo-biology-l2",
      "combo-math": "combo-math-l6",
    },
    lastSubjectId: "combo-physics",
    hoursAgo: 50,
  },
  "ssc-ict-basics": {
    completed: ids("ssc-ict-basics", 3),
    resumeAt: {},
    lastLecture: { "ssc-ict-basics": "ssc-ict-basics-l3" },
    lastSubjectId: "ssc-ict-basics",
    hoursAgo: 200 * 24,
  },
  "ssc-bangla-1st-paper": {
    completed: ids("ssc-bangla-1st-paper", 2),
    resumeAt: {},
    lastLecture: { "ssc-bangla-1st-paper": "ssc-bangla-1st-paper-l2" },
    lastSubjectId: "ssc-bangla-1st-paper",
    hoursAgo: 300 * 24,
  },
};

const noProgress: MockProgress = { completed: [], resumeAt: {}, lastLecture: {}, lastSubjectId: null, hoursAgo: 0.1 };

/** শুধু নমুনার শেষ দেখা লেকচার (হোমওয়ার্ক কোন লেকচারে বসবে তা দেখার সাথে সাথে যেন না বদলায়) */
export function getMockSeedLastLecture(courseSlug: string, subjectId: string): string | null {
  return progressBySlug[courseSlug]?.lastLecture[subjectId] ?? null;
}

export async function getMockLectureProgress(courseSlug: string): Promise<MockProgress> {
  const seed = progressBySlug[courseSlug] ?? noProgress;
  const mine = decodeProgress((await cookies()).get(MOCK_LECTURE_PROGRESS_COOKIE)?.value)[courseSlug];
  if (!mine) return seed;
  return {
    completed: [...new Set([...seed.completed, ...mine.done])],
    resumeAt: { ...seed.resumeAt, ...mine.at },
    lastLecture: { ...seed.lastLecture, ...mine.last },
    lastSubjectId: mine.subject,
    hoursAgo: Math.max(0, (Date.now() - mine.seen) / 3_600_000),
  };
}

/** পুরো কোর্সের % = শেষ করা লেকচার / মোট লেকচার */
export async function getMockProgressPercent(courseSlug: string): Promise<number> {
  const total = getMockCourseDetail(courseSlug)?.detail.chapters.reduce((sum, chapter) => sum + chapter.lectures.length, 0) ?? 0;
  return total > 0 ? Math.round(((await getMockLectureProgress(courseSlug)).completed.length / total) * 100) : 0;
}
