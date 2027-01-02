import { randomUUID } from "node:crypto";
import {
  myProfileSchema,
  studentDetailsSchema,
  studentHistorySchema,
  studentListSchema,
} from "@academic-classes/contracts/profile";
import { auditLog } from "@academic-classes/db";
import { connectForRules } from "@academic-classes/testing";
import { eq, sql } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { grades } from "../src/modules/catalog/schema.js";
import { userIdentities, users } from "../src/modules/identity/schema.js";
import { boss, grade, move, nobody, staff, teacher, text } from "./course-app.js";
import { chemistry, courseFor, give, openShop, owner, physics } from "./shop.js";
import type { Person } from "./staff-app.js";

openShop();
/** An Editor, because a Super Admin can give this work to anyone of the staff. */
let helper: Person;
beforeAll(async () => {
  helper = await staff.person("editor", "identity.manageUsers");
});

const list = async (query = "", by = helper) =>
  studentListSchema.parse((await by.call("GET", `/students?${query}`)).data);
const find = async (who: Person, more = "") =>
  (await list(`search=${who.email}${more}`)).students.find(({ id }) => id === who.id);
const details = async (who: Person, by = helper) =>
  studentDetailsSchema.parse((await by.call("GET", `/students/${who.id}`)).data);
const history = async (who: Person, query = "") =>
  studentHistorySchema.parse((await helper.call("GET", `/students/${who.id}/history${query}`)).data);
const choose = (who: Person, gradeId?: string) => who.call("PUT", "/me/profile", { gradeId });
const profileOf = async (who: Person) =>
  myProfileSchema.parse((await who.call("GET", "/me/profile")).data);
const act = (by: Person, who: Person, what: string, body: object = {}) =>
  by.call("POST", `/users/${who.id}/${what}`, { reason: "Talked on the phone", ...body });
const end = (grant: string) =>
  owner.query(
    `update enrollment.grants set after_end = 'none',
       ends_on = (now() at time zone 'Asia/Dhaka')::date - 1 where id = $1`,
    [grant],
  );

describe("the class of a student", () => {
  it("is what the student chose last, and only their own", async () => {
    const [who, other] = [await staff.person(), await staff.person()];
    expect(await profileOf(who)).toEqual({ grade: null });
    expect(await choose(who, grade.hsc)).toMatchObject({ status: 204 });
    expect(await profileOf(who)).toEqual({ grade: { id: grade.hsc, name: text("hsc") } });
    expect(await choose(who, grade.ssc)).toMatchObject({ status: 204 });
    expect(await profileOf(who)).toEqual({ grade: { id: grade.ssc, name: text("ssc") } });
    expect(await profileOf(other)).toEqual({ grade: null });
  });

  it("is one that the site shows", async () => {
    const who = await staff.person();
    const wrong = { status: 400, code: "VALIDATION", fields: ["gradeId"] };
    for (const id of [randomUUID(), "hsc", undefined])
      expect(await choose(who, id)).toMatchObject(wrong);
    await choose(who, grade.ssc);
    const hide = (isHidden: boolean) =>
      staff.db.update(grades).set({ isHidden }).where(eq(grades.id, grade.ssc ?? ""));
    await hide(true);
    try {
      expect(await choose(await staff.person(), grade.ssc)).toMatchObject(wrong);
      // Whoever is in it already stays in it.
      expect((await profileOf(who)).grade?.id).toBe(grade.ssc);
    } finally {
      await hide(false);
    }
  });

  it("counts as not chosen when the class is gone", async () => {
    const who = await staff.person();
    await owner.query("insert into profile.student_profiles (user_id, grade_id) values ($1, $2)", [
      who.id,
      randomUUID(),
    ]);
    expect(await profileOf(who)).toEqual({ grade: null });
    expect(await find(who)).toMatchObject({ grade: null });
  });

  it("is not for an account that was just closed", async () => {
    const who = await staff.person();
    await profileOf(who);
    await staff.db.update(users).set({ status: "suspended" }).where(eq(users.id, who.id));
    expect(await choose(who, grade.hsc)).toMatchObject({ status: 403 });
  });

  it("is never deleted by the API", async () => {
    const rules = await connectForRules(staff.appUrl);
    try {
      const add = "insert into profile.student_profiles (user_id, grade_id) values (@user, @grade)";
      expect(await rules.outcome(add)).toBe("ok");
      expect(await rules.outcome(add, add)).toBe("student_profiles_pkey");
      expect(await rules.outcome(add, "delete from profile.student_profiles")).not.toBe("ok");
    } finally {
      await rules.close();
    }
  });
});

describe("the list of students", () => {
  it("has the class and the open courses of each, and no staff", async () => {
    const [who, other] = [await staff.person(), await staff.person()];
    await choose(who, grade.ssc);
    await give(who, physics);
    await give(who, chemistry);
    await end(await give(who, await courseFor(900)));
    const row = await find(who);
    expect(row).toMatchObject({ status: "active", grade: { id: grade.ssc } });
    expect(row?.courses.map(({ id }) => id).sort()).toEqual([physics, chemistry].sort());
    expect(await find(other)).toMatchObject({ grade: null, courses: [] });

    expect(await find(teacher)).toBeUndefined();
    await staff.setRole(other.id, "teacher");
    expect(await find(other)).toBeUndefined();
    await staff.setRole(other.id, null);
    expect(await find(other)).toBeDefined();
  });

  it("finds by name, address and status together", async () => {
    const who = await staff.person();
    await staff.db
      .update(userIdentities)
      .set({ name: "সা\u09af\u09bcমা_আক্তার" })
      .where(eq(userIdentities.userId, who.id));
    const ids = async (search: string, more = "") =>
      (await list(`search=${encodeURIComponent(search)}${more}`)).students.map(({ id }) => id);
    expect(await ids("সা\u09dfমা")).toEqual([who.id]);
    expect(await ids("সা%আক্তার")).toEqual([]);
    expect(await ids(who.email.toUpperCase())).toEqual([who.id]);
    expect(await ids("মা_আ", "&status=suspended")).toEqual([]);
    await act(helper, who, "suspend");
    expect(await ids("মা_আ", "&status=suspended")).toEqual([who.id]);
    expect(await ids("মা_আ", "&status=active")).toEqual([]);
    for (const wrong of ["search=a", "status=closed", "after=x", `after=${randomUUID()}`])
      expect(await helper.call("GET", `/students?${wrong}`)).toMatchObject({ status: 400 });
  });

  it("goes on after 50 people, and misses nobody who logged in at almost the same time", async () => {
    // All in one millisecond, ten of them in the very same microsecond.
    await owner.query(`
      with made as (insert into identity.users (id)
        select uuidv7() from generate_series(1, 120) returning id)
      insert into identity.user_identities
        (user_id, provider, subject, email, email_verified, name, last_login_at)
      select id, 'google', 'many' || n, 'many' || n || '@gmail.com', true, 'Many ' || n,
        timestamptz '2020-01-01 00:00:00.123Z' + greatest(n, 10) * interval '1 microsecond'
      from (select id, row_number() over () as n from made) numbered`);
    const seen: string[] = [];
    const pages: number[] = [];
    for (let after = ""; ; ) {
      const { students, next } = await list(`search=many&after=${after}`.replace(/&after=$/, ""));
      pages.push(students.length);
      seen.push(...students.map(({ id }) => id));
      if (!next) break;
      after = encodeURIComponent(next);
    }
    expect(pages).toEqual([50, 50, 20]);
    expect(new Set(seen).size).toBe(120);
    const first = await list("search=many");
    expect(first.students[0]?.name).toBe("Many 120");
  });
});

describe("one student", () => {
  it("has every course, also the ended and archived ones", async () => {
    const who = await staff.person();
    await choose(who, grade.hsc);
    const [open, ended] = [await courseFor(300), await courseFor(400)];
    await give(who, open);
    await end(await give(who, ended));
    await move(open, "archive");
    const { study, changes, devices: registered, logins, suspension } = await details(who);
    expect(study?.grade?.id).toBe(grade.hsc);
    expect(study?.courses).toHaveLength(2);
    expect(study?.courses).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: open, isOpen: true, lastDay: null, grade: { id: grade.hsc, name: text("hsc") } }),
        expect.objectContaining({ id: ended, isOpen: false, lastDay: expect.any(String) as string }),
      ]),
    );
    expect(registered).toHaveLength(1);
    expect(logins).toHaveLength(1);
    expect(changes).toEqual({ limit: 2, left: 2 });
    expect(suspension).toBeNull();
  });

  it("is still there when the courses cannot be read", async () => {
    const who = await staff.person();
    await owner.query("revoke select on enrollment.grants from ac_app");
    try {
      expect(await details(who)).toMatchObject({ email: who.email, study: null });
    } finally {
      await owner.query("grant select on enrollment.grants to ac_app");
    }
    expect((await details(who)).study).toEqual({ grade: null, courses: [] });
  });

  it("says who closed the account, and why", async () => {
    const who = await staff.person();
    await act(helper, who, "suspend", { reason: "Shared the account" });
    expect(await details(who)).toMatchObject({
      status: "suspended",
      suspension: { by: { id: helper.id }, reason: "Shared the account" },
    });
    await act(helper, who, "unsuspend");
    expect((await details(who)).suspension).toBeNull();
  });

  it("is not someone of the staff", async () => {
    for (const id of [teacher.id, boss.id, nobody])
      for (const path of [`/students/${id}`, `/students/${id}/history`])
        expect(await boss.call("GET", path)).toMatchObject({ status: 404, code: "NOT_FOUND" });
  });

  it("has a history of four kinds of events, page by page", async () => {
    const who = await staff.person();
    const add = (action: string, targetId = who.id) =>
      staff.db.insert(auditLog).values({ action, targetType: "user", targetId, details: {} });
    await add("user.roleChanged");
    await add("user.suspended", (await staff.person()).id);
    for (let count = 0; count < 50; count++) await add("device.replaced");
    await act(helper, who, "device-changes", { count: 2, reason: "Lost the phone" });
    const first = await history(who);
    expect(first).toMatchObject({ more: true });
    expect(first.entries).toHaveLength(50);
    expect(first.entries[0]).toMatchObject({
      action: "user.deviceChangesGranted",
      actor: { id: helper.id },
      reason: "Lost the phone",
      details: { from: 0, to: 2 },
    });
    const rest = await history(who, `?before=${first.entries.at(-1)?.id}`);
    expect(rest).toMatchObject({ more: false, entries: [{ action: "device.replaced" }] });
    expect(rest.entries).toHaveLength(1);
  });
});

describe("who may look after students", () => {
  it("is staff with this permission, also for device changes", async () => {
    const who = await staff.person();
    const sub = await staff.person("subAdmin");
    for (const by of [who, teacher, sub]) {
      for (const path of ["", `/${who.id}`, `/${who.id}/history`])
        expect(await by.call("GET", `/students${path}`)).toMatchObject({ status: 403 });
      expect(await act(by, who, "device-changes", { count: 1 })).toMatchObject({ status: 403 });
    }
    for (const by of [helper, boss])
      expect(await act(by, who, "device-changes", { count: 3 })).toMatchObject({ status: 204 });
    expect((await details(who)).changes).toEqual({ limit: 8, left: 8 });
  });

  it("gives one to three changes, with a reason, and not to staff", async () => {
    const who = await staff.person();
    for (const body of [{ count: 0 }, { count: 4 }, { count: 1, reason: " " }])
      expect(await act(helper, who, "device-changes", body)).toMatchObject({ status: 400 });
    for (const member of [teacher, helper, boss])
      expect(await act(helper, member, "device-changes", { count: 1 })).toMatchObject({
        status: 400,
        fields: ["id"],
      });
    expect((await details(who)).changes?.limit).toBe(2);
  });

  it("is checked again in the change itself", async () => {
    const [who, by] = [await staff.person(), await staff.person("teacher", "identity.manageUsers")];
    await by.call("GET", `/students/${who.id}`);
    // The cache still thinks that this person may.
    await staff.db.execute(sql`delete from identity.user_permissions where user_id = ${by.id}`);
    expect(await act(by, who, "device-changes", { count: 1 })).toMatchObject({ status: 403 });
  });

  it("loses no change when two people give them at once", async () => {
    const who = await staff.person();
    const give = (by: Person) => act(by, who, "device-changes", { count: 2 });
    const answers = await Promise.all([give(helper), give(boss)]);
    expect(answers.map(({ status }) => status)).toEqual([204, 204]);
    expect((await details(who)).changes?.limit).toBe(6);
  });
});
