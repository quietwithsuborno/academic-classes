import {
  mentorAccountsSchema,
  type MentorDraft,
  mentorSubjectsSchema,
  type StaffMentor,
  staffMentorSchema,
  staffMentorsSchema,
} from "@academic-classes/contracts/site";
import { files } from "@academic-classes/db";
import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { mentors, mentorSubjects } from "../src/modules/site-content/schema.js";
import {
  audit,
  boss,
  manager,
  nobody,
  ok,
  staff,
  startCourses,
  teacher,
  text,
  video,
  waitForLock,
} from "./course-app.js";
import type { Person } from "./staff-app.js";
import { picture, upload } from "./upload-app.js";

let editor: Person;
let made = 0;

beforeAll(async () => {
  await startCourses();
  editor = await staff.person("subAdmin", "site.edit");
});

const listSubjects = async () =>
  mentorSubjectsSchema.parse((await editor.call("GET", "/staff/mentor-subjects")).data).subjects;
async function newSubject(name = "পদার্থবিজ্ঞান") {
  const slug = `subject-${++made}`;
  await ok(editor.call("POST", "/staff/mentor-subjects", { slug, name: text(name) }));
  return (await listSubjects()).find((one) => one.slug === slug)?.id ?? "";
}
async function newMentor(more: object = {}): Promise<StaffMentor> {
  const { data } = await editor.call("POST", "/staff/mentors", {
    slug: `mentor-${++made}`,
    name: text("রহিম"),
    university: text("বুয়েট"),
    subjectId: await newSubject(),
    ...more,
  });
  return staffMentorSchema.parse(data);
}
const read = async (id: string) =>
  staffMentorSchema.parse((await editor.call("GET", `/staff/mentors/${id}`)).data);
/** Saves these fields on top of what the page shows. */
async function save(id: string, fields: object, by = editor) {
  const { live, draft, draftVersion } = await read(id);
  const value = { ...(draft ?? live), ...fields };
  return by.call("PUT", `/staff/mentors/${id}`, { draftVersion, value });
}
async function press(id: string, button: "apply" | "reset") {
  const { version, draftVersion } = await read(id);
  return editor.call("POST", `/staff/mentors/${id}/${button}`, { version, draftVersion });
}
const photo = async (by = editor) =>
  (await upload(await picture(300, 300).jpeg().toBuffer(), "mentorPhoto", by)).id;
const fileStatus = async (id: string) => {
  const [file] = await staff.db.select().from(files).where(eq(files.id, id));
  return file?.status;
};
const onSite = async (slug: string) => {
  const response = await fetch(`${staff.url}/api/v1/mentors/${slug}`);
  return response.ok ? ((await response.json()) as { name: object }) : response.status;
};

describe("a mentor", () => {
  it("starts hidden, and is on the site after someone puts it there", async () => {
    const { id, slug, live, version } = await newMentor();
    expect(live.isHidden).toBe(true);
    expect(version).toBe(1);

    const fields: Partial<MentorDraft> = {
      name: { bn: "করিম", en: "Karim" },
      photoFileId: await photo(),
      teachingSince: 2018,
      bio: text("পরিচিতি"),
      facebookUrl: "https://facebook.com/karim",
      education: [text("ক"), text("খ")],
      experience: [text("গ")],
      isHidden: false,
    };
    await ok(save(id, { ...fields, introVideo: `https://youtu.be/${video}` }));
    expect(await read(id)).toMatchObject({ live, version: 1, draft: { ...fields, introVideo: video } });
    expect(await onSite(slug)).toBe(404);

    await ok(press(id, "apply"));
    const now = await read(id);
    expect(now).toMatchObject({ live: fields, version: 2, draft: null, draftVersion: 2 });
    expect(now.photo).toMatchObject({ id: fields.photoFileId, width: 300, height: 300 });
    expect(await onSite(slug)).toMatchObject({
      name: fields.name,
      introVideoId: video,
      education: fields.education,
      experience: fields.experience,
    });
    expect((await audit(id, "mentor.changed")).at(-1)).toEqual({
      actorId: editor.id,
      details: { from: live, to: now.live },
    });
  });

  it("needs its photo and its words to be on the site, but not to be saved", async () => {
    const { id } = await newMentor();
    await ok(save(id, { name: text(""), education: [text("")] }));
    expect(await press(id, "apply")).toMatchObject({
      code: "VALIDATION",
      fields: ["name.bn", "education.0.bn"],
    });
    await ok(save(id, { name: text("ক"), education: [], isHidden: false }));
    expect(await press(id, "apply")).toMatchObject({ code: "VALIDATION", fields: ["photoFileId"] });
    expect(await read(id)).toMatchObject({ version: 1, live: { isHidden: true } });
  });

  it("does not take a value that can never be right", async () => {
    const { id } = await newMentor();
    for (const wrong of [
      { facebookUrl: "javascript:alert(1)" },
      { youtubeUrl: "http://youtube.com/x" },
      { teachingSince: new Date().getUTCFullYear() + 2 },
      { introVideo: "https://example.com/video" },
      { position: 1 },
      { version: 5 },
      { slug: "other" },
    ]) {
      expect((await save(id, wrong)).code, JSON.stringify(wrong)).toBe("VALIDATION");
    }
    const slug = (await read(id)).slug;
    const again = { slug, name: text("ক"), university: text("খ"), subjectId: await newSubject() };
    expect((await editor.call("POST", "/staff/mentors", again)).code).toBe("SLUG_TAKEN");
    expect(
      await editor.call("POST", "/staff/mentors", { ...again, slug: "x", subjectId: nobody }),
    ).toMatchObject({ code: "VALIDATION", fields: ["subjectId"] });
    expect((await editor.call("POST", "/staff/mentors", { ...again, isHidden: false })).code).toBe(
      "VALIDATION",
    );
    expect((await editor.call("GET", `/staff/mentors/${nobody}`)).code).toBe("NOT_FOUND");
  });

  it("refuses an old page, also after a reset", async () => {
    const { id, live } = await newMentor();
    const put = (draftVersion: number, bn: string) =>
      editor.call("PUT", `/staff/mentors/${id}`, { draftVersion, value: { ...live, name: text(bn) } });
    const both = await Promise.all([put(0, "ক"), put(0, "খ")]);
    expect(both.map(({ code }) => code ?? "ok").sort()).toEqual(["VERSION_CONFLICT", "ok"]);
    const apply = (version: number, draftVersion: number) =>
      editor.call("POST", `/staff/mentors/${id}/apply`, { version, draftVersion });
    expect((await apply(1, 0)).code).toBe("VERSION_CONFLICT");
    expect((await apply(2, 1)).code).toBe("VERSION_CONFLICT");
    await ok(press(id, "reset"));
    expect(await read(id)).toMatchObject({ live, draft: null, draftVersion: 2, version: 1 });
    expect((await put(1, "পুরোনো")).code).toBe("VERSION_CONFLICT");
  });

  it("has nothing waiting when the text is the same as on the site again", async () => {
    const { id, live } = await newMentor();
    await ok(save(id, { name: text("অন্য") }));
    await ok(save(id, live));
    expect(await read(id)).toMatchObject({ draft: null, draftVersion: 2 });
    await ok(save(id, live));
    expect((await read(id)).draftVersion).toBe(2);
  });

  it("keeps the photo on the site until another one takes its place", async () => {
    const { id } = await newMentor();
    const [first, second, third] = [await photo(), await photo(), await photo()];
    await ok(save(id, { photoFileId: first }));
    await ok(press(id, "apply"));
    await ok(save(id, { photoFileId: second }));
    await ok(save(id, { photoFileId: third }));
    expect(await Promise.all([first, second, third].map(fileStatus))).toEqual([
      "used",
      "deleting",
      "used",
    ]);
    await ok(press(id, "reset"));
    expect(await Promise.all([first, third].map(fileStatus))).toEqual(["used", "deleting"]);

    const last = await photo();
    await ok(save(id, { photoFileId: last }));
    await ok(press(id, "apply"));
    expect(await Promise.all([first, last].map(fileStatus))).toEqual(["deleting", "used"]);

    // Someone else's upload, one for another purpose, and one that has a place already.
    const banner = await upload(undefined, "banner", editor);
    const other = await newMentor();
    for (const photoFileId of [await photo(boss), banner.id, last]) {
      expect(await save(other.id, { photoFileId })).toMatchObject({ fields: ["value.photoFileId"] });
    }
  });

  it("can be linked to one Teacher's account, and to nobody else's", async () => {
    const { teachers } = mentorAccountsSchema.parse(
      (await editor.call("GET", "/staff/mentor-accounts")).data,
    );
    expect(teachers.map(({ id }) => id)).toEqual([teacher.id]);

    const [first, second] = [await newMentor(), await newMentor()];
    await ok(save(first.id, { teacherUserId: manager.id }));
    expect(await press(first.id, "apply")).toMatchObject({ fields: ["teacherUserId"] });
    await ok(save(first.id, { teacherUserId: teacher.id }));
    await ok(press(first.id, "apply"));
    await ok(save(second.id, { teacherUserId: teacher.id }));
    expect((await press(second.id, "apply")).code).toBe("IN_USE");
  });

  it("goes to the site together with its audit entry or not at all", async () => {
    const { id, live } = await newMentor();
    await ok(save(id, { name: text("নতুন"), education: [text("ক")] }));
    await staff.refuseAudit("mentor.changed", async () => {
      expect((await press(id, "apply")).code).toBe("INTERNAL");
    });
    expect(await read(id)).toMatchObject({ live, version: 1, draftVersion: 1 });
  });
});

describe("the order of mentors and subjects", () => {
  it("names all of them, and is the order of the site", async () => {
    await newMentor();
    await newMentor();
    for (const [path, idsOf] of [
      [
        "/staff/mentors",
        async () =>
          staffMentorsSchema
            .parse((await editor.call("GET", "/staff/mentors")).data)
            .mentors.map(({ id }) => id),
      ],
      ["/staff/mentor-subjects", async () => (await listSubjects()).map(({ id }) => id)],
    ] as const) {
      const ids = await idsOf();
      const next = [...ids].reverse();
      const order = (list: string[]) => editor.call("PUT", `${path}/order`, { ids: list });
      await ok(order(next));
      expect(await idsOf()).toEqual(next);
      expect((await order(next.slice(1))).code).toBe("VERSION_CONFLICT");
      expect((await order([...next.slice(1), nobody])).code).toBe("VERSION_CONFLICT");
      expect((await order([...next, next[0] ?? ""])).code).toBe("VALIDATION");
      expect(await idsOf()).toEqual(next);
    }
  });
});

describe("a subject", () => {
  const remove = (id: string) => editor.call("DELETE", `/staff/mentor-subjects/${id}`);

  it("can only go when no mentor has it, not even a hidden one", async () => {
    const subjectId = await newSubject();
    const { id } = await newMentor({ subjectId });
    expect((await listSubjects()).find((one) => one.id === subjectId)?.mentors).toBe(1);
    expect((await remove(subjectId)).code).toBe("IN_USE");

    // One that only waits does not hold it. The mentor then has to get another one.
    const other = await newSubject();
    await ok(save(id, { subjectId: other }));
    await ok(remove(other));
    expect((await remove(other)).code).toBe("NOT_FOUND");
    expect(await press(id, "apply")).toMatchObject({ code: "VALIDATION", fields: ["subjectId"] });
  });

  it("stays when someone gives it to a mentor at that moment", async () => {
    const subjectId = await newSubject();
    const { id } = await newMentor();
    await ok(save(id, { subjectId }));
    const { version, draftVersion } = await read(id);
    let removing: ReturnType<typeof remove> | undefined;
    await staff.db.transaction(async (tx) => {
      await tx.select().from(mentorSubjects).where(eq(mentorSubjects.id, subjectId)).for("key share");
      removing = remove(subjectId);
      await waitForLock();
      await tx.update(mentors).set({ mentorSubjectId: subjectId }).where(eq(mentors.id, id));
    });
    expect((await removing)?.code).toBe("IN_USE");
    await ok(editor.call("POST", `/staff/mentors/${id}/apply`, { version, draftVersion }));
  });

  it("has an address of its own", async () => {
    const [first] = await listSubjects();
    const body = { slug: first?.slug, name: text("ক") };
    expect((await editor.call("POST", "/staff/mentor-subjects", body)).code).toBe("SLUG_TAKEN");
  });
});

describe("who may change mentors", () => {
  it("is only someone with site.edit", async () => {
    const { id } = await newMentor();
    const requests: [string, string][] = [
      ["GET", "/staff/mentor-accounts"],
      ["POST", "/staff/mentors"],
      ["PUT", "/staff/mentors/order"],
      ["GET", `/staff/mentors/${id}`],
      ["PUT", `/staff/mentors/${id}`],
      ["POST", `/staff/mentors/${id}/apply`],
      ["POST", `/staff/mentors/${id}/reset`],
      ["GET", "/staff/mentor-subjects"],
      ["POST", "/staff/mentor-subjects"],
      ["PUT", "/staff/mentor-subjects/order"],
      ["DELETE", `/staff/mentor-subjects/${nobody}`],
    ];
    for (const [method, path] of requests) {
      const body = method === "GET" ? undefined : {};
      for (const person of [manager, teacher])
        expect((await person.call(method, path, body)).code, `${method} ${path}`).toBe("FORBIDDEN");
      const visitor = await fetch(`${staff.url}/api/v1${path}`, { method });
      expect([401, 403], `${method} ${path}`).toContain(visitor.status);
    }
    // The list itself is also for who picks mentors for a course.
    await ok(manager.call("GET", "/staff/mentors"));
    expect((await teacher.call("GET", "/staff/mentors")).code).toBe("FORBIDDEN");
  });

  it("is checked again in the change itself, when the role is just gone", async () => {
    const { id } = await newMentor();
    const leaving = await staff.person("subAdmin", "site.edit");
    await ok(leaving.call("GET", `/staff/mentors/${id}`));
    // The cache still says yes.
    await staff.setRole(leaving.id, null);
    expect((await save(id, { name: text("ক") }, leaving)).code).toBe("FORBIDDEN");
    expect((await read(id)).draft).toBeNull();
  });
});
