// Mock: আর্কাইভ, মানে আগের বছরের ক্লাস (D-243)। কোন অধ্যায়ে কোন সালের কোন ক্লাস, কোন ক্রমে — সব Admin হাতে সাজান;
// নিজে নিজে কিছু আসে না। এখানে শুধু ভিডিও আর ক্লাস লেকচার, পরীক্ষা বা হোমওয়ার্ক নেই।
// Backend এলে `/me/courses/:slug`-এর `archive` অংশ। তালিকায় না থাকা কোর্সে আর্কাইভ নেই, তখন tab-ও নেই।

import type { CourseLecture, LocalizedText } from "@/lib/types";

export type MockArchiveChapter = {
  id: string;
  subjectId: string;
  number: number;
  title: LocalizedText;
  /** নতুন কোর্সের কোন অধ্যায়ের পুরোনো ক্লাস; সেই অধ্যায় না থাকলে null */
  forChapterId: string | null;
  lectures: (CourseLecture & { recordedYear: number })[];
};

const archived = (id: string, recordedYear: number, title: LocalizedText, durationMinutes: number) => ({
  id,
  title,
  durationMinutes,
  recordedYear,
  partCount: 1,
  hasPracticeExam: false,
  isFree: false,
  freeVideoUrl: null,
  topics: [],
});

const archiveBySlug: Record<string, MockArchiveChapter[]> = {
  "ssc-physics-full-course": [
    {
      id: "ssc-phy-old-c3",
      subjectId: "physics",
      number: 3,
      title: { bn: "বল", en: "Force" },
      forChapterId: "ssc-phy-c3",
      lectures: [
        archived("ssc-phy-old-l1", 2025, { bn: "নিউটনের গতিসূত্র", en: "Newton's Laws of Motion" }, 82),
        archived("ssc-phy-old-l2", 2025, { bn: "ভরবেগ ও সংঘর্ষ", en: "Momentum and Collisions" }, 64),
        // একই অধ্যায়ে আলাদা সালের ক্লাসও থাকতে পারে
        archived("ssc-phy-old-l3", 2024, { bn: "ঘর্ষণ", en: "Friction" }, 51),
      ],
    },
    {
      id: "ssc-phy-old-c4",
      subjectId: "physics",
      number: 4,
      title: { bn: "কাজ, ক্ষমতা ও শক্তি", en: "Work, Power and Energy" },
      forChapterId: "ssc-phy-c4",
      lectures: [
        archived("ssc-phy-old-l4", 2024, { bn: "কাজ ও শক্তি", en: "Work and Energy" }, 73),
        archived("ssc-phy-old-l5", 2024, { bn: "ক্ষমতা ও কর্মদক্ষতা", en: "Power and Efficiency" }, 58),
      ],
    },
    {
      id: "ssc-phy-old-c5",
      subjectId: "physics",
      number: 5,
      title: { bn: "পদার্থের অবস্থা ও চাপ", en: "States of Matter and Pressure" },
      forChapterId: null,
      lectures: [
        archived("ssc-phy-old-l6", 2025, { bn: "চাপ ও ঘনত্ব", en: "Pressure and Density" }, 67),
        archived("ssc-phy-old-l7", 2025, { bn: "প্যাসকেল ও আর্কিমিডিসের সূত্র", en: "Pascal's and Archimedes' Principles" }, 76),
      ],
    },
  ],
};

/** Admin-এর সাজানো ক্রমে */
export function getMockCourseArchive(courseSlug: string): MockArchiveChapter[] {
  return archiveBySlug[courseSlug] ?? [];
}
