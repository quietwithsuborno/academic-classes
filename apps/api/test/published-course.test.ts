import { randomUUID } from "node:crypto";
import type { CourseDetails } from "@academic-classes/contracts/catalog";
import type { Outline, OutlineDraft } from "@academic-classes/contracts/learning";
import { eq, sql } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { courseDrafts, courseSlugs, courseTeachers } from "../src/modules/catalog/schema.js";
import {
  assign,
  audit,
  boss,
  change,
  chaptersOf,
  complete,
  dates,
  details,
  fullCourse,
  lecturesOf,
  manager,
  move,
  names,
  newCourse,
  ok,
  otherVideo,
  outline,
  staff,
  startCourses,
  subject,
  teacher,
  text,
  weekly,
} from "./course-app.js";

beforeAll(() => startCourses());

/** On the site, with a Teacher. The lectures are 1, 2, 3 and 4. */
async function published({ dated = false } = {}) {
  const id = await fullCourse();
  if (dated) await ok(change("PUT", id, "outline/schedule", { schedule: weekly }));
  await complete(id);
  await move(id, "publish");
  await assign(id);
  return id;
}

const contentOf = ({ description, overviewVideoId, features, faqs }: CourseDetails) => ({
  description,
  overviewVideo: overviewVideoId,
  features,
  faqs,
});
const listingOf = ({ title, slug, mentorIds, priceTaka, display, image }: CourseDetails) => ({
  title,
  slug,
  mentorIds,
  priceTaka,
  display,
  imageFileId: image?.id ?? null,
});
/** Reads the versions now and saves when it is called, so two people can start from the same ones. */
async function contentSave(id: string, fields: object, by = manager) {
  const course = await details(id);
  const { content, contentVersion: draftVersion } = course.drafts;
  const body = { ...(content ?? contentOf(course)), ...fields };
  const request = { version: course.version, draftVersion, ...body };
  return () => by.call("PUT", `/staff/courses/${id}/content`, request);
}
const saveContent = async (id: string, fields: object, by = manager) =>
  (await contentSave(id, fields, by))();
async function saveListing(id: string, fields: object, by = manager) {
  const course = await details(id);
  const { listing, listingVersion: draftVersion } = course.drafts;
  const body = { ...(listing ?? listingOf(course)), ...fields };
  return by.call("PUT", `/staff/courses/${id}/listing`, {
    version: course.version,
    draftVersion,
    ...body,
  });
}
/** The syllabus as the page sends it back. */
const valueOf = ({ layout, schedule, subjects }: Outline): OutlineDraft => ({
  layout,
  schedule,
  subjects: subjects.map(({ id, subjectId, chapters }) => ({
    id,
    subjectId,
    chapters: chapters.map(({ id, title, lectures }) => ({
      id,
      title,
      lectures: lectures.map((lecture) => ({
        id: lecture.id,
        title: lecture.title,
        isFree: lecture.isFree,
        opensAt: lecture.opensAtByHand ? lecture.opensAt : null,
        parts: lecture.parts.map(({ videoId, durationSeconds }) => ({
          video: videoId,
          durationSeconds,
        })),
        topics: lecture.topics,
      })),
    })),
  })),
});
async function outlineSave(id: string, edit: (value: OutlineDraft) => void, by = manager) {
  const current = await outline(id);
  const value = valueOf(current);
  edit(value);
  const { version, draftVersion } = current;
  return () =>
    by.call("PUT", `/staff/courses/${id}/outline`, { version, draftVersion, value });
}
const saveOutline = async (id: string, edit: (value: OutlineDraft) => void, by = manager) =>
  (await outlineSave(id, edit, by))();
async function shown(id: string) {
  const { version, drafts } = await details(id);
  const syllabus = await outline(id);
  return {
    version,
    contentVersion: drafts.contentVersion,
    listingVersion: drafts.listingVersion,
    outlineVersion: syllabus.version,
    outlineDraftVersion: syllabus.draftVersion,
  };
}
const press = async (id: string, button: "apply" | "reset", by = manager, versions?: object) =>
  by.call("POST", `/staff/courses/${id}/${button}`, versions ?? (await shown(id)));

const chapter = (value: OutlineDraft, index: number) => {
  const found = value.subjects.flatMap(({ chapters }) => chapters)[index];
  if (!found) throw new Error("No such chapter");
  return found;
};
const lecture = (value: OutlineDraft, index: number) => {
  const found = value.subjects.flatMap((s) => s.chapters.flatMap((c) => c.lectures))[index];
  if (!found) throw new Error("No such lecture");
  return found;
};
const newLecture = (bn: string) => ({
  id: randomUUID(),
  title: text(bn),
  isFree: false,
  opensAt: null,
  parts: [{ video: otherVideo, durationSeconds: 90 }],
  topics: [text("বিষয়")],
});
/** What the site would read: only the real tables. */
const onSite = async (id: string) => {
  const { rows } = await staff.db.execute<{ all: unknown }>(sql`
    select jsonb_build_object(
      'course', (select to_jsonb(c) - 'updated_at' from catalog.courses c where id = ${id}),
      'features', (select jsonb_agg(f order by position) from catalog.course_features f where course_id = ${id}),
      'faqs', (select jsonb_agg(f order by position) from catalog.course_faqs f where course_id = ${id}),
      'outline', (select to_jsonb(o) from learning.course_outlines o where course_id = ${id}),
      'subjects', (select jsonb_agg(s order by position) from learning.course_subjects s where course_id = ${id}),
      'chapters', (select jsonb_agg(ch order by ch.id) from learning.chapters ch
        join learning.course_subjects s on s.id = ch.course_subject_id where s.course_id = ${id}),
      'lectures', (select jsonb_agg(l order by l.id) from learning.lectures l
        join learning.chapters ch on ch.id = l.chapter_id
        join learning.course_subjects s on s.id = ch.course_subject_id where s.course_id = ${id})) as all`);
  return rows[0]?.all;
};

describe("changes to a course on the site", () => {
  it("wait, all of them, until someone puts them there together", async () => {
    const id = await published();
    const before = await onSite(id);
    await ok(saveContent(id, { description: text("নতুন বর্ণনা"), features: [text("সুবিধা")] }));
    await ok(saveListing(id, { title: text("নতুন নাম"), priceTaka: 2200 }));
    await ok(
      saveOutline(id, (value) => {
        lecture(value, 0).title = text("এক");
        chapter(value, 0).lectures.push(newLecture("5"));
      }),
    );
    expect(await onSite(id)).toEqual(before);
    expect(await details(id)).toMatchObject({
      priceTaka: 0,
      drafts: { listing: { priceTaka: 2200 }, content: { description: text("নতুন বর্ণনা") } },
    });
    expect(await outline(id)).toMatchObject({ hasDraft: true, draftVersion: 1 });

    expect((await press(id, "apply")).status).toBe(204);
    expect(await details(id)).toMatchObject({
      title: text("নতুন নাম"),
      priceTaka: 2200,
      description: text("নতুন বর্ণনা"),
      features: [text("সুবিধা")],
      drafts: { content: null, listing: null },
    });
    const after = await outline(id);
    expect(after.hasDraft).toBe(false);
    expect(names(after)).toEqual(["ক:এক235", "খ:4"]);
    expect(lecturesOf(after)[3]).toMatchObject({
      parts: [{ videoId: otherVideo, durationSeconds: 90 }],
      topics: [text("বিষয়")],
      version: 1,
    });
    expect(await audit(id, "course.priceChanged")).toEqual([
      { actorId: manager.id, details: { from: 0, to: 2200 } },
    ]);
    expect(await audit(id, "course.applied")).toEqual([
      {
        actorId: manager.id,
        details: { fields: ["description", "features", "title", "priceTaka", "syllabus"] },
      },
    ]);
  });

  it("may be unfinished while they wait, but not on the site", async () => {
    const id = await published();
    const before = await onSite(id);
    await ok(saveContent(id, { faqs: [{ question: text("কবে শুরু?"), answer: text("") }] }));
    await ok(saveOutline(id, (value) => void (lecture(value, 1).title = text(""))));
    expect(await press(id, "apply")).toMatchObject({
      code: "VALIDATION",
      fields: ["content.faqs.0.answer.bn"],
    });
    await ok(saveContent(id, { faqs: [] }));
    expect(await press(id, "apply")).toMatchObject({
      code: "VALIDATION",
      fields: ["outline.subjects.0.chapters.0.lectures.1.title.bn"],
    });
    await press(id, "reset");
    await ok(saveContent(id, { description: null }));
    expect((await press(id, "apply")).fields).toEqual(["content.description"]);
    await press(id, "reset");
    await ok(saveListing(id, { priceTaka: null }));
    expect((await press(id, "apply")).fields).toEqual(["listing.priceTaka"]);
    await ok(saveListing(id, { priceTaka: 0, imageFileId: null }));
    expect((await press(id, "apply")).fields).toEqual(["listing.imageFileId"]);
    await press(id, "reset");
    expect(await onSite(id)).toEqual(before);
  });

  it("take a new address only when they go on the site, and the old one keeps working", async () => {
    const [id, other] = [await published(), await published()];
    const { slug } = await details(id);
    const slugs = async () =>
      (await staff.db.select().from(courseSlugs).where(eq(courseSlugs.courseId, id))).map(
        (row) => row.slug,
      );
    await ok(saveListing(id, { slug: "new-address" }));
    expect(await slugs()).toEqual([slug]);
    // Somebody else was faster.
    await ok(saveListing(other, { slug: "new-address" }));
    expect((await press(other, "apply")).status).toBe(204);
    expect((await press(id, "apply")).code).toBe("SLUG_TAKEN");
    await ok(saveListing(id, { slug: "newer-address" }));
    expect((await press(id, "apply")).status).toBe(204);
    expect((await slugs()).sort()).toEqual([slug, "newer-address"].sort());
  });

  it("are gone after a reset, and the site stays", async () => {
    const id = await published();
    const before = await onSite(id);
    await ok(saveContent(id, { description: text("ভুল") }));
    await ok(saveListing(id, { priceTaka: 5 }));
    await ok(saveOutline(id, (value) => void chapter(value, 0).lectures.push(newLecture("5"))));
    const old = await shown(id);
    expect((await press(id, "reset")).status).toBe(204);
    expect((await details(id)).drafts).toMatchObject({ content: null, listing: null });
    expect(names(await outline(id))).toEqual(["ক:123", "খ:4"]);
    expect(await onSite(id)).toEqual(before);
    // A tab that still shows the old changes cannot bring them back.
    expect((await press(id, "apply", manager, old)).code).toBe("VERSION_CONFLICT");
  });

  it("stop waiting when someone writes back what the site shows", async () => {
    const id = await published();
    const { description } = await details(id);
    await ok(saveContent(id, { description: text("অন্য") }));
    await ok(saveContent(id, { description }));
    await ok(saveOutline(id, (value) => void (lecture(value, 0).title = text("অন্য"))));
    await ok(saveOutline(id, (value) => void (lecture(value, 0).title = text("1"))));
    expect((await details(id)).drafts).toMatchObject({ content: null, contentVersion: 2 });
    expect(await outline(id)).toMatchObject({ hasDraft: false, draftVersion: 2 });
  });

  it("wait for an archived course too, but a Teacher only looks at that one", async () => {
    const id = await published();
    await move(id, "archive");
    await ok(saveContent(id, { description: text("আর্কাইভে") }));
    for (const answer of [
      await saveContent(id, { description: text("শিক্ষক") }, teacher),
      await saveOutline(id, (value) => void (lecture(value, 0).title = text("ক")), teacher),
      await press(id, "apply", teacher),
      await press(id, "reset", teacher),
    ])
      expect(answer.code).toBe("COURSE_STATE");
    expect((await press(id, "apply")).status).toBe(204);
    expect((await details(id)).description).toEqual(text("আর্কাইভে"));
  });

  it("are only for a course that was on the site", async () => {
    const id = await fullCourse();
    expect((await saveOutline(id, () => {})).code).toBe("COURSE_STATE");
    expect((await press(id, "apply")).code).toBe("COURSE_STATE");
    expect((await press(id, "reset")).code).toBe("COURSE_STATE");
  });
});

describe("two people at once", () => {
  it.each(["version", "contentVersion", "listingVersion", "outlineVersion", "outlineDraftVersion"])(
    "nothing goes on the site when %s is old",
    async (name) => {
      const id = await published();
      await ok(saveContent(id, { description: text("নতুন") }));
      await ok(saveListing(id, { priceTaka: 9 }));
      await ok(saveOutline(id, (value) => void (lecture(value, 0).title = text("ক"))));
      const before = await onSite(id);
      const versions = await shown(id);
      const old = { ...versions, [name]: versions[name as keyof typeof versions] - 1 };
      expect((await press(id, "apply", manager, old)).code).toBe("VERSION_CONFLICT");
      expect((await press(id, "reset", manager, old)).code).toBe("VERSION_CONFLICT");
      expect(await onSite(id)).toEqual(before);
    },
  );

  it("one of two saves of the same part wins", async () => {
    const id = await published();
    for (const saves of [
      [
        await contentSave(id, { description: text("প্রথম") }),
        await contentSave(id, { description: text("দ্বিতীয়") }, teacher),
      ],
      [
        await outlineSave(id, (value) => void (lecture(value, 0).title = text("প্রথম"))),
        await outlineSave(id, (value) => void (lecture(value, 1).title = text("দ্বিতীয়")), teacher),
      ],
    ]) {
      const answers = await Promise.all(saves.map((save) => save()));
      expect(answers.map(({ status }) => status).sort()).toEqual([200, 409]);
    }
  });

  it("a save during the button press is either in it or still waiting, never lost", async () => {
    const id = await published();
    await ok(saveContent(id, { description: text("প্রথম") }));
    const versions = await shown(id);
    const save = await contentSave(id, { description: text("দ্বিতীয়") }, teacher);
    const [applied, saved] = await Promise.all([press(id, "apply", manager, versions), save()]);
    expect([applied.status, saved.status].filter((status) => status < 300)).toHaveLength(1);
    const { description, drafts } = await details(id);
    if (applied.status === 204) expect([description, drafts.content]).toEqual([text("প্রথম"), null]);
    else expect(drafts.content?.description).toEqual(text("দ্বিতীয়"));
  });

  it("two presses put it there once", async () => {
    const id = await published();
    await ok(saveListing(id, { priceTaka: 300 }));
    const versions = await shown(id);
    const answers = await Promise.all([
      press(id, "apply", manager, versions),
      press(id, "apply", manager, versions),
    ]);
    expect(answers.map(({ status }) => status).sort()).toEqual([204, 409]);
    expect(await audit(id, "course.priceChanged")).toHaveLength(1);
  });

  it("everything stays as it was when the last step fails", async () => {
    const id = await published();
    await ok(saveContent(id, { description: text("নতুন") }));
    await ok(saveListing(id, { priceTaka: 300 }));
    await ok(saveOutline(id, (value) => void chapter(value, 0).lectures.push(newLecture("5"))));
    const [before, versions] = [await onSite(id), await shown(id)];
    await staff.refuseAudit("course.applied", async () => {
      expect((await press(id, "apply")).status).toBe(500);
    });
    expect(await onSite(id)).toEqual(before);
    expect(await shown(id)).toEqual(versions);
    expect((await press(id, "apply")).status).toBe(204);
  });
});

describe("a Teacher", () => {
  it("puts text and syllabus on the site, never the price", async () => {
    const id = await published();
    await ok(saveListing(id, { priceTaka: 1, title: text("গোপন নাম") }));
    await ok(saveContent(id, { description: text("শিক্ষকের লেখা") }, teacher));
    await ok(saveOutline(id, (value) => void chapter(value, 1).lectures.push(newLecture("5")), teacher));

    // The new price is not shown to a Teacher at all.
    const seen = await teacher.call("GET", `/staff/courses/${id}`);
    expect(seen.data).toMatchObject({ priceTaka: 0, drafts: { listing: null, listingVersion: 1 } });
    expect(JSON.stringify(seen.data)).not.toContain("গোপন");

    expect((await press(id, "apply", teacher)).status).toBe(204);
    expect(await details(id)).toMatchObject({
      priceTaka: 0,
      title: text("কোর্স"),
      description: text("শিক্ষকের লেখা"),
      drafts: { content: null, listing: { priceTaka: 1 }, listingVersion: 1 },
    });
    expect(names(await outline(id))).toEqual(["ক:123", "খ:45"]);
    expect(await audit(id, "course.priceChanged")).toEqual([]);
    // Nor does a Teacher throw it away.
    await press(id, "reset", teacher);
    expect((await details(id)).drafts.listing).toMatchObject({ priceTaka: 1 });
  });

  it.each<[string, (value: OutlineDraft) => void]>([
    ["what is free", (value) => (lecture(value, 0).isFree = true)],
    ["a new free lecture", (value) => chapter(value, 0).lectures.push({ ...newLecture("5"), isFree: true })],
    ["the layout", (value) => (value.layout = 2)],
    ["the subjects", (value) => value.subjects.push({ id: randomUUID(), subjectId: subject["রসায়ন"] ?? "", chapters: [] })],
  ])("cannot change %s", async (_, edit) => {
    const id = await published();
    expect((await saveOutline(id, edit, teacher)).code).toBe("NEEDS_ADMIN");
    expect((await outline(id)).hasDraft).toBe(false);
  });

  it("cannot put an Admin's waiting decision on the site, but may write next to it", async () => {
    const id = await published();
    await ok(saveOutline(id, (value) => void (lecture(value, 0).isFree = true)));
    await ok(saveOutline(id, (value) => void (lecture(value, 1).title = text("দুই")), teacher));
    const before = await onSite(id);
    expect((await press(id, "apply", teacher)).code).toBe("NEEDS_ADMIN");
    expect((await press(id, "reset", teacher)).code).toBe("NEEDS_ADMIN");
    expect(await onSite(id)).toEqual(before);
    expect((await press(id, "apply")).status).toBe(204);
    expect(lecturesOf(await outline(id))[0]?.isFree).toBe(true);
    expect(await audit(id, "lecture.freeChanged")).toHaveLength(1);
  });

  it("reaches nothing without being on the course", async () => {
    const id = await published();
    await ok(saveContent(id, { description: text("নতুন") }));
    await staff.db.delete(courseTeachers).where(eq(courseTeachers.courseId, id));
    for (const answer of [
      await saveContent(id, { description: text("খ") }, teacher),
      await saveOutline(id, () => {}, teacher),
      await press(id, "apply", teacher),
      await press(id, "reset", teacher),
    ])
      expect(answer.code).toBe("NOT_FOUND");
  });
});

describe("a waiting syllabus", () => {
  it("gets new subjects, chapters and places, and keeps the ids of the site", async () => {
    const id = await published();
    const before = await outline(id);
    const madeUp = randomUUID();
    await ok(
      saveOutline(id, (value) => {
        const [first, second] = value.subjects;
        if (!first || !second) throw new Error("Two subjects needed");
        // Lecture 4 moves to the front of the first chapter, and a new chapter goes on top.
        const moved = chapter(value, 1).lectures.splice(0, 1);
        chapter(value, 0).lectures.unshift(...moved);
        second.chapters.push({ id: madeUp, title: text("গ"), lectures: [newLecture("5")] });
        value.subjects.reverse();
      }),
    );
    const waiting = await outline(id);
    expect((await press(id, "apply")).status).toBe(204);
    const after = await outline(id);
    expect(names(after)).toEqual(["গ:5", "ক:4123", "খ:"]);
    expect(names(waiting)).toEqual(names(after));
    expect(chaptersOf(after).map((one) => one.id)).not.toContain(madeUp);
    const ids = (value: Outline) => lecturesOf(value).map((one) => one.id);
    expect(ids(after)).toEqual(expect.arrayContaining(ids(before)));
  });

  it.each<[string, (value: OutlineDraft) => void]>([
    ["a lecture", (value) => chapter(value, 0).lectures.pop()],
    ["a chapter", (value) => value.subjects[0]?.chapters.pop()],
    ["a subject", (value) => value.subjects.pop()],
    ["the subject behind an id", (value) => {
      const [first, second] = value.subjects;
      if (first && second) [first.subjectId, second.subjectId] = [second.subjectId, first.subjectId];
    }],
  ])("cannot leave out %s of the site", async (_, edit) => {
    const id = await published();
    expect(await saveOutline(id, edit)).toMatchObject({ code: "VALIDATION" });
    expect((await outline(id)).hasDraft).toBe(false);
  });

  it("takes no parts of another course", async () => {
    const [id, other] = [await published(), await published()];
    const theirs = await outline(other);
    const stranger = lecturesOf(theirs)[0];
    await ok(
      saveOutline(id, (value) => {
        chapter(value, 0).lectures.push({ ...newLecture("5"), id: stranger?.id ?? "" });
      }),
    );
    expect((await press(id, "apply")).status).toBe(204);
    // Its id counted as a made up one: a new lecture here, and the other course is as it was.
    expect(await outline(other)).toEqual(theirs);
    expect(lecturesOf(await outline(id)).map((one) => one.id)).not.toContain(stranger?.id);
  });

  it("refuses a subject of another class or twice", async () => {
    const id = await published();
    const add = (subjectId = "") =>
      saveOutline(id, (value) => {
        value.subjects.push({ id: randomUUID(), subjectId, chapters: [] });
      });
    expect((await add(subject["রসায়ন"])).code).toBe("VALIDATION");
    expect((await add(subject["পদার্থবিজ্ঞান ১ম পত্র"])).code).toBe("VALIDATION");
  });

  it("starts from nothing for a course that had no syllabus", async () => {
    const id = await newCourse();
    await complete(id);
    await move(id, "publish");
    await ok(
      saveOutline(id, (value) => {
        value.subjects.push({
          id: randomUUID(),
          subjectId: subject["পদার্থবিজ্ঞান ১ম পত্র"] ?? "",
          chapters: [{ id: randomUUID(), title: text("ক"), lectures: [newLecture("1")] }],
        });
      }),
    );
    expect((await press(id, "apply")).status).toBe(204);
    expect(names(await outline(id))).toEqual(["ক:1"]);
  });

  it("holds a whole syllabus of 1000 lectures", async () => {
    const id = await published();
    const many = Array.from({ length: 996 }, (_, index) => newLecture(`লেকচার ${index}`));
    await ok(saveOutline(id, (value) => void chapter(value, 1).lectures.push(...many)));
    expect((await press(id, "apply")).status).toBe(204);
    expect(lecturesOf(await outline(id))).toHaveLength(1000);
  });

  it("loses what is removed from the site, at once and without waiting", async () => {
    const id = await published();
    await ok(
      saveOutline(id, (value) => {
        lecture(value, 1).title = text("দুই");
        // Waiting to move into the chapter that goes away.
        chapter(value, 1).lectures.push(...chapter(value, 0).lectures.splice(0, 1));
      }),
    );
    const deleter = await staff.person("subAdmin", "catalog.deleteCourses");
    const current = await outline(id);
    const gone = chaptersOf(current)[1]?.id;
    await ok(
      deleter.call("POST", `/staff/courses/${id}/chapters/${gone}/remove`, {
        version: current.version,
      }),
    );
    const waiting = await outline(id);
    expect(waiting.hasDraft).toBe(true);
    expect(names(waiting)).toEqual(["ক:দুই31"]);
    expect((await press(id, "apply")).status).toBe(204);
    expect(names(await outline(id))).toEqual(["ক:দুই31"]);
  });
});

it("waits for nothing when the only change was in what is removed", async () => {
  const id = await published();
  await ok(saveOutline(id, (value) => void chapter(value, 1).lectures.push(newLecture("5"))));
  const current = await outline(id);
  await ok(
    boss.call("POST", `/staff/courses/${id}/chapters/${chaptersOf(current)[1]?.id}/remove`, {
      version: current.version,
    }),
  );
  expect(await outline(id)).toMatchObject({ hasDraft: false, draftVersion: 2 });
});

describe("the dates on the site", () => {
  /** As if the first two classes were already given. */
  async function started(id: string) {
    const [first, second] = lecturesOf(await outline(id));
    await staff.db.execute(sql`
      update learning.lectures set opens_at = now() - interval '9 days' where id = ${first?.id}`);
    await staff.db.execute(sql`
      update learning.lectures set opens_at = now() - interval '5 days' where id = ${second?.id}`);
  }
  const layout3 = (id: string) =>
    staff.db.execute(sql`update learning.course_outlines set layout = 3 where course_id = ${id}`);

  it("never close a lecture that is open, whatever is saved", async () => {
    const id = await published({ dated: true });
    await layout3(id);
    await started(id);
    const before = dates(await outline(id));
    await ok(
      saveOutline(id, (value) => {
        value.schedule = { startsOn: "2027-06-05", time: "18:00", days: ["friday"] };
        lecture(value, 0).opensAt = "2028-01-01T00:00:00.000Z";
        chapter(value, 0).lectures.reverse();
      }),
    );
    const waiting = dates(await outline(id));
    expect((await press(id, "apply")).status).toBe(204);
    const after = await outline(id);
    // In the order 3, 2, 1, 4: the open ones keep their day, the others get Fridays.
    expect(names(after)).toEqual(["ক:321", "খ:4"]);
    expect(dates(after)).toEqual(["2027-06-11", before[1], before[0], "2027-06-18"]);
    expect(waiting).toEqual(dates(after));
  });

  it("move only for what is not open yet when the weekly day changes", async () => {
    const id = await published({ dated: true });
    await ok(
      saveOutline(id, (value) => {
        value.schedule = { startsOn: "2027-02-05", time: "19:00", days: ["friday"] };
      }),
    );
    expect(dates(await outline(id))).toEqual(["2027-02-05", "2027-02-12", "2027-02-19", "2027-02-26"]);
    expect((await press(id, "apply")).status).toBe(204);
    expect(dates(await outline(id))).toEqual(["2027-02-05", "2027-02-12", "2027-02-19", "2027-02-26"]);
    expect(await audit(id, "course.applied")).toMatchObject([
      { details: { schedule: { to: { days: ["friday"] } } } },
    ]);
  });
});

it("keeps the version of what did not change, so nobody else is disturbed", async () => {
  const id = await published();
  await ok(saveOutline(id, (value) => void (lecture(value, 0).title = text("এক"))));
  await press(id, "apply");
  expect(lecturesOf(await outline(id)).map(({ version }) => version)).toEqual([2, 1, 1, 1]);
});

it("keeps the row of a part when nothing waits any more", async () => {
  const id = await published();
  await ok(saveContent(id, { description: text("নতুন") }));
  await press(id, "apply");
  const rows = await staff.db.select().from(courseDrafts).where(eq(courseDrafts.courseId, id));
  expect(rows).toMatchObject([{ part: "content", value: null, version: 2 }]);
});
