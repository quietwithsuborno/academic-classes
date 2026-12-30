import {
  type CourseDetails,
  courseDetailsSchema,
  newCourseSchema,
} from "@academic-classes/contracts/catalog";
import { type Outline, type OutlineDraft, outlineSchema } from "@academic-classes/contracts/learning";
import { newQbItemSchema } from "@academic-classes/contracts/question-bank";
import { auditLog } from "@academic-classes/db";
import { and, eq, sql } from "drizzle-orm";
import { afterAll, expect } from "vitest";
import { grades } from "../src/modules/catalog/schema.js";
import { type Person, startStaffApp } from "./staff-app.js";

// Courses with a syllabus, for the tests about what staff do with them.

export let staff: Awaited<ReturnType<typeof startStaffApp>>;
export let boss: Person;
export let manager: Person;
export let teacher: Person;
export const grade: Record<string, string> = {};
export const subject: Record<string, string> = {};

export const text = (bn: string) => ({ bn });
export const nobody = "00000000-0000-7000-8000-000000000000";
export const video = "dQw4w9WgXcQ";
export const otherVideo = "abcdefghijk";
let made = 0;

/** Two classes with subjects, and three people. The values above are there after this. */
export async function startCourses(settings: Record<string, string> = {}) {
  staff = await startStaffApp(settings);
  boss = await staff.person("superAdmin");
  manager = await staff.person("subAdmin", "catalog.manageCourses");
  teacher = await staff.person("teacher");
  const idOf = async (path: string, body: object) =>
    newQbItemSchema.parse((await boss.call("POST", path, body)).data).id;
  for (const [slug, subjects] of [
    ["hsc", ["পদার্থবিজ্ঞান ১ম পত্র", "পদার্থবিজ্ঞান ২য় পত্র", "বাতিল"]],
    ["ssc", ["পদার্থবিজ্ঞান", "রসায়ন"]],
  ] as const) {
    const classId = await idOf("/staff/qb/classes", { name: text(slug) });
    for (const name of subjects)
      subject[name] = await idOf("/staff/qb/subjects", { classId, name: text(name) });
    const [row] = await staff.db
      .insert(grades)
      .values({
        slug,
        name: text(slug),
        description: text(slug),
        institution: "college",
        hasGroups: true,
        qbClassId: classId,
      })
      .returning();
    grade[slug] = row?.id ?? "";
  }
  await boss.call("POST", `/staff/qb/subjects/${subject["বাতিল"]}/archive`);
}
afterAll(() => staff?.close());

export async function newCourse() {
  const body = { title: text("কোর্স"), slug: `course-${++made}`, gradeId: grade.hsc };
  return newCourseSchema.parse((await manager.call("POST", "/staff/courses", body)).data).id;
}
export async function outline(id: string, by = manager): Promise<Outline> {
  const answer = await by.call("GET", `/staff/courses/${id}/outline`);
  expect(answer.status).toBe(200);
  return outlineSchema.parse(answer.data);
}
/** A change that goes by the version of the whole syllabus. */
export const change = async (method: string, id: string, path: string, body: object, by = manager) =>
  by.call(method, `/staff/courses/${id}/${path}`, { version: (await outline(id)).version, ...body });
export async function ok(answer: Promise<{ status: number; code?: string }>) {
  expect(await answer).toMatchObject({ status: 200 });
}

/** Two subjects. The first has the chapters ক (lectures 1, 2, 3) and খ (lecture 4). */
export async function fullCourse() {
  const id = await newCourse();
  await ok(change("POST", id, "subjects", { subjectId: subject["পদার্থবিজ্ঞান ১ম পত্র"] }));
  await ok(change("POST", id, "subjects", { subjectId: subject["পদার্থবিজ্ঞান ২য় পত্র"] }));
  const courseSubjectId = (await outline(id)).subjects[0]?.id;
  await ok(change("POST", id, "chapters", { courseSubjectId, titles: [text("ক"), text("খ")] }));
  const [first, second] = (await outline(id)).subjects[0]?.chapters ?? [];
  const lecture = (bn: string, ...videos: string[]) => ({
    title: text(bn),
    parts: videos.map((video) => ({ video, durationSeconds: 60 })),
  });
  await ok(
    change("POST", id, "lectures", {
      chapterId: first?.id,
      lectures: [lecture("1", `https://youtu.be/${video}`, otherVideo), lecture("2"), lecture("3")],
    }),
  );
  await ok(change("POST", id, "lectures", { chapterId: second?.id, lectures: [lecture("4")] }));
  return id;
}
export const chaptersOf = (value: Outline) => value.subjects.flatMap(({ chapters }) => chapters);
export const lecturesOf = (value: Outline) => chaptersOf(value).flatMap(({ lectures }) => lectures);
export const names = (value: Outline) =>
  chaptersOf(value).map(
    ({ title, lectures }) => `${title.bn}:${lectures.map(({ title }) => title.bn).join("")}`,
  );
export const dates = (value: Outline) => lecturesOf(value).map(({ opensAt }) => opensAt?.slice(0, 10));
export async function lectureAt(id: string, index: number) {
  const lecture = lecturesOf(await outline(id))[index];
  if (!lecture) throw new Error("No such lecture");
  return lecture;
}
export async function saveLecture(id: string, index: number, more: object, by = manager) {
  const lecture = await lectureAt(id, index);
  return by.call("PUT", `/staff/courses/${id}/lectures/${lecture.id}`, {
    version: lecture.version,
    title: lecture.title,
    parts: lecture.parts.map(({ videoId, durationSeconds }) => ({
      video: videoId,
      durationSeconds,
    })),
    topics: lecture.topics,
    opensAt: lecture.opensAtByHand ? lecture.opensAt : null,
    ...more,
  });
}
export const assign = (id: string, who = teacher) =>
  ok(boss.call("PUT", `/staff/courses/${id}/teachers/${who.id}`));
/** Everything publishing needs. The image just appears; uploading has tests of its own. */
export const complete = (id: string) =>
  staff.db.execute(sql`
    with image as (
      insert into platform.files (purpose, object_key, status, uploaded_by, ready_at, content_type, byte_size, width, height)
      values ('courseImage', ${`test/${id}`}, 'used', ${manager.id}, now(), 'image/webp', 10, 16, 9) returning id)
    update catalog.courses set price_taka = 0, description = '{"bn":"ক"}',
      image_file_id = (select id from image) where id = ${id}`);
export const move = async (id: string, action: "publish" | "archive") => {
  const { version } = await details(id);
  await ok(manager.call("POST", `/staff/courses/${id}/${action}`, { version }));
};
export async function details(id: string) {
  const answer = await manager.call("GET", `/staff/courses/${id}`);
  return courseDetailsSchema.parse(answer.data);
}
export const audit = async (id: string, action: string) => {
  const rows = await staff.db
    .select({ details: auditLog.details, actorId: auditLog.actorId })
    .from(auditLog)
    .where(and(eq(auditLog.targetId, id), eq(auditLog.action, action)))
    .orderBy(auditLog.id);
  return rows;
};
export const weekly = { startsOn: "2027-01-02", time: "19:00", days: ["saturday", "tuesday"] };

/** Until some query of this database waits for a lock. */
export async function waitForLock(timeout = 1_000) {
  await expect
    .poll(async () => {
      const { rows } = await staff.db.execute(
        sql`select 1 from pg_stat_activity where datname = current_database() and wait_event_type = 'Lock'`,
      );
      return rows.length;
    }, { timeout })
    .toBeGreaterThan(0);
}

/** What the page sends back when someone changes the listing of a course. */
export async function saveListing(id: string, fields: object, by = manager) {
  const { version, drafts, title, slug, mentorIds, priceTaka, display, image } = await details(id);
  const live = { title, slug, mentorIds, priceTaka, display, imageFileId: image?.id ?? null };
  return by.call("PUT", `/staff/courses/${id}/listing`, {
    ...(drafts.listing ?? live),
    ...fields,
    version,
    draftVersion: drafts.listingVersion,
  });
}
/** "apply" or "reset", with everything the page shows now. */
export async function press(id: string, button: "apply" | "reset", by = manager) {
  const { version, drafts } = await details(id);
  const { version: outlineVersion, draftVersion: outlineDraftVersion } = await outline(id);
  return by.call("POST", `/staff/courses/${id}/${button}`, {
    version,
    contentVersion: drafts.contentVersion,
    listingVersion: drafts.listingVersion,
    outlineVersion,
    outlineDraftVersion,
  });
}

const contentOf = ({ description, overviewVideoId, features, faqs }: CourseDetails) => ({
  description,
  overviewVideo: overviewVideoId,
  features,
  faqs,
});
/** Reads the versions now and saves when it is called, so two people can start from the same ones. */
export async function contentSave(id: string, fields: object, by = manager) {
  const course = await details(id);
  const { content, contentVersion: draftVersion } = course.drafts;
  const body = { ...(content ?? contentOf(course)), ...fields };
  const request = { version: course.version, draftVersion, ...body };
  return () => by.call("PUT", `/staff/courses/${id}/content`, request);
}
export const saveContent = async (id: string, fields: object, by = manager) =>
  (await contentSave(id, fields, by))();

/** The syllabus as the page sends it back. */
export const valueOf = ({ layout, schedule, subjects }: Outline): OutlineDraft => ({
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
export async function outlineSave(id: string, edit: (value: OutlineDraft) => void, by = manager) {
  const current = await outline(id);
  const value = valueOf(current);
  edit(value);
  const { version, draftVersion } = current;
  return () =>
    by.call("PUT", `/staff/courses/${id}/outline`, { version, draftVersion, value });
}
export const saveOutline = async (id: string, edit: (value: OutlineDraft) => void, by = manager) =>
  (await outlineSave(id, edit, by))();
