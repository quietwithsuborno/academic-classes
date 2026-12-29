import { baseMigrations, runMigrations } from "@academic-classes/db";
import { connectForRules, createTestDatabase } from "@academic-classes/testing";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { catalogMigrations } from "../src/modules/catalog/setup.js";
import { identityMigrations } from "../src/modules/identity/setup.js";
import { learningMigrations } from "../src/modules/learning/setup.js";
import { siteContentMigrations } from "../src/modules/site-content/setup.js";

// The rules the database keeps by itself, tried as the role the running API uses.
// A name after @ is an id, see connectForRules.

let rules: Awaited<ReturnType<typeof connectForRules>>;

beforeAll(async () => {
  const urls = await createTestDatabase();
  await runMigrations(urls.ownerUrl, [
    baseMigrations,
    identityMigrations,
    catalogMigrations,
    learningMigrations,
    siteContentMigrations,
  ]);
  rules = await connectForRules(urls.appUrl);
});
afterAll(() => rules?.close());

type Case = [name: string, expected: string, ...statements: string[]];
/** Each case starts from the same rows and leaves nothing behind. */
const check = (before: string[], cases: Case[]) =>
  it.each(cases)("%s", async (_, expected, ...statements) => {
    expect(await rules.outcome(...before, ...statements)).toBe(expected);
  });

const TEXT = `'{"bn":"ক"}'`;

const file = (name: string, purpose: string, status = "used") =>
  `insert into platform.files
     (id, purpose, object_key, uploaded_by, status, ready_at, content_type, byte_size, width, height)
   values (@${name}, '${purpose}', '${name}', @admin, '${status}', now(), 'image/webp', 10, 16, 9)`;
const giveUp = (name: string) =>
  `update platform.files set status = 'deleting', deleting_at = now() where id = @${name}`;

const grade = (name: string) =>
  `insert into catalog.grades (id, slug, name, description, institution, has_groups, qb_class_id)
   values (@${name}, '${name}', ${TEXT}, ${TEXT}, 'school', true, @${name}_class)`;
const course = (name: string) =>
  `insert into catalog.courses (id, slug, grade_id, title, created_by)
     values (@${name}, '${name}', @ssc, ${TEXT}, @admin);
   insert into catalog.course_slugs values ('${name}', @${name})`;
const setCourse = (values: string, name = "physics") =>
  `update catalog.courses set ${values} where id = @${name}`;

const catalogRows = [
  grade("ssc"),
  grade("hsc"),
  file("picture", "courseImage"),
  file("other_picture", "courseImage"),
  course("physics"),
  course("chemistry"),
];
const publish = setCourse(
  `status = 'published', first_published_at = now(), price_taka = 1500, description = ${TEXT},
   image_file_id = @picture`,
);
const archive = setCourse("status = 'archived'");
const discard = `${setCourse("status = 'discarded', slug = null", "chemistry")};
  delete from catalog.course_slugs where slug = 'chemistry'`;

describe("an image", () => {
  check(catalogRows, [
    ["fits a course", "ok", setCourse("image_file_id = @picture")],
    ["is not used before it is taken into use", "courses_image_file_fk", file("fresh", "courseImage", "ready"), setCourse("image_file_id = @fresh")],
    ["is not used for another purpose", "courses_image_file_fk", file("wide", "banner"), setCourse("image_file_id = @wide")],
    ["belongs to one course", "courses_image_file_id_key", setCourse("image_file_id = @picture"), setCourse("image_file_id = @picture", "chemistry")],
    ["stays while a course shows it", "courses_image_file_fk", setCourse("image_file_id = @picture"), giveUp("picture")],
    ["can go after the course got another one", "ok", setCourse("image_file_id = @picture"), setCourse("image_file_id = @other_picture"), giveUp("picture")],
    ["of a course is no icon of a class", "grades_icon_file_fk", "update catalog.grades set icon_file_id = @picture where id = @ssc"],
    ["fits a class as its icon", "ok", file("icon", "gradeIcon"), "update catalog.grades set icon_file_id = @icon where id = @ssc"],
  ]);
});

describe("a class on the site", () => {
  check(catalogRows, [
    ["can be renamed", "ok", `update catalog.grades set name = ${TEXT}, version = version + 1`],
    ["keeps its Question Bank class", "42501", "update catalog.grades set qb_class_id = @x where id = @ssc"],
    ["is the only one of its Question Bank class", "grades_qb_class_id_key", grade("copy").replace("@copy_class", "@ssc_class")],
    ["has a clean address", "grades_slug_check", grade("ssc_2027")],
    ["is not deleted", "42501", "delete from catalog.grades"],
  ]);
});

describe("a course", () => {
  check(catalogRows, [
    ["is published with a price, a picture and a description", "ok", publish],
    ["is not published without a price", "courses_ready_check", setCourse(`status = 'published', first_published_at = now(), image_file_id = @picture, description = ${TEXT}`)],
    ["is not published without a picture", "courses_ready_check", setCourse(`status = 'published', first_published_at = now(), price_taka = 0, description = ${TEXT}`)],
    ["is not published without a date", "courses_published_check", setCourse(`status = 'published', price_taka = 0, image_file_id = @picture, description = ${TEXT}`)],
    ["never becomes a draft again", "courses_published_check", publish, setCourse("status = 'draft'")],
    ["never loses its first publication", "courses_first_published_locked", publish, setCourse("status = 'draft', first_published_at = null")],
    ["is never discarded after it was published", "courses_first_published_locked", publish, setCourse("status = 'discarded', slug = null, first_published_at = null")],
    ["can be archived and published again", "ok", publish, archive, setCourse("status = 'published'")],
    ["is not archived as a draft", "courses_status_change", setCourse(`status = 'archived', first_published_at = now(), price_taka = 0, image_file_id = @picture, description = ${TEXT}`)],
    ["can be discarded as a draft, and brought back", "ok", discard, `insert into catalog.course_slugs values ('chemistry', @chemistry); ${setCourse("status = 'draft', slug = 'chemistry'", "chemistry")}`],
    ["is not published straight from discarded", "courses_status_change", discard, `insert into catalog.course_slugs values ('chemistry', @chemistry); ${setCourse(`status = 'published', slug = 'chemistry', first_published_at = now(), price_taka = 0, image_file_id = @picture, description = ${TEXT}`, "chemistry")}`],
    ["is not deleted", "42501", "delete from catalog.courses"],
    ["has no negative price", "courses_price_taka_check", setCourse("price_taka = -1")],
    ["has a known status", "courses_status_check", setCourse(`status = 'hidden', price_taka = 0, image_file_id = @picture, description = ${TEXT}`)],
    ["has a video id, not a link", "courses_overview_video_id_check", setCourse("overview_video_id = 'https://youtu.be/YE7VzlLtp-4'")],
    ["has display settings by name", "courses_display_check", setCourse("display = '[]'")],
    ["can end, and stay open until a later day", "ok", setCourse("ends_on = '2027-06-30', after_end = 'untilDate', visible_until = '2027-12-31'")],
    ["with an end says what a buyer sees after it", "courses_terms_check", setCourse("ends_on = '2027-06-30'")],
    ["is not closed before its end", "courses_terms_check", setCourse("ends_on = '2027-06-30', after_end = 'untilDate', visible_until = '2027-06-29'")],
  ]);
});

describe("the class of a course", () => {
  const change = "grade_id = @hsc";
  check(catalogRows, [
    ["can change in a draft", "ok", setCourse(change)],
    ["is fixed from the moment it is published", "courses_grade_locked", setCourse(`${change}, status = 'published', first_published_at = now(), price_taka = 0, image_file_id = @picture, description = ${TEXT}`)],
    ["is fixed while it is published", "courses_grade_locked", publish, setCourse(change)],
    ["is fixed while it is archived", "courses_grade_locked", publish, archive, setCourse(change)],
    ["is fixed while it is discarded", "courses_grade_locked", discard, setCourse(change, "chemistry")],
  ]);
});

describe("the address of a course", () => {
  const move = `insert into catalog.course_slugs values ('physics-27', @physics); ${setCourse("slug = 'physics-27'")}`;
  const dropOld = "delete from catalog.course_slugs where slug = 'physics'";
  const take = "insert into catalog.course_slugs values ('physics', @chemistry)";
  check(catalogRows, [
    ["can change, and a draft lets the old one go", "ok", move, dropOld, take],
    ["stays with the course once it was public", "course_slugs_public_check", publish, move, dropOld],
    ["cannot be taken by another course", "course_slugs_pkey", publish, move, take],
    ["cannot be used by another course", "courses_slug_fk", publish, move, setCourse("slug = 'physics'", "chemistry")],
    ["is not deleted while it is used", "courses_slug_fk", "delete from catalog.course_slugs where slug = 'chemistry'"],
    ["is needed", "courses_slug_check", setCourse("slug = null", "chemistry")],
    ["has only small letters, numbers and single dashes", "course_slugs_slug_check", "insert into catalog.course_slugs values ('Physics--1', @physics)"],
    ["never moves to another course", "42501", "update catalog.course_slugs set course_id = @chemistry"],
  ]);
});

describe("the mentors of a course", () => {
  const add = (mentor: string, position: number) =>
    `insert into catalog.course_mentors (course_id, mentor_id, position) values (@physics, @${mentor}, ${position})`;
  check(catalogRows, [
    ["have their own places", "course_mentors_course_id_position_key", add("one", 1), add("two", 1)],
    ["are shown once", "course_mentors_course_id_mentor_id_pk", add("one", 1), add("one", 2)],
  ]);
});

describe("a Teacher's assignment to a course", () => {
  const start = [
    ...catalogRows,
    "insert into identity.users (id, staff_role) values (@teacher, 'teacher')",
    `insert into catalog.course_teachers (course_id, user_id, role_grant, assigned_by)
       select @physics, id, staff_role_grant, @admin from identity.users where id = @teacher`,
  ];
  const set = (values: string) => `update identity.users set ${values} where id = @teacher`;
  const counts = async (...changes: string[]) =>
    (
      await rules.rows(
        ...start,
        ...changes,
        `select from identity.users u join catalog.course_teachers t
           on t.user_id = u.id and t.role_grant = u.staff_role_grant where u.staff_role = 'teacher'`,
      )
    ).length === 1;

  it("counts, also after the account was closed for a while", async () => {
    expect(await counts()).toBe(true);
    expect(await counts(set("status = 'suspended'"), set("status = 'active'"))).toBe(true);
  });

  it("ends when the role is lost, and does not return with it", async () => {
    expect(await counts(set("staff_role = null"))).toBe(false);
    expect(await counts(set("staff_role = null"), set("staff_role = 'teacher'"))).toBe(false);
  });
});

const syllabus = [
  "insert into learning.course_outlines (course_id, qb_class_id) values (@physics, @ssc_class)",
  `insert into learning.course_subjects (id, course_id, subject_id, qb_class_id, position)
     values (@subject, @physics, @ssc_physics, @ssc_class, 1)`,
  `insert into learning.chapters (id, course_subject_id, title, position)
     values (@chapter, @subject, ${TEXT}, 1), (@chapter_2, @subject, ${TEXT}, 2), (@chapter_3, @subject, ${TEXT}, 3)`,
  `insert into learning.lectures (id, chapter_id, title, position) values (@lecture, @chapter, ${TEXT}, 1)`,
];
const addSubject = (subject: string, classId: string) =>
  `insert into learning.course_subjects (course_id, subject_id, qb_class_id, position)
     values (@physics, ${subject}, ${classId}, 2)`;
const remove = (table: string) =>
  `update learning.${table} set removed_at = now(), position = null where removed_at is null`;
const setOutline = (values: string) => `update learning.course_outlines set ${values}`;

describe("a syllabus", () => {
  const all = [remove("lectures"), remove("chapters"), remove("course_subjects")];
  check(syllabus, [
    ["has no subject of another class", "course_subjects_same_class_fk", addSubject("@hsc_physics", "@hsc_class")],
    ["has each subject once", "course_subjects_live_idx", addSubject("@ssc_physics", "@ssc_class")],
    ["does not change its class around its subjects", "course_subjects_same_class_fk", setOutline("qb_class_id = @hsc_class")],
    ["changes its class together with its subjects", "ok", `update learning.course_subjects set subject_id = @hsc_physics, qb_class_id = @hsc_class; ${setOutline("qb_class_id = @hsc_class")}`],
    ["changes its class after everything was removed", "ok", ...all, setOutline("qb_class_id = @hsc_class")],
    ["keeps a subject while it has chapters", "chapters_live_subject_fk", remove("lectures"), remove("course_subjects")],
    ["keeps a chapter while it has lectures", "lectures_live_chapter_fk", remove("chapters")],
    ["adds no lecture to a removed chapter", "lectures_live_chapter_fk", ...all, `insert into learning.lectures (chapter_id, title, position) values (@chapter, ${TEXT}, 5)`],
    ["brings no lecture back without its chapter", "lectures_live_chapter_fk", ...all, "update learning.lectures set removed_at = null, position = 1"],
    ["can have a removed subject again", "ok", ...all, addSubject("@ssc_physics", "@ssc_class")],
    ["can be put in another order at once", "ok", "update learning.chapters set position = 4 - position"],
    ["has one chapter in each place", "chapters_course_subject_id_position_key", "update learning.chapters set position = 1"],
    ["has a place for everything not removed", "lectures_removed_check", "update learning.lectures set position = null"],
    ["has no place for what was removed", "lectures_removed_check", "update learning.lectures set removed_at = now()"],
    ["has a known layout", "course_outlines_layout_check", setOutline("layout = 5")],
    ["is never deleted (lecture)", "42501", "delete from learning.lectures"],
    ["is never deleted (chapter)", "42501", "delete from learning.chapters"],
    ["is never deleted (subject)", "42501", "delete from learning.course_subjects"],
    ["is never deleted (outline)", "42501", "delete from learning.course_outlines"],
  ]);
});

describe("the video of a lecture", () => {
  const part = (provider: string, ref: string, seconds = 60) =>
    `insert into learning.lecture_parts values (@lecture, 1, '${provider}', '${ref}', ${seconds})`;
  check(syllabus, [
    ["is a YouTube id", "ok", part("youtube", "YE7VzlLtp-4")],
    ["is not a link", "lecture_parts_video_ref_check", part("youtube", "https://youtu.be/YE7VzlLtp-4")],
    ["comes from a known place", "lecture_parts_provider_check", part("other", "YE7VzlLtp-4")],
    ["has a length", "lecture_parts_duration_seconds_check", part("youtube", "YE7VzlLtp-4", 0)],
  ]);
});

describe("the weekly class times", () => {
  const whole = setOutline(
    "schedule_starts_on = '2027-01-02', schedule_time = '19:00', schedule_days = 9",
  );
  check(syllabus, [
    ["can be set and removed", "ok", whole, setOutline("schedule_starts_on = null, schedule_time = null, schedule_days = null")],
    ["are complete", "course_outlines_schedule_check", whole, setOutline("schedule_time = null")],
    ["have at least one day", "course_outlines_schedule_days_check", whole, setOutline("schedule_days = 0")],
    ["have no eighth day", "course_outlines_schedule_days_check", whole, setOutline("schedule_days = 128")],
    ["leave alone a time typed by hand", "ok", "update learning.lectures set opens_at = now(), opens_at_by_hand = true"],
    ["know no typed time that is empty", "lectures_by_hand_check", "update learning.lectures set opens_at_by_hand = true"],
  ]);
});

const mentor = (name: string, columns = "", values = "") =>
  `insert into site_content.mentors (id, slug, mentor_subject_id, name, university${columns})
   values (@${name}, '${name}', @mentor_subject, ${TEXT}, ${TEXT}${values})`;
const mentorRows = [
  `insert into site_content.mentor_subjects (id, slug, name) values (@mentor_subject, 'physics', ${TEXT})`,
  file("photo", "mentorPhoto"),
  file("wide", "banner"),
];

describe("a mentor", () => {
  check(mentorRows, [
    ["can wait hidden without a photo", "ok", mentor("tanvir")],
    ["is not shown without a photo", "mentors_photo_check", mentor("tanvir", ", is_hidden", ", false")],
    ["is shown with a photo", "ok", mentor("tanvir", ", is_hidden, photo_file_id", ", false, @photo")],
    ["has a photo made for that", "mentors_photo_file_fk", mentor("tanvir", ", photo_file_id", ", @wide")],
    ["has no script as a link", "mentors_facebook_url_check", mentor("tanvir", ", facebook_url", ", 'javascript:alert(1)'")],
    ["has a safe YouTube link", "mentors_youtube_url_check", mentor("tanvir", ", youtube_url", ", 'http://youtube.com'")],
    ["teaches since a year", "ok", mentor("tanvir", ", teaching_since", ", 2015")],
    ["does not teach since the year 15", "mentors_teaching_since_check", mentor("tanvir", ", teaching_since", ", 15")],
    ["is one Teacher's only profile", "mentors_teacher_user_id_key", mentor("tanvir", ", teacher_user_id", ", @teacher"), mentor("nusrat", ", teacher_user_id", ", @teacher")],
    ["is not deleted", "42501", "delete from site_content.mentors"],
  ]);
});

describe("a banner", () => {
  const banner = (columns: string, values: string) =>
    `insert into site_content.banners (placement, file_id, ${columns}) values ('home', @wide, ${values})`;
  const linksTo = (href: string) => banner("alt, href", `'a', '${href}'`);
  check(mentorRows, [
    ["can lead to a page of this site", "ok", linksTo("/courses")],
    ["can lead to the home page", "ok", linksTo("/")],
    ["can lead to a safe address", "ok", linksTo("https://example.com")],
    ...["javascript:x", "//evil.com", "/\\evil.com", "http://a.b"].map(
      (href): Case => [`does not lead to ${href}`, "banners_href_check", linksTo(href)],
    ),
    ["can take everything from a course", "ok", banner("course_id, ends_at", "@physics, now()")],
    ["has no second link beside its course", "banners_target_check", banner("course_id, href", "@physics, '/courses'")],
    ["has words when it has no course", "banners_target_check", banner("href", "'/courses'")],
    ["has no blank words", "banners_alt_check", banner("alt", "' '")],
    ["uses a picture made for that", "banners_file_fk", linksTo("/").replace("@wide", "@photo")],
    ["lets its picture go when it is deleted", "ok", linksTo("/"), "delete from site_content.banners", giveUp("wide"), "delete from platform.files where id = @wide"],
  ]);
});

describe("the text of the site", () => {
  const setting = (key: string, value = "{}") =>
    `insert into site_content.settings (key, value) values ('${key}', '${value}')`;
  const policy = (key: string) =>
    `insert into site_content.policies (key, content) values ('${key}', '{}')`;
  check([], [
    ["has display settings", "ok", setting("display", '{"home":{"mentors":false}}')],
    ["has no unknown settings", "settings_key_check", setting("courseCard")],
    ["has settings by name", "settings_value_check", setting("display", "[]")],
    ["has the known policies", "ok", policy("refund")],
    ["has no unknown policy", "policies_key_check", policy("cookies")],
    ["keeps its policies", "42501", "delete from site_content.policies"],
  ]);
});

describe("changes that are saved but not on the site yet", () => {
  const start = [...catalogRows, ...syllabus, ...mentorRows, mentor("tanvir")];
  const draft = (table: string, columns: string, values: string, value = "'{}'") =>
    `insert into ${table} (${columns}, value, updated_by) values (${values}, ${value}, @admin)`;
  const tables: [table: string, columns: string, values: string][] = [
    ["catalog.course_drafts", "course_id, part", "@physics, 'content'"],
    ["catalog.grade_drafts", "grade_id", "@ssc"],
    ["learning.outline_drafts", "course_id", "@physics"],
    ["site_content.mentor_drafts", "mentor_id", "@tanvir"],
    ["site_content.drafts", "key", "'display'"],
  ];

  describe.each(tables)("in %s", (table, columns, values) => {
    check(start, [
      ["can be emptied", "ok", draft(table, columns, values), `update ${table} set value = null, version = version + 1`],
      ["keep their row, so a version never starts again", "42501", draft(table, columns, values), `delete from ${table}`],
      ["are an object", `${table.split(".")[1]}_value_check`, draft(table, columns, values, "'[]'")],
    ]);
  });

  check(start, [
    ["have a known part", "course_drafts_part_check", draft("catalog.course_drafts", "course_id, part", "@physics, 'price'")],
    ["belong to a known tab", "drafts_key_check", draft("site_content.drafts", "key", "'x'")],
    ["belong to a syllabus that exists", "outline_drafts_course_id_course_outlines_course_id_fk", draft("learning.outline_drafts", "course_id", "@nothing")],
  ]);
});

describe("all tables together", () => {
  it("point at another module's table only for files", async () => {
    const found = await rules.rows(`
      select k.conrelid::regclass::text as from, k.confrelid::regclass::text as to
      from pg_constraint k
        join pg_class a on a.oid = k.conrelid join pg_class b on b.oid = k.confrelid
      where k.contype = 'f' and a.relnamespace <> b.relnamespace order by 1`);
    expect(found).toEqual(
      ["catalog.courses", "catalog.grades", "site_content.banners", "site_content.mentors"].map(
        (from) => ({ from, to: "platform.files" }),
      ),
    );
  });

  it("give the running API only the rights it needs", async () => {
    const found = await rules.rows(`
      select oid::regclass::text as name, concat(
        case when has_table_privilege(oid, 'select') then 'r' end,
        case when has_table_privilege(oid, 'insert') then 'a' end,
        case when has_table_privilege(oid, 'update') then 'w'
             when has_any_column_privilege(oid, 'update') then '(w)' end,
        case when has_table_privilege(oid, 'delete') then 'd' end,
        case when has_table_privilege(oid, 'truncate') then ' truncate' end) as rights
      from pg_class
      where relkind = 'r' and relnamespace::regnamespace::text
        in ('platform', 'catalog', 'learning', 'site_content')
      order by 1`);
    // r read, a add, w change, (w) change some columns, d delete
    expect(Object.fromEntries(found.map(({ name, rights }) => [name, rights]))).toEqual({
      "catalog.course_drafts": "raw",
      "catalog.course_faqs": "rawd",
      "catalog.course_features": "rawd",
      "catalog.course_mentors": "rawd",
      "catalog.course_slugs": "rad",
      "catalog.course_teachers": "rawd",
      "catalog.courses": "raw",
      "catalog.grade_drafts": "raw",
      "catalog.grades": "ra(w)",
      "learning.chapters": "raw",
      "learning.course_outlines": "raw",
      "learning.course_subjects": "raw",
      "learning.lecture_parts": "rawd",
      "learning.lecture_topics": "rawd",
      "learning.lectures": "raw",
      "learning.outline_drafts": "raw",
      "platform.audit_log": "ra",
      "platform.files": "rawd",
      "site_content.banners": "rawd",
      "site_content.drafts": "raw",
      "site_content.faqs": "rawd",
      "site_content.mentor_drafts": "raw",
      "site_content.mentor_lines": "rawd",
      "site_content.mentor_subjects": "rawd",
      "site_content.mentors": "raw",
      "site_content.policies": "raw",
      "site_content.settings": "rawd",
    });
  });
});
