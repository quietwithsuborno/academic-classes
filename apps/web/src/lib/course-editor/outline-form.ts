import type { StaffOutline } from "@/lib/api/staff-types";
import type { OutlineValue } from "@/lib/api/staff-types";
import { getYouTubeId } from "@/lib/youtube";
import { cleaned, readLines, textOf, tidyText, tooLong, type Words, wordsOf } from "./text";

// সিলেবাসের ঘরগুলো আর API-র রূপের মাঝের হিসাব (G-23 "সিলেবাস")। এখানে কোনো React নেই।
//
// `OutlineValue`: API-র রূপ, পুরো সিলেবাস একসাথে। `OutlineForm`: ঘরে যা লেখা, হুবহু।
// নতুন অধ্যায় বা লেকচারের id page বানায়; জমা হলে database-এর id বসে (outline-merge.ts)।

export type OutlineSubject = OutlineValue["subjects"][number];
export type OutlineChapter = OutlineSubject["chapters"][number];
export type OutlineLecture = OutlineChapter["lectures"][number];
export type Schedule = NonNullable<OutlineValue["schedule"]>;
export type WeekDay = Schedule["days"][number];

export const weekDays: WeekDay[] = ["saturday", "sunday", "monday", "tuesday", "wednesday", "thursday", "friday"];

export type VideoRow = {
  id: string;
  link: string;
  /** YouTube থেকে আসা সময়; এখনো না জানলে null */
  seconds: number | null;
};
export type LectureForm = {
  /** Page-এ চেনার নাম। জমা হলে `id` বদলায়, এটা না: লিখতে থাকা ঘর তাই হাতছাড়া হয় না। */
  key: string;
  id: string;
  title: Words;
  isFree: boolean;
  /** হাতে দেওয়া সময়; null হলে সপ্তাহের ক্লাস থেকে নিজে বসে */
  opensAt: string | null;
  videos: VideoRow[];
  /** এক লাইনে একটা */
  topics: Words;
};
export type ChapterForm = { key: string; id: string; title: Words; lectures: LectureForm[] };
export type SubjectForm = { key: string; id: string; subjectId: string; chapters: ChapterForm[] };
/** তিনটাই না দেওয়া পর্যন্ত কোনো ক্লাসের দিন নেই */
export type ScheduleForm = { startsOn: string; time: string; days: WeekDay[] };
export type OutlineForm = { layout: OutlineValue["layout"]; schedule: ScheduleForm; subjects: SubjectForm[] };

/** API-র সীমা (packages/contracts/src/learning.ts) */
export const outlineLimits = { title: 200, topic: 200, topics: 50, videos: 20, chapters: 200, addedChapters: 100, addedLectures: 200 };

// ---------- API থেকে ----------

export function outlineValueOf({ layout, schedule, subjects }: StaffOutline): OutlineValue {
  return {
    layout,
    schedule: schedule && tidySchedule(schedule),
    subjects: subjects.map(({ id, subjectId, chapters }) => ({
      id,
      subjectId,
      chapters: chapters.map(({ id, title, lectures }) => ({
        id,
        title: tidyText(title),
        lectures: lectures.map((lecture) => ({
          id: lecture.id,
          title: tidyText(lecture.title),
          isFree: lecture.isFree,
          opensAt: lecture.opensAtByHand ? lecture.opensAt : null,
          parts: lecture.parts.map(({ videoId, durationSeconds }) => ({ video: videoId, durationSeconds })),
          topics: lecture.topics.map(tidyText),
        })),
      })),
    })),
  };
}
const tidySchedule = ({ startsOn, time, days }: Schedule): Schedule => ({
  startsOn,
  time,
  days: weekDays.filter((day) => days.includes(day)),
});

export const lectureFormOf = ({ id, title, isFree, opensAt, parts, topics }: OutlineLecture): LectureForm => ({
  key: id,
  id,
  title: wordsOf(title),
  isFree,
  opensAt,
  videos: parts.map(({ video, durationSeconds }, index) => ({
    id: `${index}-${video}`,
    link: `https://youtu.be/${video}`,
    seconds: durationSeconds,
  })),
  topics: {
    bn: topics.map(({ bn }) => bn).join("\n"),
    en: topics.some(({ en }) => en) ? topics.map(({ en }) => en ?? "").join("\n") : "",
  },
});
export const chapterFormOf = ({ id, title, lectures }: OutlineChapter): ChapterForm => ({
  key: id,
  id,
  title: wordsOf(title),
  lectures: lectures.map(lectureFormOf),
});
export const outlineFormOf = ({ layout, schedule, subjects }: OutlineValue): OutlineForm => ({
  layout,
  schedule: schedule ?? { startsOn: "", time: "", days: [] },
  subjects: subjects.map(({ id, subjectId, chapters }) => ({ key: id, id, subjectId, chapters: chapters.map(chapterFormOf) })),
});

const newIds = () => {
  const id = crypto.randomUUID();
  return { key: id, id };
};
export const newChapter = (title: string): ChapterForm => ({ ...newIds(), title: { bn: title, en: "" }, lectures: [] });
export const newSubject = (subjectId: string): SubjectForm => ({ ...newIds(), subjectId, chapters: [] });
export const newLecture = (title = "", videos: VideoRow[] = []): LectureForm => ({
  ...newIds(),
  title: { bn: title, en: "" },
  isFree: false,
  opensAt: null,
  videos,
  topics: { bn: "", en: "" },
});
export const newVideo = (link = "", seconds: number | null = null): VideoRow => ({ id: crypto.randomUUID(), link, seconds });

// ---------- দেখা আর খোঁজা ----------

export const chaptersIn = ({ subjects }: OutlineForm) => subjects.flatMap(({ chapters }) => chapters);
export const lecturesIn = (form: OutlineForm) => chaptersIn(form).flatMap(({ lectures }) => lectures);
export const lecturesOfValue = ({ subjects }: OutlineValue) =>
  subjects.flatMap(({ chapters }) => chapters.flatMap(({ lectures }) => lectures));

// ---------- বদল ----------

export const withoutItem = (form: OutlineForm, key: string): OutlineForm => ({
  ...form,
  subjects: form.subjects
    .filter((subject) => subject.key !== key)
    .map((subject) => ({
      ...subject,
      chapters: subject.chapters
        .filter((chapter) => chapter.key !== key)
        .map((chapter) => ({ ...chapter, lectures: chapter.lectures.filter((lecture) => lecture.key !== key) })),
    })),
});
/** বিষয়ের শেষে নতুন অধ্যায় */
export const withNewChapters = (form: OutlineForm, subjectKey: string, added: ChapterForm[]): OutlineForm => ({
  ...form,
  subjects: form.subjects.map((subject) =>
    subject.key === subjectKey ? { ...subject, chapters: [...subject.chapters, ...added] } : subject,
  ),
});
export const withChapter = (form: OutlineForm, key: string, change: (chapter: ChapterForm) => ChapterForm): OutlineForm => ({
  ...form,
  subjects: form.subjects.map((subject) => ({
    ...subject,
    chapters: subject.chapters.map((chapter) => (chapter.key === key ? change(chapter) : chapter)),
  })),
});
export const withLecture = (form: OutlineForm, key: string, change: (lecture: LectureForm) => LectureForm): OutlineForm => ({
  ...form,
  subjects: form.subjects.map((subject) => ({
    ...subject,
    chapters: subject.chapters.map((chapter) =>
      chapter.lectures.some((lecture) => lecture.key === key)
        ? { ...chapter, lectures: chapter.lectures.map((lecture) => (lecture.key === key ? change(lecture) : lecture)) }
        : chapter,
    ),
  })),
});
/** `to`: সরানোর পরে `items`-এর কোন জায়গায় থাকবে */
export function moved<T extends { key: string }>(items: T[], key: string, to: number): T[] {
  const item = items.find((one) => one.key === key);
  return item ? items.filter((one) => one !== item).toSpliced(to, 0, item) : items;
}
/** লেকচারটা `chapterKey`-এর অধ্যায়ের `to` নম্বর জায়গায় */
export function withLectureMoved(form: OutlineForm, key: string, chapterKey: string, to: number): OutlineForm {
  const lecture = lecturesIn(form).find((one) => one.key === key);
  if (!lecture) return form;
  return withChapter(withoutItem(form, key), chapterKey, (chapter) => ({ ...chapter, lectures: chapter.lectures.toSpliced(to, 0, lecture) }));
}

/** সব ভিডিওর মোট সেকেন্ড; কোনোটার সময় না জানলে null */
export function totalSeconds(videos: { seconds: number | null }[]): number | null {
  let total = 0;
  for (const { seconds } of videos) {
    if (seconds === null) return null;
    total += seconds;
  }
  return videos.length > 0 ? total : null;
}

// ---------- ঘর থেকে API-তে ----------

export type LectureField = "title" | "videos" | "topics";
export type LectureProblem = "missing" | "tooLong" | "tooMany" | "video";
export type LectureProblems = Partial<Record<LectureField, LectureProblem>>;

const titleProblem = (title: Words): LectureProblem | undefined =>
  tooLong(title, outlineLimits.title) ? "tooLong" : cleaned(title.bn) === "" ? "missing" : undefined;

export function lectureProblems({ title, videos, topics }: LectureForm): LectureProblems {
  const problems: LectureProblems = {};
  const nameProblem = titleProblem(title);
  if (nameProblem) problems.title = nameProblem;
  const links = videos.map(({ link }) => link.trim()).filter(Boolean);
  if (links.some((link) => !getYouTubeId(link))) problems.videos = "video";
  else if (links.length > outlineLimits.videos) problems.videos = "tooMany";
  const { problem } = readLines(topics, outlineLimits.topic, outlineLimits.topics);
  if (problem) problems.topics = problem;
  return problems;
}
export const chapterProblem = ({ title }: ChapterForm) => titleProblem(title);

/** কিছুই লেখা হয়নি: "একটা লেকচার" চেপে ছেড়ে দেওয়া */
export const isEmptyLecture = ({ title, videos, topics, isFree, opensAt }: LectureForm) =>
  !isFree && opensAt === null && [title.bn, title.en, topics.bn, topics.en, ...videos.map(({ link }) => link)].every((text) => text.trim() === "");

/** তিনটার কিছু দেওয়া, কিছু বাকি */
export const isHalfSchedule = ({ startsOn, time, days }: ScheduleForm) => {
  const given = [startsOn !== "", time !== "", days.length > 0].filter(Boolean).length;
  return given > 0 && given < 3;
};
const isRealDate = (date: string) => /^20[2-9]\d-\d\d-\d\d$/.test(date);
export const scheduleProblem = (schedule: ScheduleForm): "half" | "date" | undefined =>
  schedule.startsOn !== "" && !isRealDate(schedule.startsOn) ? "date" : isHalfSchedule(schedule) ? "half" : undefined;

export type OutlineProblem = { chapterId?: string; lectureId?: string };

/**
 * এখনকার ঘর থেকে পাঠানোর মান। যে ঘর এখন পাঠানো যায় না সেখানে আগের জমা মান যায়, আর নতুন জিনিস হলে সেটা বাদ থাকে।
 * `unfinished`: ফাঁকা নামও জমা রাখা যায় কি না (প্রকাশিত কোর্সে যায়; সাইটে দেওয়ার আগে লাগবে)।
 */
export function readOutline(form: OutlineForm, saved: OutlineValue, { unfinished }: { unfinished: boolean }) {
  const oldChapters = new Map(saved.subjects.flatMap(({ chapters }) => chapters).map((chapter) => [chapter.id, chapter]));
  const oldLectures = new Map(lecturesOfValue(saved).map((lecture) => [lecture.id, lecture]));
  let problems = 0;
  let held = false;
  /** false: আগের মানটাই যাবে */
  const usable = (problem: LectureProblem | undefined) => {
    if (!problem) return true;
    problems += 1;
    if (problem === "missing" && unfinished) return true;
    held = true;
    return false;
  };

  const lectureOf = (lecture: LectureForm): OutlineLecture[] => {
    const old = oldLectures.get(lecture.id);
    if (!old && isEmptyLecture(lecture)) return [];
    const issues = lectureProblems(lecture);
    const [titleOk, videosOk, topicsOk] = [usable(issues.title), usable(issues.videos), usable(issues.topics)];
    if (!old && !(titleOk && videosOk && topicsOk)) return [];
    return [
      {
        id: lecture.id,
        title: titleOk || !old ? textOf(lecture.title) : old.title,
        isFree: lecture.isFree,
        opensAt: lecture.opensAt,
        parts:
          videosOk || !old
            ? lecture.videos.flatMap(({ link, seconds }) => {
                const video = getYouTubeId(link.trim());
                return video ? [{ video, durationSeconds: seconds }] : [];
              })
            : old.parts,
        topics: topicsOk || !old ? readLines(lecture.topics, outlineLimits.topic, outlineLimits.topics).value : old.topics,
      },
    ];
  };
  const chapterOf = (chapter: ChapterForm): OutlineChapter[] => {
    const old = oldChapters.get(chapter.id);
    const titleOk = usable(chapterProblem(chapter));
    if (!old && !titleOk) return [];
    return [
      {
        id: chapter.id,
        title: titleOk || !old ? textOf(chapter.title) : old.title,
        lectures: chapter.lectures.flatMap(lectureOf),
      },
    ];
  };

  const { startsOn, time, days } = form.schedule;
  const badSchedule = scheduleProblem(form.schedule);
  if (badSchedule) {
    problems += 1;
    held = true;
  }
  const value: OutlineValue = {
    layout: form.layout,
    schedule: badSchedule ? saved.schedule : startsOn === "" ? null : tidySchedule({ startsOn, time, days }),
    subjects: form.subjects.map(({ id, subjectId, chapters }) => ({ id, subjectId, chapters: chapters.flatMap(chapterOf) })),
  };
  return { value, problems, held };
}
