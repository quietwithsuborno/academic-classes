import { academicClassesWorkspaceId } from "@academic-classes/contracts/question-bank";
import { baseMigrations, createDatabase, runMigrations } from "@academic-classes/db";
import { connectForRules, createTestDatabase } from "@academic-classes/testing";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { addSampleClasses, questionBankMigrations } from "../src/index.ts";

let rules: Awaited<ReturnType<typeof connectForRules>>;
let app: ReturnType<typeof createDatabase>;

beforeAll(async () => {
  const urls = await createTestDatabase();
  await runMigrations(urls.ownerUrl, [baseMigrations, questionBankMigrations]);
  rules = await connectForRules(urls.appUrl);
  app = createDatabase({ url: urls.appUrl, onIdleError: () => {} });
});
afterAll(() => Promise.all([rules?.close(), app?.close()]));

const ours = `'${academicClassesWorkspaceId}'`;
const enter = (workspace: string) =>
  `select set_config('app.workspace_id', ${workspace}::text, true)`;
const addClass = (id: string, name = "এসএসসি", workspace = ours) =>
  `insert into question_bank.classes (id, workspace_id, name)
   values (${id}, ${workspace}, '{"bn":"${name}"}')`;
const addSubject = (id: string, classId: string, name = "গণিত", workspace = ours) =>
  `insert into question_bank.subjects (id, workspace_id, class_id, name)
   values (${id}, ${workspace}, ${classId}, '{"bn":"${name}"}')`;
const ready = [enter(ours), addClass("@ssc"), addSubject("@math", "@ssc")];

describe("the workspace of Academic Classes", () => {
  it("is there after the migrations", async () => {
    expect(await rules.rows(enter(ours), "select * from question_bank.workspaces")).toEqual([
      { id: academicClassesWorkspaceId, name: "Academic Classes" },
    ]);
  });

  it.each([
    "insert into question_bank.workspaces values (@new, 'x')",
    "update question_bank.workspaces set name = 'x'",
    "delete from question_bank.workspaces",
  ])("cannot be changed by the app: %s", async (statement) => {
    expect(await rules.outcome(enter(ours), statement)).toBe("42501");
  });
});

describe("classes and subjects", () => {
  it.each([
    ["can be renamed and archived", "ok", "update question_bank.subjects set name = '{\"bn\":\"x\"}', archived_at = now()"],
    ["cannot be deleted (class)", "42501", "delete from question_bank.classes"],
    ["cannot be deleted (subject)", "42501", "delete from question_bank.subjects"],
    ["keep a subject in its class", "42501", "update question_bank.subjects set class_id = @hsc"],
    ["have no two classes with one name", "classes_name_idx", addClass("@again")],
    ["have no two subjects with one name", "subjects_name_idx", addSubject("@again", "@ssc")],
  ])("%s", async (_, expected, statement) => {
    expect(await rules.outcome(...ready, statement)).toBe(expected);
  });

  it("can use the name of an archived one again", async () => {
    const archive = "update question_bank.classes set archived_at = now()";
    expect(await rules.outcome(...ready, archive, addClass("@again"))).toBe("ok");
  });
});

describe("another workspace", () => {
  const theirs = enter("@other");

  it("cannot be written into", async () => {
    expect(await rules.outcome(enter(ours), addClass("@x", "x", "@other"))).toBe("42501");
  });

  it("sees nothing, and neither does a request without a workspace", async () => {
    const count = `select (select count(*)::int from question_bank.classes) as classes,
      (select count(*)::int from question_bank.subjects) as subjects,
      (select count(*)::int from question_bank.workspaces) as workspaces`;
    const all = (n: number) => [{ classes: n, subjects: n, workspaces: n }];
    expect(await rules.rows(...ready, count)).toEqual(all(1));
    expect(await rules.rows(...ready, theirs, count)).toEqual(all(0));
    expect(await rules.rows(...ready, enter("''"), count)).toEqual(all(0));
  });

  it("cannot put a subject under a class of ours", async () => {
    const steal = addSubject("@stolen", "@ssc", "x", "@other");
    expect(await rules.outcome(...ready, theirs, steal)).toBe("subjects_class_fk");
  });
});

describe("the sample classes", () => {
  it("give back the ids of each class and of its own subjects", async () => {
    const name = { bn: "পদার্থবিজ্ঞান" };
    const added = await app.db.transaction((tx) =>
      addSampleClasses(tx, [
        { slug: "ssc", name: { bn: "এসএসসি" }, subjects: [{ key: "physics", name }] },
        { slug: "hsc", name: { bn: "এইচএসসি" }, subjects: [{ key: "physics", name }] },
      ]),
    );

    const saved = await rules.rows(enter(ours), "select id, class_id from question_bank.subjects");
    const returned = [...added.values()].map(({ id, subjects }) => ({
      id: subjects.get("physics"),
      class_id: id,
    }));
    expect(saved).toHaveLength(2);
    expect(saved).toEqual(expect.arrayContaining(returned));
  });
});
