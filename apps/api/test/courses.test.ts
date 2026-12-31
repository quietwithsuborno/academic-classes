import {
  type CourseDetails,
  courseDetailsSchema,
  courseListSchema,
  coursesOfTeacherSchema,
  courseTeachersSchema,
  newCourseSchema,
  versionSchema,
} from "@academic-classes/contracts/catalog";
import { auditLogSchema } from "@academic-classes/contracts/staff";
import { auditLog, files } from "@academic-classes/db";
import { and, eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { courses, courseSlugs, grades } from "../src/modules/catalog/schema.js";
import { userPermissions, users } from "../src/modules/identity/schema.js";
import { mentors, mentorSubjects } from "../src/modules/site-content/schema.js";
import { type Person, startStaffApp } from "./staff-app.js";

let staff: Awaited<ReturnType<typeof startStaffApp>>;
let boss: Person;
let manager: Person;
let teacher: Person;
let gradeId: string;
let otherGradeId: string;
let subjectId: string;

const text = (bn: string) => ({ bn });
const nobody = "00000000-0000-7000-8000-000000000000";

beforeAll(async () => {
  staff = await startStaffApp();
  boss = await staff.person("superAdmin");
  manager = await staff.person("subAdmin", "catalog.manageCourses", "catalog.deleteCourses");
  teacher = await staff.person("teacher");
  const rows = await staff.db
    .insert(grades)
    .values(
      ["hsc", "ssc"].map((slug) => ({
        slug,
        name: text(slug),
        description: text(slug),
        institution: "college" as const,
        hasGroups: true,
        qbClassId: sql`gen_random_uuid()`,
      })),
    )
    .returning();
  gradeId = rows[0]?.id ?? "";
  otherGradeId = rows[1]?.id ?? "";
  const [subject] = await staff.db
    .insert(mentorSubjects)
    .values({ slug: "physics", name: text("পদার্থবিজ্ঞান") })
    .returning();
  subjectId = subject?.id ?? "";
});
afterAll(() => staff?.close());

let made = 0;
const newSlug = () => `course-${++made}`;

async function newCourse(slug = newSlug()) {
  const answer = await manager.call("POST", "/staff/courses", {
    title: text("পদার্থবিজ্ঞান"),
    slug,
    gradeId,
  });
  expect(answer.status).toBe(200);
  return newCourseSchema.parse(answer.data).id;
}
async function details(id: string, by = manager): Promise<CourseDetails> {
  const answer = await by.call("GET", `/staff/courses/${id}`);
  expect(answer.status).toBe(200);
  return courseDetailsSchema.parse(answer.data);
}
const contentOf = (course: CourseDetails) => ({
  version: course.version,
  draftVersion: course.drafts.contentVersion,
  description: course.description,
  overviewVideo: course.overviewVideoId,
  features: course.features,
  faqs: course.faqs,
});
const listingOf = (course: CourseDetails) => ({
  version: course.version,
  draftVersion: course.drafts.listingVersion,
  title: course.title,
  slug: course.slug,
  mentorIds: course.mentorIds,
  priceTaka: course.priceTaka,
  display: course.display,
  imageFileId: course.image?.id ?? null,
});
const saveContent = async (id: string, change: object, by = manager) =>
  by.call("PUT", `/staff/courses/${id}/content`, { ...contentOf(await details(id)), ...change });
const saveListing = async (id: string, change: object, by = manager) =>
  by.call("PUT", `/staff/courses/${id}/listing`, { ...listingOf(await details(id)), ...change });
const move = async (id: string, action: string, by = manager, more: object = {}) =>
  by.call("POST", `/staff/courses/${id}/${action}`, {
    version: (await details(id)).version,
    ...more,
  });
const assign = (id: string, who: Person, by = boss) =>
  by.call("PUT", `/staff/courses/${id}/teachers/${who.id}`);
const unassign = (id: string, who: Person, by = boss) =>
  by.call("DELETE", `/staff/courses/${id}/teachers/${who.id}`);

/** Uploading has tests of its own, so here the image just appears. */
async function giveImage(id: string) {
  const [file] = await staff.db
    .insert(files)
    .values({
      purpose: "courseImage",
      objectKey: `test/${id}`,
      status: "used",
      uploadedBy: manager.id,
      readyAt: new Date(),
      contentType: "image/webp",
      byteSize: 10,
      width: 16,
      height: 9,
    })
    .returning();
  await staff.db.update(courses).set({ imageFileId: file?.id }).where(eq(courses.id, id));
}
async function publishedCourse() {
  const id = await newCourse();
  await giveImage(id);
  await saveContent(id, { description: text("বর্ণনা") });
  await saveListing(id, { priceTaka: 0 });
  expect((await move(id, "publish")).status).toBe(200);
  return id;
}
async function newMentor(teacherUserId?: string) {
  const slug = `mentor-${++made}`;
  const [mentor] = await staff.db
    .insert(mentors)
    .values({
      slug,
      name: text(slug),
      university: text("বুয়েট"),
      mentorSubjectId: subjectId,
      teacherUserId,
    })
    .returning();
  return mentor?.id ?? "";
}
const audit = async (id: string, action?: string) => {
  const rows = await staff.db
    .select()
    .from(auditLog)
    .where(and(eq(auditLog.targetId, id), action ? eq(auditLog.action, action) : undefined))
    .orderBy(auditLog.id);
  return rows.map(({ action, actorId, details }) => ({ action, actorId, details }));
};

describe("who may do what", () => {
  const routes: [method: string, path: string, allowed: string[]][] = [
    ["GET", "/staff/courses", ["manager", "teacher"]],
    ["GET", "/staff/courses/ID", ["manager", "teacher"]],
    ["POST", "/staff/courses", ["manager"]],
    ["PUT", "/staff/courses/ID/content", ["manager", "teacher"]],
    ["PUT", "/staff/courses/ID/listing", ["manager"]],
    ["POST", "/staff/courses/ID/publish", ["manager"]],
    ["POST", "/staff/courses/ID/archive", ["manager"]],
    ["POST", "/staff/courses/ID/discard", ["deleter"]],
    ["POST", "/staff/courses/ID/restore", ["manager"]],
    ["GET", "/staff/courses/ID/teachers", ["manager"]],
    ["PUT", "/staff/courses/ID/teachers/ID", []],
    ["DELETE", "/staff/courses/ID/teachers/ID", []],
    ["GET", "/staff-members", []],
    ["GET", "/staff-members/lookup", []],
    ["GET", "/staff-members/ID", []],
    ["GET", "/staff-members/ID/courses", []],
    ["PUT", "/staff-members/ID/contact", []],
    ["GET", "/staff/courses/ID/outline", ["manager", "teacher"]],
    ["PUT", "/staff/courses/ID/outline", ["manager", "teacher"]],
    ["POST", "/staff/courses/ID/apply", ["manager", "teacher"]],
    ["POST", "/staff/courses/ID/reset", ["manager", "teacher"]],
    ["GET", "/staff/youtube/playlist", ["manager", "teacher"]],
    ["GET", "/staff/youtube/video", ["manager", "teacher"]],
    ["PUT", "/staff/courses/ID/outline/layout", ["manager"]],
    ["PUT", "/staff/courses/ID/outline/schedule", ["manager", "teacher"]],
    ["PUT", "/staff/courses/ID/outline/order", ["manager", "teacher"]],
    ["POST", "/staff/courses/ID/subjects", ["manager"]],
    ["POST", "/staff/courses/ID/subjects/ID/remove", ["deleter"]],
    ["POST", "/staff/courses/ID/chapters", ["manager", "teacher"]],
    ["PUT", "/staff/courses/ID/chapters/ID", ["manager", "teacher"]],
    ["POST", "/staff/courses/ID/chapters/ID/remove", ["deleter"]],
    ["POST", "/staff/courses/ID/lectures", ["manager", "teacher"]],
    ["PUT", "/staff/courses/ID/lectures/ID", ["manager", "teacher"]],
    ["PUT", "/staff/courses/ID/lectures/ID/free", ["manager"]],
    ["POST", "/staff/courses/ID/lectures/ID/remove", ["deleter"]],
    ["GET", "/staff/courses/ID/class-change", ["manager"]],
    ["POST", "/staff/courses/ID/class-change", ["manager"]],
    ["POST", "/staff/courses/ID/copy", ["manager"]],
    // What the image is for decides the rest.
    ["POST", "/staff/files", ["manager"]],
    ["POST", "/staff/files/ID/finish", ["manager"]],
    ["POST", "/staff/files/ID/copy", ["manager"]],
    ["GET", "/staff/grades", ["manager"]],
    ["POST", "/staff/grades", ["manager"]],
    ["PUT", "/staff/grades/ID", ["manager"]],
    ["POST", "/staff/grades/ID/apply", ["manager"]],
    ["POST", "/staff/grades/ID/reset", ["manager"]],
    ["GET", "/staff/qb/classes", ["manager", "topics"]],
    ["POST", "/staff/qb/classes", ["topics"]],
    ["PUT", "/staff/qb/classes/ID", ["topics"]],
    ["POST", "/staff/qb/classes/ID/archive", ["topics"]],
    ["POST", "/staff/qb/subjects", ["topics"]],
    ["PUT", "/staff/qb/subjects/ID", ["topics"]],
    ["POST", "/staff/qb/subjects/ID/archive", ["topics"]],
  ];
  let people: Record<string, Person>;
  beforeAll(async () => {
    people = {
      student: await staff.person(),
      editor: await staff.person("editor"),
      manager: await staff.person("subAdmin", "catalog.manageCourses"),
      deleter: await staff.person("subAdmin", "catalog.deleteCourses"),
      topics: await staff.person("subAdmin", "qb.topics"),
      teacher,
    };
  });

  // The ids do not exist and the bodies are empty, so whoever gets past the guard changes nothing.
  it.each(routes)("%s %s", async (method, path, allowed) => {
    const address = path.replaceAll("ID", nobody);
    const passed: string[] = [];
    for (const [name, who] of Object.entries(people)) {
      const { status } = await who.call(method, address, method === "GET" ? undefined : {});
      expect([200, 400, 403, 404]).toContain(status);
      if (status !== 403) passed.push(name);
    }
    expect(passed.sort()).toEqual([...allowed].sort());

    const stranger = await fetch(`${staff.url}/api/v1${address}`, {
      method,
      headers: { origin: "https://web.test" },
    });
    expect(stranger.status).toBe(401);
  });

  it("reads the permission again before a change, whatever the cache says", async () => {
    const former = await staff.person("subAdmin", "catalog.manageCourses");
    const id = await newCourse();
    await former.call("GET", "/staff/courses");
    await staff.db.delete(userPermissions).where(eq(userPermissions.userId, former.id));

    expect((await former.call("GET", "/staff/courses")).status).toBe(200);
    expect((await saveListing(id, { priceTaka: 1 }, former)).code).toBe("FORBIDDEN");
    expect((await move(id, "publish", former)).code).toBe("FORBIDDEN");
    const course = { title: text("ক"), slug: newSlug(), gradeId };
    expect((await former.call("POST", "/staff/courses", course)).code).toBe("FORBIDDEN");
  });
});

describe("a Teacher", () => {
  it("sees and changes only the assigned courses", async () => {
    const mine = await newCourse();
    const other = await newCourse();
    const list = async () =>
      courseListSchema
        .parse((await teacher.call("GET", "/staff/courses")).data)
        .courses.map(({ id }) => id);
    expect(await list()).toEqual([]);
    expect((await assign(mine, teacher)).status).toBe(200);

    expect(await list()).toEqual([mine]);
    expect(await details(mine, teacher)).toMatchObject({ id: mine, access: "teach" });
    expect((await saveContent(mine, { description: text("নতুন") }, teacher)).status).toBe(200);

    expect((await teacher.call("GET", `/staff/courses/${other}`)).code).toBe("NOT_FOUND");
    expect((await saveContent(other, { description: text("নতুন") }, teacher)).code).toBe("NOT_FOUND");
    expect((await details(other)).description).toBeNull();
  });

  it("cannot reach the price through the text", async () => {
    const id = await newCourse();
    await assign(id, teacher);
    const answer = await saveContent(id, { priceTaka: 0 }, teacher);
    expect(answer.code).toBe("VALIDATION");
    expect((await details(id)).priceTaka).toBeNull();
  });

  it("is out at the next request after being taken off", async () => {
    const id = await newCourse();
    await assign(id, teacher);
    await details(id, teacher);
    expect((await unassign(id, teacher)).status).toBe(204);
    expect((await teacher.call("GET", `/staff/courses/${id}`)).code).toBe("NOT_FOUND");
    expect((await saveContent(id, {}, teacher)).code).toBe("NOT_FOUND");
    expect((await unassign(id, teacher)).code).toBe("NOT_FOUND");
  });

  it("does not get the old courses back with the role", async () => {
    const id = await newCourse();
    const person = await staff.person("teacher");
    await assign(id, person);
    // The cache still says "Teacher" the whole time.
    await details(id, person);
    await staff.setRole(person.id, "editor");
    expect((await person.call("GET", `/staff/courses/${id}`)).code).toBe("NOT_FOUND");
    await staff.setRole(person.id, "teacher");
    expect((await person.call("GET", `/staff/courses/${id}`)).code).toBe("NOT_FOUND");
    const teachers = async () =>
      courseTeachersSchema.parse((await manager.call("GET", `/staff/courses/${id}/teachers`)).data)
        .teachers;
    expect(await teachers()).toEqual([]);

    expect((await assign(id, person)).status).toBe(200);
    expect((await person.call("GET", `/staff/courses/${id}`)).status).toBe(200);
    expect(await teachers()).toMatchObject([{ id: person.id, email: person.email }]);
  });

  it("has a list of the courses that person works on now", async () => {
    const [kept, dropped, taken] = [await newCourse(), await newCourse(), await newCourse()];
    const person = await staff.person("teacher");
    const list = async (id = person.id) => {
      const { data } = await boss.call("GET", `/staff-members/${id}/courses`);
      return coursesOfTeacherSchema.parse(data).courses;
    };
    expect(await list()).toEqual([]);
    for (const id of [kept, dropped, taken]) await assign(id, person);
    expect((await list()).map(({ id }) => id)).toEqual([taken, dropped, kept]);
    await move(dropped, "discard");
    await unassign(taken, person);
    expect(await list()).toMatchObject([{ id: kept, status: "draft", grade: { id: gradeId } }]);
    // Another role in between ends the assignment.
    await staff.setRole(person.id, "editor");
    expect(await list()).toEqual([]);
    await staff.setRole(person.id, "teacher");
    expect(await list()).toEqual([]);
    expect(await list(nobody)).toEqual([]);
  });

  it("is named in the audit log, and so is the course", async () => {
    const id = await newCourse();
    await assign(id, teacher);
    const { data } = await boss.call("GET", `/audit-log?actorId=${boss.id}`);
    const { entries, names } = auditLogSchema.parse(data);
    expect(entries[0]).toMatchObject({ action: "course.teacherAssigned", targetId: id });
    expect(names[id]).toEqual((await details(id)).title);
    expect(names[teacher.id]?.bn).toBeTruthy();
    const made = auditLogSchema.parse(
      (await boss.call("GET", `/audit-log?actorId=${manager.id}`)).data,
    );
    expect(made.names[gradeId]).toEqual(text("hsc"));
  });

  it("loses a discarded course and only looks at an archived one", async () => {
    const draft = await newCourse();
    const archived = await publishedCourse();
    await assign(draft, teacher);
    await assign(archived, teacher);
    await move(draft, "discard");
    await move(archived, "archive");

    expect((await teacher.call("GET", `/staff/courses/${draft}`)).code).toBe("NOT_FOUND");
    const { data } = await teacher.call("GET", "/staff/courses?status=discarded");
    expect(courseListSchema.parse(data).courses).toEqual([]);
    expect((await details(archived, teacher)).status).toBe("archived");
    expect((await saveContent(archived, {}, teacher)).code).toBe("COURSE_STATE");
  });

  it("waits for the change that takes the course away, and is then too late", async () => {
    const id = await newCourse();
    await assign(id, teacher);
    const body = { ...contentOf(await details(id)), description: text("দেরিতে") };
    let saving: ReturnType<Person["call"]> | undefined;
    await staff.db.transaction(async (tx) => {
      await tx.select().from(courses).where(eq(courses.id, id)).for("update");
      saving = teacher.call("PUT", `/staff/courses/${id}/content`, body);
      await waitForLock();
      await tx.execute(sql`delete from catalog.course_teachers where course_id = ${id}`);
    });
    expect((await saving)?.code).toBe("NOT_FOUND");
    expect((await details(id)).description).toBeNull();
  });
});

/** Until some query of this database waits for a lock. */
async function waitForLock() {
  await expect
    .poll(async () => {
      const { rows } = await staff.db.execute(
        sql`select 1 from pg_stat_activity where datname = current_database() and wait_event_type = 'Lock'`,
      );
      return rows.length;
    })
    .toBeGreaterThan(0);
}

describe("assigning a Teacher", () => {
  it("is refused for anyone else, a suspended one and a discarded course", async () => {
    const id = await newCourse();
    const editor = await staff.person("editor");
    expect(await assign(id, editor)).toMatchObject({ code: "VALIDATION", fields: ["userId"] });
    const suspended = await staff.person("teacher");
    await staff.db.update(users).set({ status: "suspended" }).where(eq(users.id, suspended.id));
    expect((await assign(id, suspended)).code).toBe("VALIDATION");
    await move(id, "discard");
    expect((await assign(id, teacher)).code).toBe("COURSE_STATE");
  });

  it("shows the Teacher's mentor page on a draft, once", async () => {
    const person = await staff.person("teacher");
    const [first, own] = [await newMentor(), await newMentor(person.id)];
    const id = await newCourse();
    await saveListing(id, { mentorIds: [first] });
    const { version } = await details(id);
    expect(versionSchema.parse((await assign(id, person)).data).version).toBe(version + 1);
    expect((await assign(id, person)).status).toBe(200);
    expect(await details(id)).toMatchObject({ mentorIds: [first, own], version: version + 1 });
    expect(await audit(id, "course.teacherAssigned")).toEqual([
      {
        action: "course.teacherAssigned",
        actorId: boss.id,
        details: { userId: person.id, staffRoleGrant: 1, mentorId: own },
      },
    ]);
    // Off the course again: what students see is a separate decision.
    await unassign(id, person);
    expect((await details(id)).mentorIds).toEqual([first, own]);
  });

  it("lets the mentor page wait when the course is on the site", async () => {
    const person = await staff.person("teacher");
    const own = await newMentor(person.id);
    const id = await publishedCourse();
    const { version } = await details(id);
    await saveListing(id, { priceTaka: 700 });
    expect((await assign(id, person)).status).toBe(200);
    expect(await details(id)).toMatchObject({
      version,
      mentorIds: [],
      priceTaka: 0,
      drafts: { listing: { mentorIds: [own], priceTaka: 700 }, listingVersion: 2 },
    });
  });
});

describe("a new course", () => {
  it("is a draft without a price", async () => {
    const id = await newCourse("hsc-physics");
    expect(await details(id)).toMatchObject({
      status: "draft",
      slug: "hsc-physics",
      grade: { id: gradeId, name: text("hsc") },
      priceTaka: null,
      missing: ["description", "image", "priceTaka"],
      access: "manage",
      version: 1,
    });
    expect(await audit(id)).toMatchObject([{ action: "course.created", actorId: manager.id }]);
  });

  it("needs a free address, also when two people press the button together", async () => {
    const slug = newSlug();
    const body = { title: text("ক"), slug, gradeId };
    const answers = await Promise.all(
      [manager, boss, manager].map((who) => who.call("POST", "/staff/courses", body)),
    );
    expect(answers.map(({ code }) => code ?? "ok").sort()).toEqual([
      "SLUG_TAKEN",
      "SLUG_TAKEN",
      "ok",
    ]);
    const rows = await staff.db.select().from(courses).where(eq(courses.slug, slug));
    expect(rows).toHaveLength(1);
  });

  it.each([
    ["an unknown class", { gradeId: nobody }, "gradeId"],
    ["an address with spaces", { slug: "hsc physics" }, "slug"],
    ["a name without Bangla", { title: { en: "Physics" } }, "title.bn"],
    ["a name of spaces", { title: text("  ") }, "title.bn"],
    ["a status", { status: "published" }, ""],
    ["an owner", { createdBy: nobody }, ""],
  ])("refuses %s", async (_, change, field) => {
    const body = { title: text("ক"), slug: newSlug(), gradeId, ...change };
    const answer = await manager.call("POST", "/staff/courses", body);
    expect(answer).toMatchObject({ code: "VALIDATION", fields: [field] });
  });
});

describe("saving", () => {
  it("keeps the text and takes the id out of a YouTube link", async () => {
    const id = await newCourse();
    const change = {
      description: { bn: "বর্ণনা", en: "About" },
      features: [text("লাইভ ক্লাস"), text("পরীক্ষা")],
      faqs: [{ question: text("কবে শুরু?"), answer: text("জানুয়ারিতে") }],
    };
    const overviewVideo = "https://youtu.be/dQw4w9WgXcQ?si=abc";
    expect((await saveContent(id, { ...change, overviewVideo })).data).toEqual({ version: 2, draftVersion: 0 });
    expect(await details(id)).toMatchObject({ ...change, overviewVideoId: "dQw4w9WgXcQ" });

    await saveContent(id, { features: [text("পরীক্ষা")], faqs: [], overviewVideo: null });
    expect(await details(id)).toMatchObject({
      features: [text("পরীক্ষা")],
      faqs: [],
      overviewVideoId: null,
      description: change.description,
    });
  });

  it("changes nothing when nothing is different", async () => {
    const id = await newCourse();
    await saveContent(id, { description: { bn: "ক", en: "a" }, features: [text("খ")] });
    const before = await details(id);
    expect((await saveContent(id, {})).data).toEqual({
      version: before.version,
      draftVersion: 0,
    });
    expect((await saveListing(id, {})).data).toEqual({
      version: before.version,
      draftVersion: 0,
    });
    expect(await details(id)).toEqual(before);
  });

  it("lets only one of two people save the same version", async () => {
    const id = await newCourse();
    const before = await details(id);
    const answers = await Promise.all([
      manager.call("PUT", `/staff/courses/${id}/content`, {
        ...contentOf(before),
        description: text("প্রথম"),
      }),
      boss.call("PUT", `/staff/courses/${id}/listing`, { ...listingOf(before), priceTaka: 500 }),
    ]);
    expect(answers.map(({ code }) => code ?? "ok").sort()).toEqual(["VERSION_CONFLICT", "ok"]);
    const { description, priceTaka, version } = await details(id);
    expect(version).toBe(2);
    expect([description, priceTaka].filter((value) => value !== null)).toHaveLength(1);
  });

  it("saves the listing and frees the old address of a draft", async () => {
    const [id, mentorId, old, slug] = [await newCourse(), await newMentor(), newSlug(), newSlug()];
    await saveListing(id, { slug: old });
    const change = {
      title: { bn: "রসায়ন", en: "Chemistry" },
      slug,
      priceTaka: 1800,
      mentorIds: [mentorId],
      display: { showRating: false },
    };
    expect((await saveListing(id, change)).status).toBe(200);
    expect(await details(id)).toMatchObject(change);
    await newCourse(old);
    expect((await saveListing(id, { slug: old })).code).toBe("SLUG_TAKEN");
    expect(await details(id)).toMatchObject(change);
  });

  it.each([
    ["a price below zero", { priceTaka: -1 }, "priceTaka"],
    ["half a taka", { priceTaka: 10.5 }, "priceTaka"],
    ["an unknown mentor", { mentorIds: [nobody] }, "mentorIds"],
    ["the same mentor twice", { mentorIds: [nobody, nobody] }, "mentorIds"],
    ["hiding the price", { display: { showPrice: false } }, "display"],
    ["another class", { gradeId: nobody }, ""],
  ])("refuses %s", async (_, change, field) => {
    const id = await newCourse();
    const before = await details(id);
    expect(await saveListing(id, change)).toMatchObject({ code: "VALIDATION", fields: [field] });
    expect(await details(id)).toEqual(before);
  });

  it("refuses a video from another site", async () => {
    const answer = await saveContent(await newCourse(), {
      overviewVideo: "https://evil.test/watch?v=dQw4w9WgXcQ",
    });
    expect(answer).toMatchObject({ code: "VALIDATION", fields: ["overviewVideo"] });
  });

  it("writes prices one by one, and text once per field and half hour", async () => {
    const id = await newCourse();
    await saveContent(id, { description: text("ক") });
    await saveContent(id, { description: text("কখ") });
    await saveContent(id, { description: text("কখগ"), features: [text("ঘ")] });
    await saveListing(id, { priceTaka: 150 });
    await saveListing(id, { priceTaka: 1500, title: text("নতুন") });
    expect((await audit(id)).slice(1).map(({ action, details }) => [action, details])).toEqual([
      ["course.contentChanged", { fields: ["description"] }],
      ["course.contentChanged", { fields: ["features"] }],
      ["course.priceChanged", { from: null, to: 150 }],
      ["course.priceChanged", { from: 150, to: 1500 }],
      ["course.listingChanged", { fields: ["title"] }],
    ]);
    // Someone else's changes are written under that person's own name.
    await saveContent(id, { description: text("অন্যজন") }, boss);
    expect((await audit(id)).at(-1)).toMatchObject({ actorId: boss.id });
  });
});

describe("the life of a course", () => {
  it("goes on the site only when it is complete", async () => {
    const id = await newCourse();
    expect(await move(id, "publish")).toMatchObject({
      code: "COURSE_NOT_READY",
      fields: ["description", "image", "priceTaka"],
    });
    await giveImage(id);
    await saveContent(id, { description: text("বর্ণনা") });
    await saveListing(id, { priceTaka: 0 });
    expect((await details(id)).missing).toEqual([]);
    expect((await move(id, "publish")).status).toBe(200);

    const published = await details(id);
    expect(published.status).toBe("published");
    expect(published.firstPublishedAt).not.toBeNull();
    for (const action of ["publish", "discard"])
      expect((await move(id, action)).code).toBe("COURSE_STATE");

    expect((await move(id, "archive")).status).toBe(200);
    expect((await move(id, "archive")).code).toBe("COURSE_STATE");
    expect((await move(id, "discard")).code).toBe("COURSE_STATE");
    expect((await move(id, "publish")).status).toBe(200);
    expect((await details(id)).firstPublishedAt).toBe(published.firstPublishedAt);
    expect((await audit(id)).slice(-3).map(({ action }) => action)).toEqual([
      "course.published",
      "course.archived",
      "course.published",
    ]);
  });

  it("keeps a save away from the site", async () => {
    const id = await publishedCourse();
    const { description, priceTaka, version } = await details(id);
    expect((await saveContent(id, { description: text("অন্য") })).status).toBe(200);
    expect((await saveListing(id, { priceTaka: 1 })).status).toBe(200);
    expect(await details(id)).toMatchObject({
      description,
      priceTaka,
      version,
      drafts: { content: { description: text("অন্য") }, listing: { priceTaka: 1 } },
    });
  });

  it("discards a draft and brings it back under a new address", async () => {
    const slug = newSlug();
    const id = await newCourse(slug);
    await saveContent(id, { features: [text("ক")] });
    expect((await move(id, "discard")).status).toBe(200);
    expect(await details(id)).toMatchObject({ status: "discarded", slug: null });
    expect((await saveContent(id, {})).code).toBe("COURSE_STATE");

    const list = async (query: string) =>
      courseListSchema
        .parse((await manager.call("GET", `/staff/courses${query}`)).data)
        .courses.map((course) => course.id);
    expect(await list("")).not.toContain(id);
    expect(await list("?status=discarded")).toContain(id);

    await newCourse(slug);
    expect((await move(id, "restore", manager, { slug })).code).toBe("SLUG_TAKEN");
    expect((await move(id, "restore", manager, { slug: `${slug}-2` })).status).toBe(200);
    expect(await details(id)).toMatchObject({
      status: "draft",
      slug: `${slug}-2`,
      features: [text("ক")],
    });
    const slugs = await staff.db.select().from(courseSlugs).where(eq(courseSlugs.courseId, id));
    expect(slugs).toHaveLength(1);
  });

  it.each(["publish", "archive", "discard"])("does not %s on an old version", async (action) => {
    const id = await newCourse();
    await saveContent(id, { description: text("ক") });
    const answer = await manager.call("POST", `/staff/courses/${id}/${action}`, { version: 1 });
    expect(answer.code).toBe("VERSION_CONFLICT");
    expect((await details(id)).status).toBe("draft");
  });
});

describe("the list of courses", () => {
  it("says whether a course is live, and when it first came on the site", async () => {
    const [draft, published] = [await newCourse(), await publishedCourse()];
    const layout = { version: 0, layout: 4 };
    const path = `/staff/courses/${draft}/outline/layout`;
    expect((await manager.call("PUT", path, layout)).status).toBe(200);
    const { data } = await manager.call("GET", "/staff/courses");
    const shown = (id: string) => courseListSchema.parse(data).courses.find((one) => one.id === id);
    expect(shown(draft)).toMatchObject({ layout: 4, firstPublishedAt: null });
    // Nobody has made a syllabus for this one.
    expect(shown(published)?.layout).toBe(1);
    expect(shown(published)?.firstPublishedAt).toBe((await details(published)).firstPublishedAt);
    expect(shown(published)?.firstPublishedAt).not.toBeNull();
  });

  it("filters, and searches for exactly what was typed", async () => {
    const find = async (query: string) =>
      courseListSchema
        .parse((await manager.call("GET", `/staff/courses?${query}`)).data)
        .courses.map(({ id }) => id);
    const id = await newCourse();
    await saveListing(id, { title: { bn: "শতভাগ ১০০% প্রস্তুতি", en: "Full Prep" } });
    for (const search of ["শতভাগ", "full prep", "১০০%"])
      expect(await find(`search=${encodeURIComponent(search)}`)).toEqual([id]);
    expect(await find(`search=${encodeURIComponent("_____%")}`)).toEqual([]);
    // "য়" typed as one character and as two: they look the same.
    await saveListing(id, { title: { bn: "অধ্যা\u09df ধরে" } });
    for (const search of ["অধ্যা\u09df ধরে", "অধ্যা\u09af\u09bc ধরে"])
      expect(await find(`search=${encodeURIComponent(search)}`)).toEqual([id]);
    expect(await find(`grade=${gradeId}`)).toContain(id);
    expect(await find(`grade=${otherGradeId}`)).toEqual([]);
    expect(await find("status=published")).not.toContain(id);
  });

  it("comes in pages without gaps or repeats", async () => {
    await staff.db.transaction(async (tx) => {
      const rows = Array.from({ length: 70 }, () => ({
        title: text("পাতা"),
        slug: newSlug(),
        gradeId: otherGradeId,
        createdBy: manager.id,
      }));
      const added = await tx.insert(courses).values(rows).returning();
      await tx
        .insert(courseSlugs)
        .values(added.map(({ id, slug }) => ({ courseId: id, slug: slug ?? "" })));
    });
    const page = async (after = "") =>
      courseListSchema.parse(
        (await manager.call("GET", `/staff/courses?grade=${otherGradeId}${after}`)).data,
      );
    const first = await page();
    const second = await page(`&after=${first.courses.at(-1)?.id}`);
    expect([first.courses.length, first.more]).toEqual([60, true]);
    expect([second.courses.length, second.more]).toEqual([10, false]);
    expect(new Set([...first.courses, ...second.courses].map(({ id }) => id)).size).toBe(70);
  });
});
