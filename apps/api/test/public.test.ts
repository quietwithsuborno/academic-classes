import { errorResponseSchema } from "@academic-classes/contracts/errors";
import {
  courseTotalsSchema,
  publicCourseDetailsSchema,
  publicCoursesSchema,
  publicGradesSchema,
  publicMentorDetailsSchema,
  publicMentorsSchema,
  publicPolicySchema,
  publicSiteSchema,
  publicSyllabusSchema,
} from "@academic-classes/contracts/public";
import { staffMentorsSchema } from "@academic-classes/contracts/site";
import { type FilePurpose, files } from "@academic-classes/db";
import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import type { z } from "zod";
import { buildOpenApi } from "../src/http/openapi.js";
import { courseMentors, courses, grades } from "../src/modules/catalog/schema.js";
import {
  banners,
  drafts,
  faqs,
  mentorDrafts,
  mentorLines,
  mentors,
  mentorSubjects,
  policies,
  settings,
} from "../src/modules/site-content/schema.js";
import {
  assign,
  boss,
  change,
  complete,
  details,
  fullCourse,
  lectureAt,
  lecturesOf,
  manager,
  move,
  newCourse,
  nobody,
  ok,
  otherVideo,
  outline,
  press,
  saveContent,
  saveLecture,
  saveListing,
  saveOutline,
  staff,
  startCourses,
  teacher,
  text,
  video,
  weekly,
} from "./course-app.js";
import type { Person } from "./staff-app.js";

/** Stands in everything that nobody outside may see, so one search finds any of it. */
const secret = "গোপন";
const paidVideo = "PAIDvideo01";
const waitingVideo = "WAITvideo01";

let student: Person;
/** On the site, with changes that wait. Lecture 1 is free, lecture 2 has the paid video. */
let live: string;
let archived: string;
let draft: string;
let shownMentor: string;

/** As a visitor who never logged in. */
const get = (path: string) => fetch(`${staff.url}/api/v1${path}`);
async function read<T extends z.ZodType>(schema: T, path: string): Promise<z.infer<T>> {
  const answer = await get(path);
  expect(answer.status, path).toBe(200);
  // Strict: a field that is not in the contract would show up here.
  return schema.parse(await answer.json());
}
async function refusal(path: string) {
  const answer = await get(path);
  return [answer.status, errorResponseSchema.parse(await answer.json()).error.code];
}

const putOnSite = async (id: string) =>
  expect(await press(id, "apply")).toMatchObject({ status: 204 });

let images = 0;
async function image(purpose: FilePurpose) {
  const [row] = await staff.db
    .insert(files)
    .values({
      purpose,
      objectKey: `public/test-${++images}.webp`,
      contentType: "image/webp",
      byteSize: 10,
      width: 160,
      height: 90,
      status: "used",
      readyAt: new Date(),
      uploadedBy: boss.id,
    })
    .returning({ id: files.id });
  return row?.id ?? "";
}
async function mentor(slug: string, mentorSubjectId: string, position: number, more: object = {}) {
  const [row] = await staff.db
    .insert(mentors)
    .values({
      slug,
      mentorSubjectId,
      position,
      name: text(slug),
      university: text("বুয়েট"),
      photoFileId: await image("mentorPhoto"),
      isHidden: false,
      ...more,
    })
    .returning({ id: mentors.id });
  return row?.id ?? "";
}

beforeAll(async () => {
  await startCourses();
  student = await staff.person();

  // ---------- Mentors ----------
  const [subject] = await staff.db
    .insert(mentorSubjects)
    .values({ slug: "physics", name: text("পদার্থবিজ্ঞান") })
    .returning();
  const subjectId = subject?.id ?? "";
  const second = await mentor("second", subjectId, 2);
  shownMentor = await mentor("first", subjectId, 1, {
    bio: text("পরিচিতি"),
    teachingSince: 2018,
    teacherUserId: teacher.id,
  });
  const hiddenMentor = await mentor("hidden", subjectId, 0, { isHidden: true, name: text(secret) });
  await staff.db.insert(mentorLines).values([
    { mentorId: shownMentor, kind: "education", position: 1, text: text("খ") },
    { mentorId: shownMentor, kind: "education", position: 0, text: text("ক") },
    { mentorId: shownMentor, kind: "experience", position: 0, text: text("গ") },
  ]);
  await staff.db
    .insert(mentorDrafts)
    .values({ mentorId: shownMentor, value: { name: text(secret) }, updatedBy: boss.id });

  // ---------- Courses ----------
  live = await fullCourse();
  await ok(saveLecture(live, 1, { parts: [{ video: paidVideo, durationSeconds: 90 }] }));
  await ok(saveLecture(live, 2, { title: text(secret) }));
  const removed = await lectureAt(live, 2);
  await ok(change("POST", live, `lectures/${removed.id}/remove`, {}, boss));
  const free = await lectureAt(live, 0);
  await ok(
    manager.call("PUT", `/staff/courses/${live}/lectures/${free.id}/free`, {
      version: free.version,
      isFree: true,
    }),
  );
  await complete(live);
  await staff.db.insert(courseMentors).values([
    { courseId: live, position: 0, mentorId: second },
    { courseId: live, position: 1, mentorId: shownMentor },
    { courseId: live, position: 2, mentorId: hiddenMentor },
  ]);
  await move(live, "publish");
  await assign(live);
  await ok(saveContent(live, { description: text(secret), features: [text(secret)] }));
  await ok(saveListing(live, { title: text(secret), priceTaka: 777_777, slug: "waiting-address" }));
  await ok(
    saveOutline(live, ({ subjects }) => {
      const [lecture] = subjects[0]?.chapters[0]?.lectures ?? [];
      if (!lecture) throw new Error("No lecture");
      lecture.title = text(secret);
      lecture.parts = [{ video: waitingVideo, durationSeconds: 60 }];
    }),
  );

  const other = async () => {
    const id = await newCourse();
    await ok(saveContent(id, { description: text("ক") }));
    await complete(id);
    await staff.db.update(courses).set({ title: text(secret) }).where(eq(courses.id, id));
    return id;
  };
  draft = await other();
  archived = await other();
  await move(archived, "publish");
  await move(archived, "archive");

  await staff.db.insert(grades).values({
    slug: "hidden",
    name: text(secret),
    description: text(secret),
    institution: "school",
    hasGroups: false,
    qbClassId: nobody,
    isHidden: true,
  });

  // ---------- The site's own text ----------
  const banner = async (alt: string, position: number, more: object = {}) => ({
    placement: "home" as const,
    fileId: await image("banner"),
    alt,
    position,
    ...more,
  });
  const hour = 3_600_000;
  await staff.db.insert(banners).values([
    await banner("পরের", 2, { endsAt: new Date(Date.now() + hour) }),
    await banner("আগের", 1, { href: "/courses" }),
    await banner(secret, 3, { isHidden: true }),
    await banner(secret, 4, { endsAt: new Date(Date.now() - hour) }),
  ]);
  await staff.db.insert(banners).values(await banner("", 5, { courseId: live, alt: null }));
  await staff.db.insert(faqs).values([
    { question: text("২"), answer: text("খ"), position: 2 },
    { question: text("১"), answer: text("ক"), position: 1 },
  ]);
  const content = { summary: [text("সংক্ষেপে")], sections: [] };
  await staff.db.insert(policies).values([
    { key: "privacy", isPublished: true, content },
    { key: "refund", isPublished: false, content: { ...content, summary: [text(secret)] } },
  ]);
  const hero = { eyebrow: null, title: text("শিরোনাম"), highlight: null, subtitle: null };
  await staff.db.insert(settings).values({ key: "hero", value: hero });
  for (const key of ["home", "faqs", "policies", "contact", "display"] as const)
    await staff.db.insert(drafts).values({ key, value: { a: secret }, updatedBy: boss.id });
});

describe("what a visitor gets", () => {
  it("has every course on the site, with its class, image and mentors", async () => {
    const { courses: all } = await read(publicCoursesSchema, "/courses");
    const { slug } = await details(live);
    expect(all).toEqual([
      {
        id: live,
        slug,
        title: text("কোর্স"),
        grade: { slug: "hsc", name: text("hsc") },
        priceTaka: 0,
        image: { url: expect.stringMatching(/^http.*\/test\//), width: 16, height: 9 },
        mentorIds: [expect.any(String), shownMentor, expect.any(String)],
      },
    ]);

    const course = await read(publicCourseDetailsSchema, `/courses/${slug}`);
    expect(course).toMatchObject({ ...all[0], description: text("ক"), features: [], faqs: [] });
  });

  it("puts the Admin's order first and then the newest course", async () => {
    const more: string[] = [];
    for (let made = 0; made < 3; made++) {
      const id = await newCourse();
      await complete(id);
      await move(id, "publish");
      more.push(id);
    }
    const [oldest = "", , newest = ""] = more;
    await staff.db.update(courses).set({ position: 0 }).where(eq(courses.id, oldest));
    const { courses: all } = await read(publicCoursesSchema, "/courses");
    expect(all.map(({ id }) => id)).toEqual([oldest, newest, more[1], live]);
    for (const id of more) await move(id, "archive");
    expect((await read(publicCoursesSchema, "/courses")).courses).toHaveLength(1);
  });

  it("has the syllabus with lengths, but without a word about which video it is", async () => {
    const { slug } = await details(live);
    const syllabus = await read(publicSyllabusSchema, `/courses/${slug}/syllabus`);
    expect(syllabus.layout).toBe(1);
    expect(syllabus.subjects.map(({ name, chapters }) => [name.bn, chapters.length])).toEqual([
      ["পদার্থবিজ্ঞান ১ম পত্র", 2],
      ["পদার্থবিজ্ঞান ২য় পত্র", 0],
    ]);
    const lectures = syllabus.subjects[0]?.chapters.flatMap((chapter) => chapter.lectures);
    expect(
      lectures?.map(({ title, isFree, parts, durationSeconds, opensAt }) => [
        title.bn,
        isFree,
        parts,
        durationSeconds,
        opensAt,
      ]),
    ).toEqual([
      ["1", true, 2, 120, null],
      ["2", false, 1, 90, null],
      ["4", false, 0, null, null],
    ]);
  });

  it("counts the lectures of the courses on the site", async () => {
    const { courses: totals } = await read(courseTotalsSchema, "/course-totals");
    expect(totals).toEqual([{ courseId: live, layout: 1, lectures: 3 }]);
  });

  it("shows the dates only while the course opens by date", async () => {
    const id = await fullCourse();
    await ok(change("PUT", id, "outline/layout", { layout: 3 }));
    await ok(change("PUT", id, "outline/schedule", { schedule: weekly }));
    await complete(id);
    await move(id, "publish");
    const { slug } = await details(id);
    const opens = async () => {
      const { subjects } = await read(publicSyllabusSchema, `/courses/${slug}/syllabus`);
      return subjects[0]?.chapters[0]?.lectures[0]?.opensAt;
    };
    expect(await opens()).toBe("2027-01-02T13:00:00.000Z");
    await ok(saveOutline(id, (value) => void (value.layout = 1)));
    await putOnSite(id);
    expect(await opens()).toBeNull();
    await move(id, "archive");
  });

  it("has the classes, mentors, banners and texts that are not hidden, in order", async () => {
    const { grades: all } = await read(publicGradesSchema, "/grades");
    expect(all.map(({ slug }) => slug).sort()).toEqual(["hsc", "ssc"]);

    const { mentors: people } = await read(publicMentorsSchema, "/mentors");
    expect(people.map(({ slug }) => slug)).toEqual(["first", "second"]);
    expect(await read(publicMentorDetailsSchema, "/mentors/first")).toEqual({
      ...people[0],
      bio: text("পরিচিতি"),
      teachingSince: 2018,
      introVideoId: null,
      facebookUrl: null,
      youtubeUrl: null,
      education: [text("ক"), text("খ")],
      experience: [text("গ")],
    });

    const site = await read(publicSiteSchema, "/site");
    expect(site.hero?.title).toEqual(text("শিরোনাম"));
    expect(site.faqs.map(({ question }) => question.bn)).toEqual(["১", "২"]);
    expect(site.banners.map(({ alt, href, courseId }) => [alt, href, courseId])).toEqual([
      ["আগের", "/courses", null],
      ["পরের", null, null],
      [null, null, live],
    ]);

    expect((await read(publicPolicySchema, "/policies/privacy")).summary).toEqual([
      text("সংক্ষেপে"),
    ]);
  });

  it("finds a course at every address it had, and names the one of today", async () => {
    const { slug: old } = await details(live);
    await ok(saveListing(live, { title: text("কোর্স"), priceTaka: 0, slug: "new-address" }));
    // Only the address: the rest of what waits is not for the site.
    await ok(saveContent(live, { description: text("ক"), features: [] }));
    await ok(saveOutline(live, ({ subjects }) => {
      const [lecture] = subjects[0]?.chapters[0]?.lectures ?? [];
      if (!lecture) throw new Error("No lecture");
      lecture.title = text("1");
      lecture.parts = [video, otherVideo].map((id) => ({ video: id, durationSeconds: 60 }));
    }));
    await putOnSite(live);
    for (const slug of [old, "new-address"]) {
      expect((await read(publicCourseDetailsSchema, `/courses/${slug}`)).slug).toBe("new-address");
      const { subjects } = await read(publicSyllabusSchema, `/courses/${slug}/syllabus`);
      expect(subjects).toHaveLength(2);
    }
    // Something waits again, for the search below.
    await ok(saveListing(live, { title: text(secret), slug: "waiting-address" }));
    await ok(saveContent(live, { description: text(secret) }));
    await ok(saveOutline(live, ({ subjects }) => {
      const [lecture] = subjects[0]?.chapters[0]?.lectures ?? [];
      if (!lecture) throw new Error("No lecture");
      lecture.title = text(secret);
      lecture.parts = [{ video: waitingVideo, durationSeconds: 60 }];
    }));
  });
});

describe("what a visitor does not get", () => {
  it("answers the same for a course that is not on the site and one that never was", async () => {
    const slugs = await Promise.all(
      [draft, archived].map(async (id) => (await details(id)).slug ?? ""),
    );
    for (const slug of [...slugs, "waiting-address", "never-there"]) {
      expect(await refusal(`/courses/${slug}`), slug).toEqual([404, "NOT_FOUND"]);
      expect(await refusal(`/courses/${slug}/syllabus`), slug).toEqual([404, "NOT_FOUND"]);
    }
    expect(await refusal("/mentors/hidden")).toEqual([404, "NOT_FOUND"]);
    expect(await refusal("/policies/refund")).toEqual([404, "NOT_FOUND"]);
    expect(await refusal("/policies/other")).toEqual([400, "VALIDATION"]);
  });

  it("finds no draft, no video and nobody of the staff in any public answer", async () => {
    // Read from the API itself, so a public route that is added later has to be looked at here.
    const paths = Object.entries(buildOpenApi(staff.app).paths)
      .filter(([path, { get }]) => get && !/\/(auth|health)\b/.test(path))
      .map(([path]) => path.replace("/api/v1", ""));
    const answers = await Promise.all(paths.map((path) => get(path.replace(/{\w+}/g, "x"))));
    const routes = paths.filter((_, index) => answers[index]?.status !== 401).sort();
    const { slug } = await details(live);
    const asked: Record<string, string[]> = {
      "/course-totals": ["/course-totals"],
      "/courses": ["/courses"],
      "/courses/{slug}": [`/courses/${slug}`],
      "/courses/{slug}/syllabus": [`/courses/${slug}/syllabus`],
      "/grades": ["/grades"],
      "/mentors": ["/mentors"],
      "/mentors/{slug}": ["/mentors/first", "/mentors/second"],
      "/policies/{key}": ["/policies/privacy"],
      "/site": ["/site"],
    };
    expect(routes).toEqual(Object.keys(asked));

    const people = [boss, manager, teacher].flatMap(({ id, email }) => [id, email]);
    const videos = [video, otherVideo, paidVideo, waitingVideo];
    const forbidden = [secret, "777777", "waiting-address", draft, archived, ...people, ...videos];
    for (const path of Object.values(asked).flat()) {
      const answer = await get(path);
      expect(answer.status, path).toBe(200);
      const body = await answer.text();
      expect(
        forbidden.filter((word) => body.includes(word)),
        path,
      ).toEqual([]);
    }
  });
});

describe("the video of a lecture", () => {
  const videoOf = (id: string, by = student) => by.call("GET", `/lectures/${id}/video`);

  it("is only for people who logged in, and only when the lecture is free", async () => {
    const [free, paid] = lecturesOf(await outline(live));
    const id = free?.id ?? "";
    expect(await refusal(`/lectures/${id}/video`)).toEqual([401, "UNAUTHENTICATED"]);
    // What is on the site, not the video that waits.
    expect(await videoOf(id)).toEqual({ status: 200, data: { videoIds: [video, otherVideo] } });

    const locked = await videoOf(paid?.id ?? "");
    expect(locked).toMatchObject({ status: 403, code: "LECTURE_LOCKED" });
    expect(JSON.stringify(locked.data)).not.toContain(paidVideo);
  });

  it("opens before its date", async () => {
    const id = await fullCourse();
    await ok(change("PUT", id, "outline/layout", { layout: 3 }));
    await ok(change("PUT", id, "outline/schedule", { schedule: { ...weekly, startsOn: "2090-01-01" } }));
    const { id: lectureId, version } = await lectureAt(id, 0);
    const path = `/staff/courses/${id}/lectures/${lectureId}/free`;
    await ok(manager.call("PUT", path, { version, isFree: true }));
    expect(await videoOf(lectureId)).toMatchObject({ status: 404 });
    await complete(id);
    await move(id, "publish");
    expect(await videoOf(lectureId)).toMatchObject({ status: 200 });

    // Gone together with the course, and with the lecture.
    await ok(change("POST", id, `lectures/${lectureId}/remove`, {}, boss));
    expect(await videoOf(lectureId)).toMatchObject({ status: 404, code: "NOT_FOUND" });
  });

  it("does not exist for a draft, an archived course or an unknown id", async () => {
    const id = await fullCourse();
    const { id: lectureId } = await lectureAt(id, 0);
    expect(await videoOf(lectureId)).toMatchObject({ status: 404, code: "NOT_FOUND" });
    await complete(id);
    await move(id, "publish");
    expect(await videoOf(lectureId)).toMatchObject({ status: 403 });
    await move(id, "archive");
    expect(await videoOf(lectureId)).toMatchObject({ status: 404, code: "NOT_FOUND" });
    expect(await videoOf(nobody)).toMatchObject({ status: 404, code: "NOT_FOUND" });
  });

  it("can be asked for 60 times a minute", async () => {
    const eager = await staff.person();
    const { id } = await lectureAt(live, 0);
    const answers = await Promise.all(Array.from({ length: 61 }, () => videoOf(id, eager)));
    expect(answers.filter(({ status }) => status === 200)).toHaveLength(60);
    expect(answers.filter(({ code }) => code === "RATE_LIMITED")).toHaveLength(1);
    // Someone else can still watch.
    expect(await videoOf(id)).toMatchObject({ status: 200 });
  });
});

describe("the mentors staff can pick", () => {
  it("has everyone in the Admin's order, and says who is hidden and who has an account", async () => {
    const { data } = await manager.call("GET", "/staff/mentors");
    const { mentors: all } = staffMentorsSchema.parse(data);
    expect(all.map((mentor) => [mentor.name.bn, mentor.isHidden, mentor.teacherUserId])).toEqual([
      [secret, true, null],
      ["first", false, teacher.id],
      ["second", false, null],
    ]);
    expect(all[1]).toMatchObject({ id: shownMentor, subject: text("পদার্থবিজ্ঞান"), photo: { width: 160 } });
  });

  it("is not for students, Teachers or visitors", async () => {
    expect((await get("/staff/mentors")).status).toBe(401);
    expect((await student.call("GET", "/staff/mentors")).status).toBe(403);
    expect((await teacher.call("GET", "/staff/mentors")).status).toBe(403);
  });
});
