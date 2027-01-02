import { baseMigrations, runMigrations } from "@academic-classes/db";
import { connectForRules, createTestDatabase } from "@academic-classes/testing";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { enrollmentMigrations } from "../src/modules/enrollment/setup.js";
import { notificationMigrations } from "../src/modules/notification/setup.js";

// The rules the database keeps about who has a course, and about the news of each person.
// A name after @ is an id, see connectForRules.

let rules: Awaited<ReturnType<typeof connectForRules>>;
beforeAll(async () => {
  const urls = await createTestDatabase();
  await runMigrations(urls.ownerUrl, [baseMigrations, enrollmentMigrations, notificationMigrations]);
  rules = await connectForRules(urls.appUrl);
});
afterAll(() => rules?.close());

const enrolled = `insert into enrollment.enrollments (id, student_id, course_id)
  values (@enrollment, @student, @course)`;
const bought = `insert into enrollment.grants
    (id, enrollment_id, source, order_item_id, ends_on, after_end, visible_until)
  values (@grant, @enrollment, 'purchase', @item, '2027-06-30', 'untilDate', '2027-12-31')`;
const removed = `update enrollment.grants set revoked_at = now(), revoke_reason = 'refunded'
  where id = @grant`;
const restored = `insert into enrollment.grants
    (enrollment_id, source, restores_grant_id, granted_by)
  values (@enrollment, 'restored', @grant, @admin)`;
const removedFirst = `insert into enrollment.grants
    (id, enrollment_id, source, order_item_id, was_active, revoked_at, revoke_reason)
  values (@grant, @enrollment, 'purchase', @item, false, now(), 'refunded')`;
const free = `insert into enrollment.grants (enrollment_id, source) values (@enrollment, 'free')`;

describe("access to a course", () => {
  it.each<[name: string, expected: string, ...statements: string[]]>([
    ["is one enrollment for a student and a course", "enrollments_student_id_course_id_key", enrolled.replace("@enrollment", "@other")],
    ["comes from a bought course once", "grants_order_item_key", bought, bought.replace("@grant", "@other")],
    ["stays taken when the purchase is removed", "grants_order_item_key", bought, removed, bought.replace("@grant", "@other")],
    ["stays closed when the removal came first", "grants_order_item_key", removedFirst, bought.replace("@grant", "@other")],
    ["is not opened again once removed", "grants_revoke_once", bought, removed, "update enrollment.grants set revoked_at = null, revoke_reason = null"],
    ["is restored with a new row", "ok", bought, removed, restored],
    ["is restored only when it was removed", "grants_restore_check", bought, restored],
    ["is restored only when it was ever there", "grants_restore_check", removedFirst, restored],
    ["is restored once", "grants_restores_key", bought, removed, restored, restored],
    ["is free once", "grants_free_key", free, free],
    ["with an end says what follows", "grants_terms_check", `insert into enrollment.grants (enrollment_id, source, ends_on) values (@enrollment, 'free', '2027-01-01')`],
    ["is removed with a reason", "grants_revoked_check", bought, "update enrollment.grants set revoked_at = now()"],
  ])("%s", async (_, expected, ...statements) => {
    expect(await rules.outcome(enrolled, ...statements)).toBe(expected);
  });

  it("knows its last day", async () => {
    const lastDay = "select last_day::text from enrollment.grants";
    expect(await rules.rows(enrolled, bought, lastDay)).toEqual([{ last_day: "2027-12-31" }]);
    expect(await rules.rows(enrolled, free, lastDay)).toEqual([{ last_day: null }]);
  });
});

describe("a notification", () => {
  const add = (kind: string) =>
    `insert into notification.notifications (user_id, kind, source_id, data)
     values (@student, '${kind}', @source, '{}')`;

  it.each<[name: string, expected: string, ...statements: string[]]>([
    ["is made once when its event comes twice", "notifications_source_key", add("courseOpened"), add("courseOpened")],
    ["of another kind may be about the same thing", "ok", add("courseOpened"), add("refundCompleted")],
    ["can say that a course was closed", "ok", add("courseClosed")],
    ["has a known kind", "notifications_kind_check", add("somethingElse")],
    ["can be marked as read", "ok", add("courseOpened"), "update notification.notifications set read_at = now()"],
  ])("%s", async (_, expected, ...statements) => {
    expect(await rules.outcome(...statements)).toBe(expected);
  });
});
