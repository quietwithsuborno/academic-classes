import { api } from "@/lib/api/client";
import { type Answered, answerTime, ask } from "@/lib/api/staff-call";
import type { OutlineValue, StaffOutline } from "@/lib/api/staff-types";
import type { AddedItems } from "./outline-merge";
import { type OutlineLecture, outlineLimits } from "./outline-form";
import { same } from "./text";

// সিলেবাসের বদল API-তে পাঠানো, একবারে একটা request।
//
// - প্রকাশিত কোর্সে পুরো সিলেবাস একসাথে যায় আর জমা থাকে।
// - খসড়ায় প্রতিটা বদলের নিজের route। কোনটা আগে যাবে তা এখানে ঠিক হয়: আগে যোগ, তারপর ক্রম, শেষে লেখা। একটা হলে নতুন
//   অবস্থা এনে আবার দেখা হয় আর কী বাকি, তাই মাঝপথে থামলেও পরে ঠিক সেখান থেকেই চলে।

export type OutlineStep = {
  send: () => Promise<Answered<unknown>>;
  /** কাজ হলে API-তে যা থাকার কথা। নতুন জিনিসের id তখনো জানা যায় না, তাই যোগের পরে আগেরটাই। */
  after: OutlineValue;
  /** যোগের ধাপে: কোন তালিকায়, আর page-এর দেওয়া id-গুলো যে ক্রমে গেছে */
  added?: AddedItems;
};

type Course = { id: string; status: string };

/** `from`-কে `to` বানানোর পরের ধাপ; কিছু বাকি না থাকলে null */
export function nextOutlineStep(course: Course, outline: StaffOutline, from: OutlineValue, to: OutlineValue): OutlineStep | null {
  if (same(from, to)) return null;
  const options = { params: { path: { id: course.id } } };
  const { version, draftVersion } = outline;
  if (course.status !== "draft") {
    return {
      after: to,
      send: () =>
        ask(api.PUT("/api/v1/staff/courses/{id}/outline", { ...options, body: { version, draftVersion, value: to }, signal: answerTime() })),
    };
  }

  if (from.layout !== to.layout) {
    const { layout } = to;
    return {
      after: { ...from, layout },
      send: () => ask(api.PUT("/api/v1/staff/courses/{id}/outline/layout", { ...options, body: { version, layout }, signal: answerTime() })),
    };
  }
  if (!same(from.schedule, to.schedule)) {
    const { schedule } = to;
    return {
      after: { ...from, schedule },
      send: () => ask(api.PUT("/api/v1/staff/courses/{id}/outline/schedule", { ...options, body: { version, schedule }, signal: answerTime() })),
    };
  }

  // ---------- যোগ ----------
  const has = (items: { id: string }[], id: string) => items.some((item) => item.id === id);
  const newSubject = to.subjects.find(({ id }) => !has(from.subjects, id));
  if (newSubject) {
    const { subjectId } = newSubject;
    return {
      after: from,
      added: { parent: null, ids: [newSubject.id] },
      send: () => ask(api.POST("/api/v1/staff/courses/{id}/subjects", { ...options, body: { version, subjectId }, signal: answerTime() })),
    };
  }
  const fromChapters = from.subjects.flatMap(({ chapters }) => chapters);
  for (const { id: courseSubjectId, chapters } of to.subjects) {
    const added = chapters.filter(({ id }) => !has(fromChapters, id)).slice(0, outlineLimits.addedChapters);
    if (added.length === 0) continue;
    return {
      after: from,
      added: { parent: courseSubjectId, ids: added.map(({ id }) => id) },
      send: () =>
        ask(
          api.POST("/api/v1/staff/courses/{id}/chapters", {
            ...options,
            body: { version, courseSubjectId, titles: added.map(({ title }) => title) },
            signal: answerTime(),
          }),
        ),
    };
  }
  const toChapters = to.subjects.flatMap(({ chapters }) => chapters);
  const fromLectures = new Map(fromChapters.flatMap(({ lectures }) => lectures).map((lecture) => [lecture.id, lecture]));
  for (const { id: chapterId, lectures } of toChapters) {
    const added = lectures.filter(({ id }) => !fromLectures.has(id)).slice(0, outlineLimits.addedLectures);
    if (added.length === 0) continue;
    return {
      after: from,
      added: { parent: chapterId, ids: added.map(({ id }) => id) },
      send: () =>
        ask(
          api.POST("/api/v1/staff/courses/{id}/lectures", {
            ...options,
            body: { version, chapterId, lectures: added.map(({ title, parts }) => ({ title, parts })) },
            signal: answerTime(),
          }),
        ),
    };
  }

  // ---------- ক্রম ----------
  const order = (body: OrderBody) => () =>
    ask(api.PUT("/api/v1/staff/courses/{id}/outline/order", { ...options, body: { version, ...body }, signal: answerTime() }));
  /** API সব id চায়, তাই এর মাঝে যোগ হওয়া কিছু থাকলে শেষে */
  const complete = (wanted: string[], now: string[]) => [...wanted, ...now.filter((id) => !wanted.includes(id))];
  const idsOf = (items: { id: string }[]) => items.map(({ id }) => id);
  const sorted = <T extends { id: string }>(items: T[], ids: string[]) =>
    ids.flatMap((id) => items.find((item) => item.id === id) ?? []);

  const subjectIds = complete(idsOf(to.subjects), idsOf(from.subjects));
  if (!same(subjectIds, idsOf(from.subjects))) {
    return { after: { ...from, subjects: sorted(from.subjects, subjectIds) }, send: order({ of: "subjects", ids: subjectIds }) };
  }
  for (const subject of from.subjects) {
    const now = idsOf(subject.chapters);
    const ids = complete(idsOf(to.subjects.find(({ id }) => id === subject.id)?.chapters ?? []), now);
    if (same(ids, now)) continue;
    return {
      after: withChapters(from, (chapter) => chapter, subject.id, ids),
      send: order({ of: "chapters", courseSubjectId: subject.id, ids }),
    };
  }
  for (const chapter of fromChapters) {
    const now = idsOf(chapter.lectures);
    // অন্য অধ্যায়ে যাওয়ার লেকচার এখান থেকে যায় সেই অধ্যায়ের পালায়
    const ids = complete(idsOf(toChapters.find(({ id }) => id === chapter.id)?.lectures ?? []), now);
    if (same(ids, now)) continue;
    const moved = new Set(ids);
    const lectures = ids.flatMap((id) => fromLectures.get(id) ?? []);
    return {
      after: withChapters(from, (one) =>
        one.id === chapter.id ? { ...one, lectures } : { ...one, lectures: one.lectures.filter(({ id }) => !moved.has(id)) },
      ),
      send: order({ of: "lectures", chapterId: chapter.id, ids }),
    };
  }

  // ---------- লেখা ----------
  const versions = new Map(
    outline.subjects.flatMap(({ chapters }) => chapters).flatMap((chapter) => [chapter, ...chapter.lectures]).map((item) => [item.id, item.version]),
  );
  const versionOf = (id: string) => versions.get(id) ?? 1;
  for (const { id: chapterId, title } of toChapters) {
    const old = fromChapters.find(({ id }) => id === chapterId);
    if (!old || same(old.title, title)) continue;
    return {
      after: withChapters(from, (chapter) => (chapter.id === chapterId ? { ...chapter, title } : chapter)),
      send: () =>
        ask(
          api.PUT("/api/v1/staff/courses/{id}/chapters/{chapterId}", {
            params: { path: { id: course.id, chapterId } },
            body: { version: versionOf(chapterId), title },
            signal: answerTime(),
          }),
        ),
    };
  }
  for (const lecture of toChapters.flatMap(({ lectures }) => lectures)) {
    const { id: lectureId, isFree } = lecture;
    const old = fromLectures.get(lectureId);
    if (!old || same(old, lecture)) continue;
    const path = { params: { path: { id: course.id, lectureId } } };
    const write = (next: OutlineLecture) =>
      withChapters(from, (chapter) => ({ ...chapter, lectures: chapter.lectures.map((one) => (one.id === lectureId ? next : one)) }));
    if (old.isFree !== isFree) {
      return {
        after: write({ ...old, isFree }),
        send: () =>
          ask(
            api.PUT("/api/v1/staff/courses/{id}/lectures/{lectureId}/free", {
              ...path,
              body: { version: versionOf(lectureId), isFree },
              signal: answerTime(),
            }),
          ),
      };
    }
    const { title, parts, topics, opensAt } = lecture;
    return {
      after: write(lecture),
      send: () =>
        ask(
          api.PUT("/api/v1/staff/courses/{id}/lectures/{lectureId}", {
            ...path,
            body: { version: versionOf(lectureId), title, parts, topics, opensAt },
            signal: answerTime(),
          }),
        ),
    };
  }
  return null;
}

type OrderBody =
  | { of: "subjects"; ids: string[] }
  | { of: "chapters"; courseSubjectId: string; ids: string[] }
  | { of: "lectures"; chapterId: string; ids: string[] };
type Chapter = OutlineValue["subjects"][number]["chapters"][number];

/** প্রতিটা অধ্যায় বদলে; `subjectId` দিলে সেই বিষয়ের অধ্যায়গুলো `ids`-এর ক্রমে */
function withChapters(value: OutlineValue, change: (chapter: Chapter) => Chapter, subjectId?: string, ids: string[] = []): OutlineValue {
  return {
    ...value,
    subjects: value.subjects.map((subject) => {
      const chapters = subject.chapters.map(change);
      return {
        ...subject,
        chapters: subject.id === subjectId ? ids.flatMap((id) => chapters.find((chapter) => chapter.id === id) ?? []) : chapters,
      };
    }),
  };
}
