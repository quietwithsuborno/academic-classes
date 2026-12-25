import type { OutlineValue } from "@/lib/api/staff-types";
import {
  type ChapterForm,
  chapterFormOf,
  type LectureForm,
  lectureFormOf,
  lectureProblems,
  type OutlineChapter,
  type OutlineForm,
  type OutlineLecture,
  outlineLimits,
  type OutlineSubject,
  scheduleProblem,
  type SubjectForm,
} from "./outline-form";
import { readLines, same, textOf } from "./text";

// API থেকে আসা নতুন সিলেবাস page-এর লেখার সাথে মেলানো।
//
// তিনটা জিনিস মেলানো হয়: `base` (শেষ যা জমা ছিল), `form` (এখন ঘরে যা আছে) আর `fresh` (API-তে এখন যা আছে)। দুজন দুটো
// আলাদা লেকচারে লিখলে দুজনেরটাই থাকে। একই লেখা দুজন বদলালে, দুজনেই ক্রম বদলালে, বা আমার বদলানো জিনিস অন্যজন সরালে
// তবেই `conflict`।

type Take = "mine" | "theirs";
type Item = { id: string };
type Tree = { subjects: (Item & { chapters: (Item & { lectures: Item[] })[] })[] };

/** কোন জিনিস কোন তালিকায়, আর সেই তালিকাগুলোর ক্রম */
type Lists = Map<string, string[]>;
const top = "subjects";
function listsOf({ subjects }: Tree): Lists {
  const lists: Lists = new Map([[top, subjects.map(({ id }) => id)]]);
  for (const { id, chapters } of subjects) {
    lists.set(id, chapters.map((chapter) => chapter.id));
    for (const chapter of chapters) lists.set(chapter.id, chapter.lectures.map((lecture) => lecture.id));
  }
  return lists;
}
const idsIn = (lists: Lists) => new Set([...lists.values()].flat());

/** দুই জায়গাতেই আছে এমন জিনিসগুলোর জায়গা বা ক্রম আলাদা কি না */
function isMoved(a: Lists, b: Lists): boolean {
  const [inA, inB] = [idsIn(a), idsIn(b)];
  const common = (lists: Lists) =>
    [...lists].flatMap(([parent, ids]) => {
      const left = ids.filter((id) => inA.has(id) && inB.has(id));
      return left.length > 0 ? [`${parent}:${left.join()}`] : [];
    });
  return common(a).sort().join("|") !== common(b).sort().join("|");
}

/** `extra`-র নতুন জিনিসগুলো `lists`-এ: আগেরটার ঠিক পরে, না পেলে শেষে */
function withNew(lists: Lists, extra: Lists, isNew: (id: string) => boolean): Lists {
  const next: Lists = new Map([...lists].map(([parent, ids]) => [parent, [...ids]]));
  for (const [parent, ids] of extra) {
    ids.forEach((id, index) => {
      if (!isNew(id)) return;
      const list = next.get(parent) ?? [];
      const before = list.indexOf(ids[index - 1] ?? "");
      list.splice(index === 0 ? 0 : before < 0 ? list.length : before + 1, 0, id);
      next.set(parent, list);
    });
  }
  return next;
}

// ---------- নতুন জিনিসের id ----------

/** এইমাত্র যোগ হওয়া জিনিস: `parent` null হলে বিষয় */
export type AddedItems = { parent: string | null; ids: string[] };

/**
 * Page-এর বানানো id-র জায়গায় database-এর id। নতুন জিনিস চেনা হয় একই তালিকায় একই নাম দেখে, তাই জমার উত্তর মাঝপথে
 * হারালেও একই অধ্যায় দুবার তৈরি হয় না। `value`: form থেকে যা পাঠানো হতো।
 * `added` জানা থাকলে নাম লাগে না, ক্রম ধরেই মেলে: উত্তর আসার মাঝে নামটা আরও লেখা হয়ে থাকতে পারে।
 */
export function adoptIds(
  form: OutlineForm,
  value: OutlineValue,
  base: OutlineValue,
  fresh: OutlineValue,
  added?: AddedItems,
): OutlineForm {
  const known = idsIn(listsOf(base));
  const atServer = idsIn(listsOf(fresh));
  const ids = new Map<string, string>();
  if (added) {
    const arrived = (listsOf(fresh).get(added.parent ?? top) ?? []).filter((id) => !known.has(id));
    added.ids.forEach((id, index) => arrived[index] && ids.set(id, arrived[index]));
  }
  const taken = new Set(ids.values());
  const pair = <T extends Item>(mine: T[], theirs: T[], key: (item: T) => string) => {
    const unknown = theirs.filter(({ id }) => !known.has(id) && !taken.has(id));
    for (const item of mine) {
      if (known.has(item.id) || atServer.has(item.id) || ids.has(item.id)) continue;
      const index = unknown.findIndex((one) => key(one) === key(item));
      if (index < 0) continue;
      const [found] = unknown.splice(index, 1);
      ids.set(item.id, found.id);
    }
  };
  const real = (id: string) => ids.get(id) ?? id;

  pair(value.subjects, fresh.subjects, ({ subjectId }) => subjectId);
  const subjects = new Map(fresh.subjects.map((subject) => [subject.id, subject]));
  for (const { id, chapters } of value.subjects) {
    pair(chapters, subjects.get(real(id))?.chapters ?? [], ({ title }) => title.bn);
  }
  const chapters = new Map(fresh.subjects.flatMap((subject) => subject.chapters).map((chapter) => [chapter.id, chapter]));
  for (const chapter of value.subjects.flatMap((subject) => subject.chapters)) {
    pair(chapter.lectures, chapters.get(real(chapter.id))?.lectures ?? [], ({ title }) => title.bn);
  }
  if (ids.size === 0) return form;
  return {
    ...form,
    subjects: form.subjects.map((subject) => ({
      ...subject,
      id: real(subject.id),
      chapters: subject.chapters.map((chapter) => ({
        ...chapter,
        id: real(chapter.id),
        lectures: chapter.lectures.map((lecture) => ({ ...lecture, id: real(lecture.id) })),
      })),
    })),
  };
}

// ---------- মেলানো ----------

/**
 * `mine`: `form` থেকে পড়া মান (`readOutline`), একই id-তে।
 */
export function mergeOutline(
  base: OutlineValue,
  form: OutlineForm,
  mine: OutlineValue,
  fresh: OutlineValue,
  take: Take,
): { form: OutlineForm; conflict: boolean } {
  let conflict = false;
  /** কার মানটা থাকবে */
  const pick = (before: unknown, own: unknown, theirs: unknown, isHeld = false): Take => {
    if (same(theirs, before) || same(theirs, own)) return "mine";
    if (same(own, before) && !isHeld) return "theirs";
    conflict = true;
    return take;
  };

  const [was, now] = [itemsOf(base), itemsOf(fresh)];
  const [ours, read] = [formItems(form), itemsOf(mine)];
  const [baseLists, myLists, freshLists] = [listsOf(base), listsOf(form), listsOf(fresh)];

  // আমি যেটায় লিখেছি সেটা অন্যজন সরিয়েছেন
  const removed = [...idsIn(baseLists)].filter((id) => !now.has(id));
  const isNewHere = (id: string) => !was.has(id) && !now.has(id);
  const isEdited = (id: string) => {
    const own = ours.get(id);
    if (!own) return false;
    // নিজে কিছু না বদলালেও ভেতরে নতুন কিছু থাকতে পারে
    return heldIn(own, read.get(id)).any || !same(ownText(was.get(id)), ownText(read.get(id))) || (myLists.get(id) ?? []).some(isNewHere);
  };
  if (removed.some(isEdited)) conflict = true;

  const isNewThere = (id: string) => !was.has(id) && !ours.has(id);
  const inMyOrder = () => {
    const gone = new Set(removed);
    const left: Lists = new Map(
      [...myLists].filter(([id]) => !gone.has(id)).map(([id, ids]) => [id, ids.filter((one) => !gone.has(one))]),
    );
    return withNew(left, freshLists, isNewThere);
  };
  const inTheirOrder = () => withNew(freshLists, myLists, isNewHere);
  let lists: Lists;
  if (!isMoved(baseLists, freshLists) || !isMoved(myLists, freshLists)) lists = inMyOrder();
  else if (!isMoved(baseLists, myLists)) lists = inTheirOrder();
  else {
    conflict = true;
    lists = take === "theirs" ? inTheirOrder() : inMyOrder();
  }

  const lectureOf = (id: string) => {
    const [own, theirs, before, value] = [ours.lectures.get(id), now.lectures.get(id), was.lectures.get(id), read.lectures.get(id)];
    if (!own) return theirs ? [lectureFormOf(theirs)] : [];
    if (!theirs || !before || !value) return [own];
    const fromApi = lectureFormOf(theirs);
    const held = heldIn(own, value);
    const next = { ...own };
    if (pick(before.title, value.title, theirs.title, held.title) === "theirs") next.title = fromApi.title;
    if (pick(before.isFree, value.isFree, theirs.isFree) === "theirs") next.isFree = fromApi.isFree;
    if (pick(before.opensAt, value.opensAt, theirs.opensAt) === "theirs") next.opensAt = fromApi.opensAt;
    if (pick(before.parts, value.parts, theirs.parts, held.parts) === "theirs") next.videos = fromApi.videos;
    if (pick(before.topics, value.topics, theirs.topics, held.topics) === "theirs") next.topics = fromApi.topics;
    return [next];
  };
  const chapterOf = (id: string) => {
    const [own, theirs, before, value] = [ours.chapters.get(id), now.chapters.get(id), was.chapters.get(id), read.chapters.get(id)];
    const lectures = (lists.get(id) ?? []).flatMap(lectureOf);
    if (!own) return theirs ? [{ ...chapterFormOf(theirs), lectures }] : [];
    const useTheirs = theirs && before && value && pick(before.title, value.title, theirs.title, heldIn(own, value).title) === "theirs";
    return [{ ...own, title: useTheirs ? chapterFormOf(theirs).title : own.title, lectures }];
  };
  const subjects = (lists.get(top) ?? []).flatMap((id): SubjectForm[] => {
    const own = ours.subjects.get(id);
    const subject = now.subjects.get(id) ?? own;
    return subject ? [{ key: own?.key ?? id, id, subjectId: subject.subjectId, chapters: (lists.get(id) ?? []).flatMap(chapterOf) }] : [];
  });

  return {
    form: {
      layout: pick(base.layout, mine.layout, fresh.layout) === "theirs" ? fresh.layout : form.layout,
      schedule:
        pick(base.schedule, mine.schedule, fresh.schedule, scheduleProblem(form.schedule) !== undefined) === "theirs"
          ? (fresh.schedule ?? { startsOn: "", time: "", days: [] })
          : form.schedule,
      subjects,
    },
    conflict,
  };
}

function itemsOf({ subjects }: OutlineValue) {
  const chapters = subjects.flatMap((subject) => subject.chapters);
  const lectures = chapters.flatMap((chapter) => chapter.lectures);
  return byId<OutlineSubject, OutlineChapter, OutlineLecture>(subjects, chapters, lectures);
}
function formItems({ subjects }: OutlineForm) {
  const chapters = subjects.flatMap((subject) => subject.chapters);
  return byId(subjects, chapters, chapters.flatMap((chapter) => chapter.lectures));
}
function byId<S extends Item, C extends Item, L extends Item>(subjects: S[], chapters: C[], lectures: L[]) {
  const maps = {
    subjects: new Map(subjects.map((item) => [item.id, item])),
    chapters: new Map(chapters.map((item) => [item.id, item])),
    lectures: new Map(lectures.map((item) => [item.id, item])),
  };
  const get = (id: string): S | C | L | undefined => maps.subjects.get(id) ?? maps.chapters.get(id) ?? maps.lectures.get(id);
  return { ...maps, get, has: (id: string) => get(id) !== undefined };
}

/** কোন ঘরের লেখা এখনো পাঠানো যায় না, তাই `read`-এ আগের মান */
function heldIn(own: SubjectForm | ChapterForm | LectureForm, read: OutlineSubject | OutlineChapter | OutlineLecture | undefined) {
  const held = { title: false, parts: false, topics: false };
  if (read && "title" in own && "title" in read) held.title = !same(textOf(own.title), read.title);
  if (read && "topics" in own && "topics" in read) {
    held.parts = lectureProblems(own).videos !== undefined;
    held.topics = !same(readLines(own.topics, outlineLimits.topic, outlineLimits.topics).value, read.topics);
  }
  return { ...held, any: held.title || held.parts || held.topics };
}

/** ভেতরের জিনিস বাদে নিজের লেখাটুকু */
function ownText(item: OutlineSubject | OutlineChapter | OutlineLecture | undefined) {
  if (!item || "subjectId" in item) return null;
  return "lectures" in item ? item.title : item;
}
