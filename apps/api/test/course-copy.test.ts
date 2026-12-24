import { copiedCourseSchema } from "@academic-classes/contracts/catalog";
import { sql } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { Storage } from "../src/infrastructure/storage.js";
import {
  assign,
  audit,
  boss,
  change,
  complete,
  dates,
  details,
  fullCourse,
  lectureAt,
  lecturesOf,
  manager,
  move,
  names,
  newCourse,
  ok,
  outline,
  press,
  saveLecture,
  saveListing,
  staff,
  startCourses,
  subject,
  teacher,
  text,
  weekly,
} from "./course-app.js";
import { statusOf, upload } from "./upload-app.js";

beforeAll(() => startCourses());

let made = 0;
const ask = (id: string, more: object = {}, by = manager) =>
  by.call("POST", `/staff/courses/${id}/copy`, {
    title: text("পরের বছর"),
    slug: `copy-${++made}`,
    ...more,
  });
async function copy(id: string) {
  const answer = await ask(id);
  expect(answer.status).toBe(200);
  return copiedCourseSchema.parse(answer.data);
}

describe("a copy of a course", () => {
  it("is a new draft with everything except the price, the dates and the Teachers", async () => {
    const id = await fullCourse();
    await ok(change("PUT", id, "outline/layout", { layout: 3 }));
    await ok(change("PUT", id, "outline/schedule", { schedule: weekly }));
    await ok(saveLecture(id, 1, { opensAt: "2027-05-05T10:00:00.000Z", topics: [text("সূত্র")] }));
    const { version, id: lectureId } = await lectureAt(id, 0);
    await ok(
      manager.call("PUT", `/staff/courses/${id}/lectures/${lectureId}/free`, {
        version,
        isFree: true,
      }),
    );
    const removed = await lectureAt(id, 2);
    await ok(change("POST", id, `lectures/${removed.id}/remove`, {}, boss));
    await complete(id);
    const image = await upload();
    await ok(saveListing(id, { imageFileId: image.id, priceTaka: 500, display: { showFaqs: false } }));
    const before = await details(id);
    const content = {
      description: text("বর্ণনা"),
      overviewVideo: "dQw4w9WgXcQ",
      features: [text("এক"), text("দুই")],
      faqs: [{ question: text("কবে?"), answer: text("কাল") }],
    };
    await ok(
      manager.call("PUT", `/staff/courses/${id}/content`, {
        version: before.version,
        draftVersion: before.drafts.contentVersion,
        ...content,
      }),
    );
    await move(id, "publish");
    await assign(id);
    const source = [await details(id), await outline(id)] as const;

    const { id: newId, imageFailed } = await copy(id);
    expect(imageFailed).toBe(false);
    const course = await details(newId);
    expect(course).toMatchObject({
      status: "draft",
      title: text("পরের বছর"),
      grade: source[0].grade,
      description: content.description,
      overviewVideoId: content.overviewVideo,
      features: content.features,
      faqs: content.faqs,
      display: { showFaqs: false },
      priceTaka: null,
      firstPublishedAt: null,
      missing: ["priceTaka"],
    });
    const { data } = await manager.call("GET", `/staff/courses/${newId}/teachers`);
    expect(data).toEqual({ teachers: [] });

    const syllabus = await outline(newId);
    expect(names(syllabus)).toEqual(["ক:12", "খ:4"]);
    expect(syllabus).toMatchObject({ layout: 3, schedule: null });
    expect(dates(syllabus)).toEqual([undefined, undefined, undefined]);
    const shown = (value: typeof syllabus) =>
      lecturesOf(value).map(({ title, isFree, parts, topics }) => ({ title, isFree, parts, topics }));
    expect(shown(syllabus)).toEqual(shown(source[1]));
    expect(lecturesOf(syllabus)[0]).toMatchObject({ isFree: true });

    // Each has its own image and its own lectures, and the first course did not change.
    expect(course.image?.id).not.toBe(image.id);
    expect(course.image).toMatchObject({ width: image.width, height: image.height });
    expect((await fetch(course.image?.url ?? "")).status).toBe(200);
    expect([await statusOf(image.id), await statusOf(course.image?.id ?? "")]).toEqual([
      "used",
      "used",
    ]);
    expect([await details(id), await outline(id)]).toEqual(source);
    expect(await audit(newId, "course.copied")).toEqual([
      {
        actorId: manager.id,
        details: { from: id, title: text("পরের বছর"), slug: course.slug },
      },
    ]);
  });

  it("has what the site shows, not what still waits", async () => {
    const id = await fullCourse();
    await complete(id);
    await move(id, "publish");
    await ok(saveListing(id, { display: { showRating: false }, imageFileId: (await upload()).id }));
    // An image that was never really uploaded: the test only wrote its row.
    const { id: newId, imageFailed } = await copy(id);
    expect(imageFailed).toBe(true);
    expect(await details(newId)).toMatchObject({ display: {}, image: null });
    expect((await press(id, "apply")).status).toBe(204);
    expect((await copy(id)).imageFailed).toBe(false);
  });

  it("comes without its image when the storage fails, and says so", async () => {
    const id = await newCourse();
    const image = await upload();
    await ok(saveListing(id, { imageFileId: image.id }));
    await staff.app.get(Storage).remove(`public/${image.id}.webp`);
    const { id: newId, imageFailed } = await copy(id);
    expect(imageFailed).toBe(true);
    expect((await details(newId)).image).toBeNull();
  });

  it("works for a course that has nothing in it yet", async () => {
    const { id, imageFailed } = await copy(await newCourse());
    expect(imageFailed).toBe(false);
    expect((await outline(id)).subjects).toEqual([]);
  });

  it("needs a free address and a course that was not discarded", async () => {
    const id = await newCourse();
    const { slug } = await details(id);
    expect((await ask(id, { slug })).code).toBe("SLUG_TAKEN");
    expect((await ask(id, { gradeId: id })).code).toBe("VALIDATION");
    expect((await ask("00000000-0000-7000-8000-000000000000")).code).toBe("NOT_FOUND");
    await assign(id);
    expect((await ask(id, {}, teacher)).code).toBe("FORBIDDEN");
    await ok(boss.call("POST", `/staff/courses/${id}/discard`, { version: 1 }));
    expect((await ask(id)).code).toBe("NOT_FOUND");
  });

  it("is there completely or not at all", async () => {
    const id = await fullCourse();
    const count = async () =>
      (await staff.db.execute(sql`select count(*) from catalog.courses`)).rows[0];
    const before = await count();
    await staff.refuseAudit("course.copied", async () => {
      expect((await ask(id)).status).toBe(500);
    });
    expect(await count()).toEqual(before);
  });

  // The last one, because an archived subject does not come back.
  it("leaves an archived subject behind", async () => {
    const id = await fullCourse();
    const second = (await outline(id)).subjects[1];
    const titles = [text("গ")];
    await ok(change("POST", id, "chapters", { courseSubjectId: second?.id, titles }));
    await boss.call("POST", `/staff/qb/subjects/${subject["পদার্থবিজ্ঞান ২য় পত্র"]}/archive`);
    expect(names(await outline((await copy(id)).id))).toEqual(["ক:123", "খ:4"]);
    expect(names(await outline(id))).toEqual(["ক:123", "খ:4", "গ:"]);
  });
});
