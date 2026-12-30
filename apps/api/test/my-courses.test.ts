import { randomUUID } from "node:crypto";
import { orderSchema } from "@academic-classes/contracts/commerce";
import { myCourseDetailsSchema, myCoursesSchema } from "@academic-classes/contracts/enrollment";
import { notificationListSchema } from "@academic-classes/contracts/notification";
import { sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import {
  boss,
  change,
  complete,
  details,
  fullCourse,
  lectureAt,
  move,
  newCourse,
  outline,
  saveOutline,
  staff,
} from "./course-app.js";
import {
  courseFor,
  give,
  lastAttempt,
  openShop,
  ordered,
  owner,
  pay,
  physics,
  press,
  prove,
  workerComesBy,
} from "./shop.js";
import type { Person } from "./staff-app.js";

openShop();

const mine = async (who: Person) =>
  myCoursesSchema.parse((await who.call("GET", "/me/courses")).data).courses;
const news = async (who: Person) =>
  notificationListSchema.parse((await who.call("GET", "/me/notifications")).data);
const take = (who: Person, courseId: string) => press(who, "POST", "/me/courses", { courseId });
const slugOf = async (id: string) => (await details(id)).slug;
const videoOf = (who: Person, id: string) => who.call("GET", `/lectures/${id}/video`);
/** On the site, with lectures. */
async function taught(taka: number, layout: 1 | 3 = 1) {
  const id = await fullCourse();
  if (layout !== 1) await change("PUT", id, "outline/layout", { layout });
  await complete(id);
  await staff.db.execute(sql`update catalog.courses set price_taka = ${taka} where id = ${id}`);
  await move(id, "publish");
  return id;
}

describe("my courses", () => {
  it("has a bought course, also after it left the site", async () => {
    const who = await staff.person();
    expect(await mine(who)).toEqual([]);
    const course = await courseFor(500);
    await pay(who, [course, 500]);
    await workerComesBy();
    expect(await mine(who)).toMatchObject([
      { id: course, slug: await slugOf(course), isOpen: true, onSite: true, lastDay: null },
    ]);
    await move(course, "archive");
    expect(await mine(who)).toMatchObject([{ id: course, isOpen: true, onSite: false }]);
    expect(await mine(await staff.person())).toEqual([]);
  });

  it("says when a course ends and when it has ended", async () => {
    const who = await staff.person();
    const grant = await give(who, physics);
    const endIn = (days: number) =>
      owner.query(
        `update enrollment.grants set after_end = 'none',
           ends_on = (now() at time zone 'Asia/Dhaka')::date + $2::int where id = $1`,
        [grant, days],
      );
    await endIn(0);
    expect(await mine(who)).toMatchObject([{ isOpen: true, lastDay: expect.any(String) as string }]);
    await endIn(-1);
    expect(await mine(who)).toMatchObject([{ isOpen: false, lastDay: expect.any(String) as string }]);
  });

  it("keeps the terms of the day it was bought", async () => {
    const who = await staff.person();
    const course = await courseFor(500);
    await staff.db.execute(sql`update catalog.courses set ends_on = '2090-06-30',
      after_end = 'untilDate', visible_until = '2090-12-31' where id = ${course}`);
    await pay(who, [course, 500]);
    await staff.db.execute(sql`update catalog.courses set ends_on = '2027-01-01',
      after_end = 'none', visible_until = null where id = ${course}`);
    await workerComesBy();
    expect(await mine(who)).toMatchObject([{ lastDay: "2090-12-31" }]);
  });
});

describe("a free course", () => {
  it("is there at once, and once", async () => {
    const who = await staff.person();
    const course = await courseFor(0);
    const answers = await Promise.all([take(who, course), take(who, course)]);
    expect(answers.map(({ status }) => status)).toEqual([204, 204]);
    expect(await take(who, course)).toMatchObject({ status: 204 });
    expect(await mine(who)).toMatchObject([{ id: course, isOpen: true }]);
    const { rows } = await owner.query(
      `select source from enrollment.grants g join enrollment.enrollments e
       on e.id = g.enrollment_id where e.student_id = $1`,
      [who.id],
    );
    expect(rows).toEqual([{ source: "free" }]);
  });

  it("is only one that is on the site and costs nothing", async () => {
    const who = await staff.person();
    const archived = await courseFor(0);
    await move(archived, "archive");
    for (const id of [physics, archived, await newCourse(), randomUUID()])
      expect(await take(who, id)).toMatchObject({ status: 409, code: "COURSE_NOT_FOR_SALE" });
    expect(await mine(who)).toEqual([]);
  });

  it("is not for an account that was just closed", async () => {
    const who = await staff.person();
    const course = await courseFor(0);
    await mine(who);
    await staff.db.execute(sql`update identity.users set status = 'suspended' where id = ${who.id}`);
    expect(await take(who, course)).toMatchObject({ status: 403 });
  });
});

describe("the syllabus of my course", () => {
  it("is only for whoever has the course, at any address it ever had", async () => {
    const [who, other] = [await staff.person(), await staff.person()];
    const course = await taught(500);
    const slug = await slugOf(course);
    const read = (by: Person) => by.call("GET", `/me/courses/${slug}`);
    expect(await read(who)).toMatchObject({ status: 404 });
    await give(who, course);
    const own = await read(who);
    const { id, syllabus } = myCourseDetailsSchema.parse(own.data);
    expect(id).toBe(course);
    expect(syllabus.subjects[0]?.chapters[0]?.lectures.length).toBeGreaterThan(0);
    // Which video it is, is only told by the route of the video.
    expect(JSON.stringify(own.data)).not.toContain("videoId");
    await move(course, "archive");
    expect(await read(who)).toMatchObject({ status: 200 });
    expect(await read(other)).toMatchObject({ status: 404 });
  });
});

describe("the video of a paid lecture", () => {
  it("is for whoever has the course, until that ends", async () => {
    const [who, other] = [await staff.person(), await staff.person()];
    const course = await taught(500);
    const { id } = await lectureAt(course, 0);
    expect(await videoOf(who, id)).toMatchObject({ status: 403, code: "LECTURE_LOCKED" });
    const grant = await give(who, course);
    expect(await videoOf(who, id)).toMatchObject({ status: 200 });
    const refused = await videoOf(other, id);
    expect(refused).toMatchObject({ status: 403, code: "LECTURE_LOCKED" });
    expect(JSON.stringify(refused.data)).not.toContain("videoIds");
    // Not even someone of the staff, who has a page of their own for it.
    expect(await videoOf(boss, id)).toMatchObject({ status: 403 });

    await move(course, "archive");
    expect(await videoOf(who, id)).toMatchObject({ status: 200 });
    expect(await videoOf(other, id)).toMatchObject({ status: 404 });

    await staff.db.execute(sql`update enrollment.grants set revoked_at = now(),
      revoke_reason = 'test' where id = ${grant}`);
    expect(await videoOf(who, id)).toMatchObject({ status: 404 });
  });

  it("waits for its time, when the course opens one lecture after another", async () => {
    const who = await staff.person();
    const course = await taught(500, 3);
    await give(who, course);
    const { id } = await lectureAt(course, 0);
    const opens = (time: string) =>
      staff.db.execute(sql`update learning.lectures set opens_at = ${sql.raw(time)} where id = ${id}`);
    const closed = { status: 403, code: "LECTURE_NOT_OPEN" };
    for (const time of ["null", "now() + interval '1 minute'"]) {
      await opens(time);
      expect(await videoOf(who, id)).toMatchObject(closed);
    }
    await opens("now()");
    expect(await videoOf(who, id)).toMatchObject({ status: 200 });
    // The date stays when the course changes to another layout, but means nothing there.
    await opens("now() + interval '1 day'");
    await staff.db.execute(
      sql`update learning.course_outlines set layout = 1 where course_id = ${course}`,
    );
    expect(await videoOf(who, id)).toMatchObject({ status: 200 });
  });
});

describe("the news", () => {
  it("comes when a course opens and when a proof was not good, and only to that person", async () => {
    const who = await staff.person();
    await pay(who, [physics, 1500]);
    const course = await courseFor(700);
    const order = await ordered(who, [course, 700]);
    await prove(who, order, { transactionId: "NOTHING1" });
    const attempt = await lastAttempt(order);
    await press(boss, "POST", `/staff/payment-attempts/${attempt}/reject`, { reason: "Not found" });
    await workerComesBy();
    const { notifications, unread } = await news(who);
    expect(unread).toBe(2);
    expect(notifications).toHaveLength(2);
    expect(notifications).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ kind: "courseOpened", courseId: physics, isRead: false }),
        expect.objectContaining({ kind: "proofRejected", orderId: order.id }),
      ]),
    );
    const other = await staff.person();
    expect(await news(other)).toEqual({ notifications: [], unread: 0 });

    const read = (by: Person, body: object) => by.call("POST", "/me/notifications/read", body);
    const id = notifications[0]?.id;
    await read(other, { id });
    expect((await news(who)).unread).toBe(2);
    expect(await read(who, { id })).toMatchObject({ status: 204 });
    expect((await news(who)).unread).toBe(1);
    await read(who, {});
    expect((await news(who)).unread).toBe(0);
    expect(orderSchema.parse((await who.call("GET", `/me/orders/${order.id}`)).data).status).toBe(
      "rejected",
    );
  });
});

describe("a course that someone may have", () => {
  it("cannot change to the layout that waits for exams", async () => {
    const course = await taught(500);
    const toLayout2 = () => saveOutline(course, (value) => void (value.layout = 2));
    expect(await toLayout2()).toMatchObject({ status: 409, code: "COURSE_STATE" });
    expect((await outline(course)).hasDraft).toBe(false);
    await move(course, "archive");
    expect(await toLayout2()).toMatchObject({ status: 409, code: "COURSE_STATE" });
  });
});
