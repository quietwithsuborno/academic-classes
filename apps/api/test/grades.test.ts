import { type GradeList, gradeListSchema } from "@academic-classes/contracts/catalog";
import { newQbItemSchema, qbClassListSchema } from "@academic-classes/contracts/question-bank";
import { auditLog } from "@academic-classes/db";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { type Person, startStaffApp } from "./staff-app.js";

let staff: Awaited<ReturnType<typeof startStaffApp>>;
let boss: Person;

beforeAll(async () => {
  staff = await startStaffApp();
  boss = await staff.person("superAdmin");
});
afterAll(() => staff?.close());

const nobody = "00000000-0000-7000-8000-000000000000";
let made = 0;
const text = (bn: string) => ({ bn });
const audit = async (id: string) => {
  const rows = await staff.db
    .select()
    .from(auditLog)
    .where(eq(auditLog.targetId, id))
    .orderBy(auditLog.id);
  return rows.map(({ action, details }) => [action, details]);
};

async function newClass(name = text(`ক্লাস ${++made}`)) {
  const answer = await boss.call("POST", "/staff/qb/classes", { name });
  expect(answer.status).toBe(200);
  return newQbItemSchema.parse(answer.data).id;
}
const classes = async () =>
  qbClassListSchema.parse((await boss.call("GET", "/staff/qb/classes")).data).classes;

describe("Question Bank classes and subjects", () => {
  it("are added, renamed and archived, and stay in the list", async () => {
    const id = await newClass(text("এসএসসি"));
    const add = (name: string, classId = id) =>
      boss.call("POST", "/staff/qb/subjects", { classId, name: text(name) });
    const math = newQbItemSchema.parse((await add("গণিত")).data).id;
    const physics = newQbItemSchema.parse((await add("পদার্থবিজ্ঞান")).data).id;
    const name = { bn: "উচ্চতর গণিত", en: "Higher Math" };
    expect((await boss.call("PUT", `/staff/qb/subjects/${math}`, { name })).status).toBe(204);
    expect((await boss.call("POST", `/staff/qb/subjects/${physics}/archive`)).status).toBe(204);
    expect((await boss.call("POST", `/staff/qb/subjects/${physics}/archive`)).status).toBe(204);

    expect((await classes()).find((one) => one.id === id)).toEqual({
      id,
      name: text("এসএসসি"),
      archived: false,
      subjects: [
        { id: math, name, archived: false },
        { id: physics, name: text("পদার্থবিজ্ঞান"), archived: true },
      ],
    });
    expect(await audit(math)).toEqual([
      ["qb.subjectChanged", { classId: id, from: null, to: text("গণিত") }],
      ["qb.subjectChanged", { from: text("গণিত"), to: name }],
    ]);
    expect(await audit(physics)).toHaveLength(2);

    await boss.call("POST", `/staff/qb/classes/${id}/archive`);
    expect((await add("রসায়ন")).code).toBe("NOT_FOUND");
  });

  it("refuses a name that is in use, and an id that does not exist", async () => {
    const id = await newClass(text("এইচএসসি"));
    const other = await newClass();
    const name = text("এইচএসসি");
    expect((await boss.call("POST", "/staff/qb/classes", { name })).code).toBe("NAME_TAKEN");
    expect((await boss.call("PUT", `/staff/qb/classes/${other}`, { name })).code).toBe("NAME_TAKEN");
    expect((await boss.call("PUT", `/staff/qb/classes/${nobody}`, { name })).code).toBe("NOT_FOUND");
    expect((await boss.call("PUT", `/staff/qb/subjects/${id}`, { name })).code).toBe("NOT_FOUND");
  });
});

describe("the order of subjects", () => {
  const setOrder = (classId: string, ids: string[], by = boss) =>
    by.call("PUT", "/staff/qb/subjects/order", { classId, ids });
  async function threeSubjects() {
    const classId = await newClass();
    const ids: string[] = [];
    for (const name of ["ক", "খ", "গ"]) {
      const body = { classId, name: text(name) };
      ids.push(newQbItemSchema.parse((await boss.call("POST", "/staff/qb/subjects", body)).data).id);
    }
    return { classId, ids };
  }
  const saved = async (classId: string) =>
    (await classes()).find(({ id }) => id === classId)?.subjects.map(({ id }) => id);

  it("changes, and is written down", async () => {
    const { classId, ids } = await threeSubjects();
    const next = [...ids].reverse();
    expect((await setOrder(classId, next)).status).toBe(204);
    expect(await saved(classId)).toEqual(next);
    expect((await audit(classId)).at(-1)).toEqual(["qb.classChanged", { subjectOrder: next }]);
  });

  it("has to name every subject of that class and nothing else", async () => {
    const { classId, ids } = await threeSubjects();
    const other = await threeSubjects();
    const [first = "", second = "", third = ""] = ids;
    for (const wrong of [[first, second], [...ids, nobody], [first, second, other.ids[0] ?? ""]]) {
      expect((await setOrder(classId, wrong)).code).toBe("VERSION_CONFLICT");
    }
    expect((await setOrder(classId, [first, first, second])).code).toBe("VALIDATION");
    expect((await setOrder(nobody, ids)).code).toBe("NOT_FOUND");
    expect(await saved(classId)).toEqual([first, second, third]);
  });

  it("is only for people with qb.topics", async () => {
    const { classId, ids } = await threeSubjects();
    const manager = await staff.person("subAdmin", "catalog.manageCourses");
    expect((await setOrder(classId, ids, manager)).code).toBe("FORBIDDEN");
  });
});

describe("the classes of the site", () => {
  const list = async () =>
    gradeListSchema.parse((await boss.call("GET", "/staff/grades")).data).grades;
  const find = (grades: GradeList["grades"], id: string) => {
    const grade = grades.find((one) => one.id === id);
    if (!grade) throw new Error("Expected the class in the list");
    return grade;
  };
  const body = async (change: object = {}) => ({
    slug: `class-${++made}`,
    name: text("ক্লাস ৮"),
    description: text("অষ্টম শ্রেণি"),
    institution: "school",
    hasGroups: false,
    qbClassId: await newClass(),
    ...change,
  });
  async function newGrade() {
    const request = await body();
    const { data } = await boss.call("POST", "/staff/grades", request);
    const grade = gradeListSchema.parse(data).grades.find(({ slug }) => slug === request.slug);
    if (!grade) throw new Error("Expected the new class in the list");
    return grade;
  }
  const shown = {
    name: { bn: "ক্লাস এইট", en: "Class 8" },
    description: text("নতুন বর্ণনা"),
    institution: "school",
    hasGroups: false,
    isHidden: false,
  };
  const value = { ...shown, iconFileId: null };
  const save = (id: string, draftVersion: number, draft: object = value) =>
    boss.call("PUT", `/staff/grades/${id}`, { draftVersion, value: draft });
  const press = (id: string, button: string, version: number, draftVersion: number) =>
    boss.call("POST", `/staff/grades/${id}/${button}`, { version, draftVersion });

  it("start hidden, each with its own Question Bank class", async () => {
    const grade = await newGrade();
    expect(grade).toMatchObject({ isHidden: true, version: 1, draft: null, draftVersion: 0 });

    const post = async (change: object) =>
      boss.call("POST", "/staff/grades", await body(change));
    expect((await post({ slug: grade.slug })).code).toBe("SLUG_TAKEN");
    expect((await post({ qbClassId: grade.qbClassId })).code).toBe("IN_USE");
    expect((await post({ isHidden: false })).code).toBe("VALIDATION");
    expect(await post({ qbClassId: nobody })).toMatchObject({ fields: ["qbClassId"] });
    const archived = await newClass();
    await boss.call("POST", `/staff/qb/classes/${archived}/archive`);
    expect(await post({ qbClassId: archived })).toMatchObject({ fields: ["qbClassId"] });
  });

  it("change on the site only when someone applies the draft", async () => {
    const { id, name, ...before } = await newGrade();
    expect((await save(id, 0)).status).toBe(200);
    expect(find(await list(), id)).toMatchObject({ name, version: 1, draft: value, draftVersion: 1 });

    expect((await press(id, "apply", 1, 1)).status).toBe(200);
    expect(find(await list(), id)).toMatchObject({
      ...shown,
      icon: null,
      version: 2,
      draft: null,
      draftVersion: 2,
    });
    const from = {
      name,
      description: before.description,
      institution: "school",
      hasGroups: false,
      isHidden: true,
      iconFileId: null,
    };
    expect((await audit(id)).at(-1)).toEqual(["grade.changed", { from, to: value }]);
  });

  it("refuse an old page: a save, an apply and a reset", async () => {
    const { id } = await newGrade();
    await save(id, 0);
    expect((await save(id, 0)).code).toBe("VERSION_CONFLICT");
    expect((await save(id, Number.MAX_SAFE_INTEGER)).code).toBe("VALIDATION");
    await save(id, 1, { ...value, name: text("পরের লেখা") });
    expect((await press(id, "apply", 1, 1)).code).toBe("VERSION_CONFLICT");
    expect((await press(id, "apply", 2, 2)).code).toBe("VERSION_CONFLICT");
    expect((await press(id, "reset", 1, 1)).code).toBe("VERSION_CONFLICT");
    expect(find(await list(), id)).toMatchObject({ version: 1, draftVersion: 2 });

    expect((await press(id, "reset", 1, 2)).status).toBe(200);
    expect(find(await list(), id)).toMatchObject({ version: 1, draft: null, draftVersion: 3 });
    // A tab from before the reset must not bring its text back.
    expect((await save(id, 2)).code).toBe("VERSION_CONFLICT");
  });

  it("keep unfinished text, but do not put it on the site", async () => {
    const { id, name } = await newGrade();
    expect((await save(id, 0, { ...value, name: text("") })).status).toBe(200);
    expect(await press(id, "apply", 1, 1)).toMatchObject({
      code: "VALIDATION",
      fields: ["name.bn"],
    });
    expect(find(await list(), id)).toMatchObject({ name, draftVersion: 1, version: 1 });
  });

  it("let only one of two first drafts through", async () => {
    const { id } = await newGrade();
    const answers = await Promise.all([save(id, 0), save(id, 0)]);
    expect(answers.map(({ code }) => code ?? "ok").sort()).toEqual(["VERSION_CONFLICT", "ok"]);
  });
});
