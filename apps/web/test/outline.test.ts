import { describe, expect, it } from "vitest";
import type { OutlineValue, StaffOutline } from "@/lib/api/staff-types";
import {
  type LectureForm,
  newChapter,
  newLecture,
  newVideo,
  type OutlineForm,
  outlineFormOf,
  type OutlineLecture,
  readOutline,
  withChapter,
  withNewChapters,
  withLecture,
  withLectureMoved,
  withoutItem,
} from "@/lib/course-editor/outline-form";
import { adoptIds, mergeOutline } from "@/lib/course-editor/outline-merge";
import { nextOutlineStep } from "@/lib/course-editor/outline-steps";

const lecture = (id: string, change: Partial<OutlineLecture> = {}): OutlineLecture => ({
  id,
  title: { bn: `lecture ${id}` },
  isFree: false,
  opensAt: null,
  parts: [],
  topics: [],
  ...change,
});
type Shape = Record<string, Record<string, string[]>>;
/** { subject: { chapter: [lectures] } } */
const outline = (shape: Shape): OutlineValue => ({
  layout: 1,
  schedule: null,
  subjects: Object.entries(shape).map(([id, chapters]) => ({
    id,
    subjectId: `qb-${id}`,
    chapters: Object.entries(chapters).map(([id, lectures]) => ({
      id,
      title: { bn: `chapter ${id}` },
      lectures: lectures.map((one) => lecture(one)),
    })),
  })),
});
const shapeOf = ({ subjects }: { subjects: { id: string; chapters: { id: string; lectures: { id: string }[] }[] }[] }): Shape =>
  Object.fromEntries(
    subjects.map(({ id, chapters }) => [
      id,
      Object.fromEntries(chapters.map(({ id, lectures }) => [id, lectures.map((one) => one.id)])),
    ]),
  );
const base = outline({ s: { a: ["1", "2", "3"], b: ["4"] }, t: { c: [] } });
const read = (form: OutlineForm, saved: OutlineValue) => readOutline(form, saved, { unfinished: false });
function merge(form: OutlineForm, fresh: OutlineValue, take: "mine" | "theirs" = "mine") {
  const adopted = adoptIds(form, read(form, base).value, base, fresh);
  return mergeOutline(base, adopted, read(adopted, base).value, fresh, take);
}
const write = (value: OutlineValue, key: string, change: Partial<LectureForm>) =>
  withLecture(outlineFormOf(value), key, (one) => ({ ...one, ...change }));
const rename = (value: OutlineValue, key: string, bn: string) => read(write(value, key, { title: { bn, en: "" } }), value).value;
const titleOf = (form: OutlineForm, key: string) =>
  form.subjects.flatMap(({ chapters }) => chapters.flatMap(({ lectures }) => lectures)).find((one) => one.key === key)?.title.bn;

describe("two people in one syllabus", () => {
  it("keeps what both wrote in two lectures", () => {
    const { form, conflict } = merge(write(base, "1", { title: { bn: "mine", en: "" } }), rename(base, "2", "theirs"));
    expect(conflict).toBe(false);
    expect([titleOf(form, "1"), titleOf(form, "2")]).toEqual(["mine", "theirs"]);
  });

  it("asks when both changed the same title, and then takes the chosen one", () => {
    const mine = write(base, "1", { title: { bn: "mine", en: "" } });
    const fresh = rename(base, "1", "theirs");
    expect(merge(mine, fresh).conflict).toBe(true);
    expect(titleOf(merge(mine, fresh, "theirs").form, "1")).toBe("theirs");
  });

  it("asks before losing text that cannot be saved yet", () => {
    const mine = write(base, "1", { videos: [newVideo("not a link")] });
    const parts = [{ video: "dQw4w9WgXcQ", durationSeconds: 10 }];
    const fresh = read(withLecture(outlineFormOf(base), "1", (one) => ({ ...one, videos: [newVideo("dQw4w9WgXcQ", 10)] })), base).value;
    expect(fresh.subjects[0].chapters[0].lectures[0].parts).toEqual(parts);
    expect(merge(mine, fresh).conflict).toBe(true);
    expect(merge(mine, rename(base, "2", "theirs"))).toMatchObject({ conflict: false });
  });

  it("puts my new order and their new lecture together", () => {
    const mine = withLectureMoved(outlineFormOf(base), "3", "b", 0);
    const { form, conflict } = merge(mine, outline({ s: { a: ["1", "9", "2", "3"], b: ["4"] }, t: { c: [] } }));
    expect(conflict).toBe(false);
    expect(shapeOf(form)).toEqual({ s: { a: ["1", "9", "2"], b: ["3", "4"] }, t: { c: [] } });
  });

  it("takes their order when I only wrote", () => {
    const fresh = outline({ t: { c: [] }, s: { b: ["4"], a: ["3", "2", "1"] } });
    const { form, conflict } = merge(write(base, "1", { isFree: true }), fresh);
    expect(conflict).toBe(false);
    expect(Object.keys(shapeOf(form))).toEqual(["t", "s"]);
    expect(shapeOf(form)).toEqual(shapeOf(fresh));
  });

  it("asks when both changed the order", () => {
    const mine = withLectureMoved(outlineFormOf(base), "3", "a", 0);
    const fresh = outline({ s: { a: ["2", "1", "3"], b: ["4"] }, t: { c: [] } });
    expect(merge(mine, fresh).conflict).toBe(true);
    expect(shapeOf(merge(mine, fresh, "theirs").form)).toEqual(shapeOf(fresh));
  });

  it("drops what they removed, but asks when I was writing in it or put something new there", () => {
    const fresh = outline({ s: { b: ["4"] }, t: { c: [] } });
    expect(merge(outlineFormOf(base), fresh)).toMatchObject({ conflict: false });
    expect(shapeOf(merge(outlineFormOf(base), fresh).form)).toEqual(shapeOf(fresh));
    expect(merge(write(base, "2", { isFree: true }), fresh).conflict).toBe(true);
    const added = withChapter(outlineFormOf(base), "a", (one) => ({ ...one, lectures: [...one.lectures, newLecture("new")] }));
    expect(merge(added, fresh).conflict).toBe(true);
  });
});

describe("new chapters and lectures", () => {
  it("are recognised by their name when the answer got lost", () => {
    const chapter = newChapter("new");
    const mine = withNewChapters(outlineFormOf(base), "t", [chapter]);
    const fresh = outline({ s: { a: ["1", "2", "3"], b: ["4"] }, t: { c: [], d: [] } });
    fresh.subjects[1].chapters[1].title = { bn: "new" };
    const { form, conflict } = merge(mine, fresh);
    expect(conflict).toBe(false);
    expect(shapeOf(form)).toEqual(shapeOf(fresh));
    expect(form.subjects[1].chapters[1].key).toBe(chapter.key);
  });

  it("are recognised by their place while someone is still typing the name", () => {
    const one = newLecture("now longer");
    const mine = withChapter(outlineFormOf(base), "b", (chapter) => ({ ...chapter, lectures: [one, ...chapter.lectures] }));
    const fresh = outline({ s: { a: ["1", "2", "3"], b: ["4", "9"] }, t: { c: [] } });
    const adopted = adoptIds(mine, read(mine, base).value, base, fresh, { parent: "b", ids: [one.id] });
    const { form, conflict } = mergeOutline(base, adopted, read(adopted, base).value, fresh, "mine");
    expect(conflict).toBe(false);
    expect(shapeOf(form).s.b).toEqual(["9", "4"]);
    expect(titleOf(form, one.key)).toBe("now longer");
  });

  it("wait for a name, and an untouched one is never sent", () => {
    const withNew = (one: LectureForm) => withChapter(outlineFormOf(base), "b", (chapter) => ({ ...chapter, lectures: [...chapter.lectures, one] }));
    const empty = read(withNew(newLecture()), base);
    expect([empty.held, empty.value]).toEqual([false, base]);
    const nameless = read(withNew(newLecture("", [newVideo("dQw4w9WgXcQ", 5)])), base);
    expect([nameless.held, nameless.value]).toEqual([true, base]);
  });
});

describe("saving a draft course", () => {
  /** Follows the steps the way the API would, with ids of its own. */
  function save(from: OutlineValue, start: OutlineForm) {
    let [saved, form, made] = [from, start, 0];
    for (let count = 0; count < 200; count += 1) {
      const { value } = read(form, saved);
      const step = nextOutlineStep({ id: "x", status: "draft" }, { version: 1, draftVersion: 0, subjects: [] } as unknown as StaffOutline, saved, value);
      if (!step) return { saved, form, steps: count };
      let fresh = step.after;
      if (step.added) {
        const { parent, ids } = step.added;
        const all = value.subjects.flatMap((subject) => [subject, ...subject.chapters, ...subject.chapters.flatMap(({ lectures }) => lectures)]);
        const items = ids.map((id) => ({ ...all.find((one) => one.id === id)!, id: `made-${++made}` }));
        const add = <T extends { id: string }>(list: T[], isParent: boolean, clean: (one: T) => T) =>
          isParent ? [...list, ...(items as unknown as T[]).map(clean)] : list;
        fresh = {
          ...fresh,
          subjects: add(fresh.subjects, parent === null, (one) => ({ ...one, chapters: [] })).map((subject) => ({
            ...subject,
            chapters: add(subject.chapters, subject.id === parent, (one) => ({ ...one, lectures: [] })).map((chapter) => ({
              ...chapter,
              lectures: add(chapter.lectures, chapter.id === parent, (one) => ({ ...one, isFree: false, topics: [], opensAt: null })),
            })),
          })),
        };
      }
      const adopted = adoptIds(form, value, step.after, fresh, step.added);
      const merged = mergeOutline(step.after, adopted, read(adopted, step.after).value, fresh, "mine");
      expect(merged.conflict).toBe(false);
      [saved, form] = [fresh, merged.form];
    }
    throw new Error("It never ends");
  }
  const titles = ({ subjects }: OutlineValue) => subjects.map(({ subjectId, chapters }) => [subjectId, chapters.map(({ title, lectures }) => [title, lectures.map((one) => ({ ...one, id: "" }))])]);

  it("reaches exactly what is on the page, with new things in the middle", () => {
    let form = outlineFormOf(base);
    const [chapter, first, second] = [newChapter("new chapter"), newLecture("first"), newLecture("second")];
    form = withNewChapters(form, "t", [{ ...chapter, lectures: [{ ...first, isFree: true, topics: { bn: "x", en: "" } }, second] }]);
    form = withLectureMoved(form, "1", chapter.key, 1);
    form = withLectureMoved(form, "4", "a", 0);
    form = withLectureMoved(form, "2", "b", 0);
    form = { ...form, subjects: form.subjects.toReversed(), layout: 3 };
    const wanted = read(form, base).value;
    expect(titles(save(base, form).saved)).toEqual(titles(wanted));
  });

  it("ends for any mix of moves", () => {
    // A fixed row of numbers, so a failure comes back the same way.
    let seed = 7;
    const random = (max: number) => (seed = (seed * 1103515245 + 12345) % 2147483648) % max;
    for (let round = 0; round < 60; round += 1) {
      let form = outlineFormOf(base);
      for (let move = 0; move < 8; move += 1) {
        const target = ["a", "b", "c"][random(3)];
        if (random(3) === 0) {
          const one = newLecture(`n${round}-${move}`);
          form = withChapter(form, target, (chapter) => ({ ...chapter, lectures: chapter.lectures.toSpliced(random(3), 0, one) }));
        } else form = withLectureMoved(form, String(1 + random(4)), target, random(3));
      }
      expect(titles(save(base, form).saved)).toEqual(titles(read(form, base).value));
    }
  });

  it("does nothing when nothing changed", () => {
    expect(save(base, outlineFormOf(base)).steps).toBe(0);
    expect(shapeOf(withoutItem(outlineFormOf(base), "2")).s.a).toEqual(["1", "3"]);
  });
});
