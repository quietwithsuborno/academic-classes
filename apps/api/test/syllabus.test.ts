import {
  type ClassChangePlan,
  classChangePlanSchema,
  subjectUsageSchema,
} from "@academic-classes/contracts/learning";
import { eq, sql } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { courses, courseTeachers } from "../src/modules/catalog/schema.js";
import { userPermissions } from "../src/modules/identity/schema.js";
import {
  chapters,
  courseOutlines,
  courseSubjects,
  lectures,
} from "../src/modules/learning/schema.js";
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
  grade,
  lectureAt,
  lecturesOf,
  manager,
  move,
  names,
  newCourse,
  nobody,
  ok,
  otherVideo,
  outline,
  saveLecture,
  staff,
  startCourses,
  subject,
  teacher,
  text,
  video,
  weekly,
} from "./course-app.js";
import type { Person } from "./staff-app.js";

beforeAll(() => startCourses());

describe("the courses that use a subject", () => {
  const usage = async (name: string) => {
    const answer = await manager.call("GET", "/staff/subject-usage");
    const { subjects } = subjectUsageSchema.parse(answer.data);
    return subjects.find(({ subjectId }) => subjectId === subject[name])?.courses ?? 0;
  };

  it("are counted without discarded courses and removed subjects", async () => {
    const name = "পদার্থবিজ্ঞান ২য় পত্র";
    const before = await usage(name);
    const [kept, removed, discarded] = [await newCourse(), await newCourse(), await newCourse()];
    for (const id of [kept, removed, discarded]) {
      await ok(change("POST", id, "subjects", { subjectId: subject[name] }));
    }
    expect(await usage(name)).toBe(before + 3);

    const [part] = (await outline(removed)).subjects;
    await ok(change("POST", removed, `subjects/${part?.id}/remove`, {}, boss));
    const { version } = await details(discarded);
    await boss.call("POST", `/staff/courses/${discarded}/discard`, { version });
    expect(await usage(name)).toBe(before + 1);
  });

  it("are not for Teachers", async () => {
    expect((await teacher.call("GET", "/staff/subject-usage")).code).toBe("FORBIDDEN");
  });
});

describe("a syllabus", () => {
  it("is empty at first, and version 0", async () => {
    expect(await outline(await newCourse())).toMatchObject({
      version: 0,
      layout: 1,
      schedule: null,
      subjects: [],
    });
  });

  it("is built part by part", async () => {
    const id = await fullCourse();
    const value = await outline(id);
    expect(value.version).toBe(5);
    expect(value.subjects.map(({ name }) => name.bn)).toEqual([
      "পদার্থবিজ্ঞান ১ম পত্র",
      "পদার্থবিজ্ঞান ২য় পত্র",
    ]);
    expect(names(value)).toEqual(["ক:123", "খ:4"]);
    expect(await lectureAt(id, 0)).toMatchObject({
      isFree: false,
      opensAt: null,
      parts: [
        { videoId: video, durationSeconds: 60 },
        { videoId: otherVideo, durationSeconds: 60 },
      ],
      topics: [],
    });
  });

  it("takes 200 lectures at once, in their order", async () => {
    const id = await fullCourse();
    const chapterId = chaptersOf(await outline(id))[1]?.id;
    const added = Array.from({ length: 200 }, (_, index) => ({
      title: text(`ভিডিও ${index}`),
      parts: [{ video: `video${String(index).padStart(6, "0")}`, durationSeconds: null }],
    }));
    await ok(change("POST", id, "lectures", { chapterId, lectures: added }));
    const found = chaptersOf(await outline(id))[1]?.lectures.slice(1);
    expect(found?.map(({ title, parts }) => [title.bn, parts[0]?.videoId])).toEqual(
      added.map(({ title, parts }) => [title.bn, parts[0]?.video]),
    );
    const tooMany = [...added, added[0]];
    const answer = await change("POST", id, "lectures", { chapterId, lectures: tooMany });
    expect(answer.code).toBe("VALIDATION");
  });

  it("lets only one of two people start it", async () => {
    const id = await newCourse();
    const answers = await Promise.all(
      [manager, boss].map((who, index) =>
        who.call("PUT", `/staff/courses/${id}/outline/layout`, { version: 0, layout: index + 2 }),
      ),
    );
    expect(answers.map(({ code }) => code ?? "ok").sort()).toEqual(["VERSION_CONFLICT", "ok"]);
    expect((await outline(id)).version).toBe(1);
  });

  it("keeps two people's lectures when both add at the same moment", async () => {
    const id = await fullCourse();
    const { version, subjects } = await outline(id);
    const courseSubjectId = subjects[0]?.id;
    const answers = await Promise.all(
      [manager, boss].map((who) =>
        who.call("POST", `/staff/courses/${id}/chapters`, {
          version,
          courseSubjectId,
          titles: [text("গ")],
        }),
      ),
    );
    expect(answers.map(({ code }) => code ?? "ok").sort()).toEqual(["VERSION_CONFLICT", "ok"]);
    expect(names(await outline(id))).toEqual(["ক:123", "খ:4", "গ:"]);
  });

  it.each([
    ["one of another class", "পদার্থবিজ্ঞান"],
    ["an archived one", "বাতিল"],
    ["one it already has", "পদার্থবিজ্ঞান ১ম পত্র"],
    ["one that does not exist", "nothing"],
  ])("refuses as a subject %s", async (_, name) => {
    const id = await fullCourse();
    const answer = await change("POST", id, "subjects", { subjectId: subject[name] ?? nobody });
    expect(answer).toMatchObject({ code: "VALIDATION", fields: ["subjectId"] });
    expect((await outline(id)).subjects).toHaveLength(2);
  });

  it("cannot change part by part once the course is on the site or archived", async () => {
    const id = await fullCourse();
    const before = await outline(id);
    await complete(id);
    for (const action of ["publish", "archive"] as const) {
      await move(id, action);
      const answers = [
        await change("PUT", id, "outline/layout", { layout: 2 }),
        await change("PUT", id, "outline/schedule", { schedule: weekly }),
        await saveLecture(id, 0, { title: text("নতুন") }),
        await manager.call("GET", `/staff/courses/${id}/class-change?gradeId=${grade.ssc}`),
      ];
      expect(answers.map(({ code }) => code)).toEqual(Array(4).fill("COURSE_STATE"));
    }
    expect(await outline(id)).toEqual(before);
  });
});

describe("a Teacher", () => {
  it("writes in an assigned course and finds no other", async () => {
    const [mine, other] = [await fullCourse(), await fullCourse()];
    await assign(mine);
    await ok(saveLecture(mine, 0, { title: text("নতুন"), topics: [text("টপিক")] }, teacher));
    await ok(change("PUT", mine, "outline/schedule", { schedule: weekly }, teacher));
    expect(await outline(mine, teacher)).toEqual(await outline(mine));

    const before = await outline(other);
    const chapterId = chaptersOf(before)[0]?.id;
    const answers = [
      await teacher.call("GET", `/staff/courses/${other}/outline`),
      await saveLecture(other, 0, { title: text("নতুন") }, teacher),
      await change("PUT", other, "outline/schedule", { schedule: weekly }, teacher),
      await change("PUT", other, `chapters/${chapterId}`, { version: 1, title: text("x") }, teacher),
      await change(
        "POST",
        other,
        "lectures",
        { chapterId, lectures: [{ title: text("x"), parts: [] }] },
        teacher,
      ),
    ];
    expect(answers.map(({ code }) => code)).toEqual(Array(5).fill("NOT_FOUND"));
    expect(await outline(other)).toEqual(before);
  });

  it("cannot make a lecture free while saving its text", async () => {
    const id = await fullCourse();
    await assign(id);
    expect((await saveLecture(id, 0, { isFree: true }, teacher)).code).toBe("VALIDATION");
    const chapterId = chaptersOf(await outline(id))[0]?.id;
    const added = { chapterId, lectures: [{ title: text("x"), parts: [], isFree: true }] };
    expect((await change("POST", id, "lectures", added, teacher)).code).toBe("VALIDATION");
    expect(lecturesOf(await outline(id)).some(({ isFree }) => isFree)).toBe(false);
  });

  it("is too late when the course was taken away in between", async () => {
    const id = await fullCourse();
    await assign(id);
    const lecture = await lectureAt(id, 0);
    let saving: ReturnType<Person["call"]> | undefined;
    await staff.db.transaction(async (tx) => {
      await tx.select().from(courses).where(eq(courses.id, id)).for("update");
      saving = saveLecture(id, 0, { title: text("দেরিতে") }, teacher);
      await expect
        .poll(async () => {
          const { rows } = await staff.db.execute(
            sql`select 1 from pg_stat_activity where datname = current_database() and wait_event_type = 'Lock'`,
          );
          return rows.length;
        })
        .toBeGreaterThan(0);
      await tx.delete(courseTeachers).where(eq(courseTeachers.courseId, id));
    });
    expect((await saving)?.code).toBe("NOT_FOUND");
    expect(await lectureAt(id, 0)).toEqual(lecture);
  });
});

describe("ids of another course", () => {
  it("are not found, and nothing moves", async () => {
    const [id, other] = [await fullCourse(), await fullCourse()];
    const [before, theirs] = [await outline(id), await outline(other)];
    const chapter = chaptersOf(theirs)[0];
    const lecture = lecturesOf(theirs)[0];
    const own = chaptersOf(before)[0];
    const ids = own?.lectures.map((one) => one.id) ?? [];

    const notFound = [
      await change("POST", id, "chapters", {
        courseSubjectId: theirs.subjects[0]?.id,
        titles: [text("x")],
      }),
      await change("POST", id, "lectures", {
        chapterId: chapter?.id,
        lectures: [{ title: text("x"), parts: [] }],
      }),
      await change("PUT", id, `chapters/${chapter?.id}`, { version: 1, title: text("x") }),
      await change("PUT", id, `lectures/${lecture?.id}/free`, { version: 1, isFree: true }),
      await change("PUT", id, "outline/order", { of: "lectures", chapterId: chapter?.id, ids }),
      await change("POST", id, `subjects/${theirs.subjects[0]?.id}/remove`, {}, boss),
      await change("POST", id, `chapters/${chapter?.id}/remove`, {}, boss),
      await change("POST", id, `lectures/${lecture?.id}/remove`, {}, boss),
    ];
    expect(notFound.map(({ code }) => code)).toEqual(Array(8).fill("NOT_FOUND"));
    const taken = await change("PUT", id, "outline/order", {
      of: "lectures",
      chapterId: own?.id,
      ids: [...ids, lecture?.id],
    });
    expect(taken).toMatchObject({ code: "VALIDATION", fields: ["ids"] });
    expect(await outline(id)).toEqual(before);
    expect(await outline(other)).toEqual(theirs);
  });
});

describe("the order", () => {
  it("changes for subjects, chapters and lectures", async () => {
    const id = await fullCourse();
    const { subjects } = await outline(id);
    const [first, second] = subjects;
    const chapterIds = first?.chapters.map((chapter) => chapter.id) ?? [];
    const lectureIds = first?.chapters[0]?.lectures.map((lecture) => lecture.id) ?? [];
    await ok(change("PUT", id, "outline/order", { of: "subjects", ids: [second?.id, first?.id] }));
    await ok(
      change("PUT", id, "outline/order", {
        of: "chapters",
        courseSubjectId: first?.id,
        ids: chapterIds.toReversed(),
      }),
    );
    await ok(
      change("PUT", id, "outline/order", {
        of: "lectures",
        chapterId: chapterIds[0],
        ids: lectureIds.toReversed(),
      }),
    );
    const value = await outline(id);
    expect(value.subjects.map((one) => one.id)).toEqual([second?.id, first?.id]);
    expect(names(value)).toEqual(["খ:4", "ক:321"]);
  });

  it("moves a lecture to another chapter", async () => {
    const id = await fullCourse();
    const [from, to] = chaptersOf(await outline(id));
    const ids = [to?.lectures[0]?.id, from?.lectures[1]?.id];
    await ok(change("PUT", id, "outline/order", { of: "lectures", chapterId: to?.id, ids }));
    expect(names(await outline(id))).toEqual(["ক:13", "খ:42"]);
  });

  it.each(["one missing", "one twice", "an unknown one"])("needs every id once: %s", async (what) => {
    const id = await fullCourse();
    const chapter = chaptersOf(await outline(id))[0];
    const [a, b, c] = chapter?.lectures.map((lecture) => lecture.id) ?? [];
    const ids = { "one missing": [a, b], "one twice": [a, b, c, a], "an unknown one": [a, b, c, nobody] };
    const answer = await change("PUT", id, "outline/order", {
      of: "lectures",
      chapterId: chapter?.id,
      ids: ids[what as keyof typeof ids],
    });
    expect(answer).toMatchObject({ code: "VALIDATION", fields: ["ids"] });
    expect(names(await outline(id))).toEqual(["ক:123", "খ:4"]);
  });

  it("is refused on an old version", async () => {
    const id = await fullCourse();
    const { version, subjects } = await outline(id);
    const ids = subjects.map((one) => one.id).toReversed();
    const answer = await change("PUT", id, "outline/order", {
      version: version - 1,
      of: "subjects",
      ids,
    });
    expect(answer.code).toBe("VERSION_CONFLICT");
  });
});

describe("a lecture", () => {
  it("is saved by its own version, so two people can write in two lectures", async () => {
    const id = await fullCourse();
    const { version } = await outline(id);
    const answers = await Promise.all([
      saveLecture(id, 0, { title: text("প্রথম") }),
      saveLecture(id, 1, { title: text("দ্বিতীয়") }, boss),
    ]);
    expect(answers.map(({ data }) => data)).toEqual([{ version: 2 }, { version: 2 }]);
    expect((await outline(id)).version).toBe(version);

    const old = await saveLecture(id, 0, { version: 1, title: text("পুরোনো") });
    expect(old.code).toBe("VERSION_CONFLICT");
    expect((await lectureAt(id, 0)).title).toEqual(text("প্রথম"));
  });

  it("keeps its videos and topics in order, and drops what was left out", async () => {
    const id = await fullCourse();
    const parts = [otherVideo, video].map((one) => ({ video: one, durationSeconds: null }));
    await ok(saveLecture(id, 0, { parts, topics: [text("ক"), text("খ")] }));
    expect(await lectureAt(id, 0)).toMatchObject({
      parts: [otherVideo, video].map((videoId) => ({ videoId, durationSeconds: null })),
      topics: [text("ক"), text("খ")],
    });
    await ok(saveLecture(id, 0, { parts: [], topics: [text("খ")] }));
    expect(await lectureAt(id, 0)).toMatchObject({ parts: [], topics: [text("খ")] });
    expect((await saveLecture(id, 0, {})).data).toEqual({ version: 3 });
  });

  it("refuses a video from another site and a year that cannot be right", async () => {
    const id = await fullCourse();
    const parts = [{ video: `https://evil.test/watch?v=${video}`, durationSeconds: null }];
    expect(await saveLecture(id, 0, { parts })).toMatchObject({ fields: ["parts.0.video"] });
    expect(await saveLecture(id, 0, { opensAt: "0227-01-02T13:00:00Z" })).toMatchObject({
      code: "VALIDATION",
      fields: ["opensAt"],
    });
  });

  it("becomes free only for who runs the course, and the log says so", async () => {
    const id = await fullCourse();
    const { id: lectureId, version } = await lectureAt(id, 0);
    const path = `/staff/courses/${id}/lectures/${lectureId}/free`;
    await ok(manager.call("PUT", path, { version, isFree: true }));
    expect((await manager.call("PUT", path, { version, isFree: false })).code).toBe(
      "VERSION_CONFLICT",
    );
    expect((await lectureAt(id, 0)).isFree).toBe(true);
    expect(await audit(id, "lecture.freeChanged")).toEqual([
      { actorId: manager.id, details: { lectureId, from: false, to: true } },
    ]);
  });

  it("writes old and new videos in the log, but only the names of changed text", async () => {
    const id = await fullCourse();
    const { id: lectureId, parts: from } = await lectureAt(id, 0);
    await ok(saveLecture(id, 0, { parts: [], title: text("ক") }));
    await ok(saveLecture(id, 0, { title: text("কখ") }));
    expect((await audit(id, "lecture.videoChanged")).map(({ details }) => details)).toEqual([
      { lectureId, from, to: [] },
    ]);
    const changes = (await audit(id, "syllabus.changed")).map(({ details }) => details);
    expect(changes.filter(({ fields }) => fields)).toEqual([
      { fields: [`lecture ${lectureId} title`] },
    ]);
  });
});

describe("the weekly classes", () => {
  it("give every lecture its date, and follow the order", async () => {
    const id = await fullCourse();
    await ok(change("PUT", id, "outline/schedule", { schedule: weekly }));
    const value = await outline(id);
    expect(value.schedule).toEqual(weekly);
    expect(dates(value)).toEqual(["2027-01-02", "2027-01-05", "2027-01-09", "2027-01-12"]);
    expect(lecturesOf(value)[0]?.opensAt).toBe("2027-01-02T13:00:00.000Z");

    const [chapter] = chaptersOf(value);
    const ids = chapter?.lectures.map((lecture) => lecture.id).toReversed();
    await ok(change("PUT", id, "outline/order", { of: "lectures", chapterId: chapter?.id, ids }));
    expect(names(await outline(id))[0]).toBe("ক:321");
    expect(dates(await outline(id))).toEqual(dates(value));

    await ok(change("POST", id, `lectures/${ids?.[0]}/remove`, {}, boss));
    expect(dates(await outline(id))).toEqual(["2027-01-02", "2027-01-05", "2027-01-09"]);
    await ok(change("PUT", id, "outline/schedule", { schedule: null }));
    expect(dates(await outline(id))).toEqual([undefined, undefined, undefined]);
  });

  it("leave a typed time alone until it is given back", async () => {
    const id = await fullCourse();
    await ok(change("PUT", id, "outline/schedule", { schedule: weekly }));
    await ok(saveLecture(id, 1, { opensAt: "2027-01-07T13:00:00Z" }));
    await ok(change("PUT", id, "outline/schedule", { schedule: { ...weekly, days: ["saturday"] } }));
    expect(dates(await outline(id))).toEqual([
      "2027-01-02",
      "2027-01-07",
      "2027-01-16",
      "2027-01-23",
    ]);
    await ok(saveLecture(id, 1, { opensAt: null }));
    expect((await lectureAt(id, 1)).opensAt).toBe("2027-01-09T13:00:00.000Z");
  });

  it.each([
    ["no day", { days: [] }],
    ["a day twice", { days: ["friday", "friday"] }],
    ["a day that does not exist", { startsOn: "2027-02-30" }],
    ["an hour that does not exist", { time: "24:00" }],
    ["a mistyped year", { startsOn: "0227-01-02" }],
  ])("refuse %s", async (_, wrong) => {
    const id = await newCourse();
    const schedule = { ...weekly, ...wrong };
    expect((await change("PUT", id, "outline/schedule", { schedule })).code).toBe("VALIDATION");
  });
});

describe("removing", () => {
  it("takes everything inside along and keeps the rows", async () => {
    const id = await fullCourse();
    const { subjects } = await outline(id);
    const [chapter] = subjects[0]?.chapters ?? [];
    await ok(change("POST", id, `chapters/${chapter?.id}/remove`, {}, boss));
    expect(names(await outline(id))).toEqual(["খ:4"]);
    expect(await audit(id, "syllabus.removed")).toEqual([
      {
        actorId: boss.id,
        details: { part: "chapter", id: chapter?.id, title: text("ক"), chapters: 1, lectures: 3 },
      },
    ]);
    await ok(change("POST", id, `subjects/${subjects[0]?.id}/remove`, {}, boss));
    expect((await outline(id)).subjects.map((one) => one.id)).toEqual([subjects[1]?.id]);

    const kept = await staff.db
      .select({ id: lectures.id })
      .from(lectures)
      .innerJoin(chapters, eq(chapters.id, lectures.chapterId))
      .innerJoin(courseSubjects, eq(courseSubjects.id, chapters.courseSubjectId))
      .where(eq(courseSubjects.courseId, id));
    expect(kept).toHaveLength(4);
    // The same subject can come back, empty.
    await ok(change("POST", id, "subjects", { subjectId: subject["পদার্থবিজ্ঞান ১ম পত্র"] }));
    expect(names(await outline(id))).toEqual([]);
  });

  it("does not happen when someone added a lecture after the question was asked", async () => {
    const id = await fullCourse();
    const { version, subjects } = await outline(id);
    const [chapter] = subjects[0]?.chapters ?? [];
    await ok(
      change("POST", id, "lectures", {
        chapterId: chapter?.id,
        lectures: [{ title: text("5"), parts: [] }],
      }),
    );
    const answer = await change("POST", id, `chapters/${chapter?.id}/remove`, { version }, boss);
    expect(answer.code).toBe("VERSION_CONFLICT");
    expect(names(await outline(id))).toEqual(["ক:1235", "খ:4"]);
  });

  it("and what else needs a permission reads it from the database", async () => {
    const id = await fullCourse();
    const former = await staff.person("subAdmin", "catalog.manageCourses", "catalog.deleteCourses");
    await former.call("GET", "/staff/courses");
    await staff.db.delete(userPermissions).where(eq(userPermissions.userId, former.id));
    const lecture = await lectureAt(id, 0);
    const answers = [
      await change("POST", id, `lectures/${lecture.id}/remove`, {}, former),
      await change("PUT", id, `lectures/${lecture.id}/free`, { version: 1, isFree: true }, former),
      await change("PUT", id, "outline/layout", { layout: 2 }, former),
      await change("POST", id, "subjects", { subjectId: nobody }, former),
      await former.call("GET", `/staff/courses/${id}/class-change?gradeId=${grade.ssc}`),
    ];
    expect(answers.map(({ code }) => code)).toEqual(Array(5).fill("FORBIDDEN"));
  });
});

describe("another class", () => {
  const plan = async (id: string): Promise<ClassChangePlan> => {
    const path = `/staff/courses/${id}/class-change?gradeId=${grade.ssc}`;
    return classChangePlanSchema.parse((await manager.call("GET", path)).data);
  };
  /** As if someone agreed with every suggestion. */
  const agree = ({ version, outlineVersion, subjects }: ClassChangePlan) => ({
    version,
    outlineVersion,
    gradeId: grade.ssc,
    subjects: subjects.map(({ id, suggestion }) => ({ id, replacement: suggestion })),
  });
  const send = (id: string, body: object, by = boss) =>
    by.call("POST", `/staff/courses/${id}/class-change`, body);

  it("is prepared, with a suggestion for each subject", async () => {
    const id = await fullCourse();
    const { subjects, choices } = await plan(id);
    expect(subjects).toMatchObject([
      { chapters: 2, lectures: 4, suggestion: subject["পদার্থবিজ্ঞান"] },
      { chapters: 0, lectures: 0, suggestion: null },
    ]);
    expect(choices.map(({ name }) => name.bn)).toEqual(["পদার্থবিজ্ঞান", "রসায়ন"]);
  });

  it("keeps the chapters of a replaced subject and removes the others", async () => {
    const id = await fullCourse();
    const before = await outline(id);
    const answer = await send(id, agree(await plan(id)));
    expect(answer.data).toEqual({ version: 2, outlineVersion: before.version + 1 });
    const after = await outline(id);
    expect(after.subjects).toEqual([
      { ...before.subjects[0], subjectId: subject["পদার্থবিজ্ঞান"], name: text("পদার্থবিজ্ঞান") },
    ]);
    expect((await details(id)).grade.id).toBe(grade.ssc);
    expect(after.qbClassId).not.toBe(before.qbClassId);
    const [row] = await staff.db
      .select()
      .from(courseOutlines)
      .where(eq(courseOutlines.courseId, id));
    expect(row?.qbClassId).toBe(after.qbClassId);
    expect(await audit(id, "course.classChanged")).toMatchObject([
      { details: { from: grade.hsc, to: grade.ssc, removed: { chapters: 0, lectures: 0 } } },
    ]);
  });

  it("works for a course without a syllabus", async () => {
    const id = await newCourse();
    expect((await send(id, agree(await plan(id)), manager)).data).toEqual({
      version: 2,
      outlineVersion: 0,
    });
    await ok(change("POST", id, "subjects", { subjectId: subject["রসায়ন"] }));
  });

  it("changes nothing when anything is wrong", async () => {
    const id = await fullCourse();
    const good = agree(await plan(id));
    const [first, second] = good.subjects;
    const physics = subject["পদার্থবিজ্ঞান"];
    const wrong: [object, string][] = [
      [{ subjects: [first] }, "SUBJECTS_UNDECIDED"],
      [{ subjects: [first, { id: nobody, replacement: null }] }, "VALIDATION"],
      [{ subjects: [first, { ...second, replacement: physics }] }, "VALIDATION"],
      [
        { subjects: [first, { ...second, replacement: subject["পদার্থবিজ্ঞান ২য় পত্র"] }] },
        "VALIDATION",
      ],
      [{ gradeId: nobody }, "VALIDATION"],
      [{ version: good.version + 1 }, "VERSION_CONFLICT"],
      [{ outlineVersion: good.outlineVersion - 1 }, "VERSION_CONFLICT"],
    ];
    const before = [await details(id), await outline(id)];
    for (const [body, code] of wrong) expect((await send(id, { ...good, ...body })).code).toBe(code);
    // One subject goes away, and this person may not remove anything.
    expect((await send(id, good, manager)).code).toBe("FORBIDDEN");
    expect([await details(id), await outline(id)]).toEqual(before);
  });

  it("changes nothing when the last step fails", async () => {
    const id = await fullCourse();
    const good = agree(await plan(id));
    const before = [await details(id), await outline(id)];
    // The audit log is written last.
    await staff.refuseAudit("course.classChanged", async () => {
      expect((await send(id, good)).code).toBe("INTERNAL");
    });
    expect([await details(id), await outline(id)]).toEqual(before);
    await ok(send(id, good));
  });

  it("and publishing at the same moment: only one of them happens", async () => {
    const id = await fullCourse();
    await complete(id);
    const body = agree(await plan(id));
    const answers = await Promise.all([
      send(id, body),
      manager.call("POST", `/staff/courses/${id}/publish`, { version: body.version }),
    ]);
    expect(answers.filter(({ status }) => status === 200)).toHaveLength(1);
    expect(answers.filter(({ status }) => status === 409)).toHaveLength(1);
    const { status, grade: now } = await details(id);
    expect([status, now.id]).toEqual(
      answers[0].code ? ["published", grade.hsc] : ["draft", grade.ssc],
    );
  });
});
