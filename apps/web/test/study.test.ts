import { beforeEach, describe, expect, it, vi } from "vitest";
import { lectureStatus } from "@/lib/course-learning";
import { getCourseStudy, getStudentGrade } from "@/lib/study";

const api = vi.hoisted(() => ({ answer: undefined as unknown, profile: undefined as unknown }));
vi.mock("@/lib/api/me", () => ({ loadMyCourse: async () => api.answer, loadMyCourses: async () => api.answer, loadMyProfile: async () => api.profile }));
vi.mock("@/lib/api/session", () => ({ usesApi: () => true }));
vi.mock("@/lib/public-site", () => ({ getCourses: async () => [], getGrades: async () => [{ id: "1", slug: "ssc" }, { id: "2", slug: "hsc" }] }));
vi.mock("@/lib/mock-data/profile", () => ({ getMockProfile: async () => null }));

const NOW = Date.parse("2026-12-29T12:00:00Z");
const PAST = "2026-12-28T13:00:00.000Z";
const FUTURE = "2026-12-30T13:00:00.000Z";
type Row = { isFree?: boolean; opensAt?: string | null; parts?: number };

/** What the student sees at each lecture of a course with this layout */
async function statuses(layout: number, rows: Row[]) {
  const lectures = rows.map(({ isFree = false, opensAt = null, parts = 1 }, index) => ({
    id: `lecture-${index}`,
    title: { bn: "লেকচার" },
    isFree,
    opensAt,
    parts,
    topics: [],
    durationSeconds: 600,
  }));
  const chapters = [{ id: "chapter", title: { bn: "অধ্যায়" }, lectures }];
  const subjects = [{ id: "subject", name: { bn: "গণিত" }, chapters }];
  api.answer = { state: "ok", data: { slug: "math", title: { bn: "গণিত" }, syllabus: { layout, subjects } } };
  const study = await getCourseStudy("math");
  if (study.state !== "ok") throw new Error("no course");
  const [subject] = study.data.learning.subjects;
  return subject.chapters[0].lectures.map((lecture) => lectureStatus(study.data.learning, subject, lecture, NOW));
}

describe("the lectures of a course from the API", () => {
  beforeEach(() => void (api.answer = undefined));

  it("open on their date, and a free one before it", async () =>
    expect(await statuses(3, [{ opensAt: PAST }, { opensAt: FUTURE }, { opensAt: FUTURE, isFree: true }])).toEqual([
      "open",
      "scheduled",
      "open",
    ]));
  it("stay closed while a dated course has no date for them", async () =>
    expect(await statuses(3, [{ opensAt: null }, { opensAt: null, isFree: true }])).toEqual(["scheduled", "open"]));
  it.each([1, 2, 4])("are all open in layout %i, where the API has no order or live class yet", async (layout) =>
    expect(await statuses(layout, [{}, {}, {}])).toEqual(["open", "open", "open"]));
  it("are not open without a video", async () => expect(await statuses(1, [{ parts: 0 }])).toEqual(["scheduled"]));

  it("are not shown as an empty course when they could not be loaded", async () => {
    api.answer = { state: "failed" };
    expect(await getCourseStudy("math")).toEqual({ state: "failed" });
  });
});

describe("the class of a student", () => {
  const inCourse = [{ gradeSlug: "ssc" }] as Parameters<typeof getStudentGrade>[0];

  it("is the one they chose, whatever their courses are", async () => {
    api.profile = { state: "ok", data: { grade: { id: "2" } } };
    expect(await getStudentGrade(inCourse)).toBe("hsc");
  });
  it.each([
    ["none was chosen", { state: "ok", data: { grade: null } }],
    ["the chosen one is hidden", { state: "ok", data: { grade: { id: "3" } } }],
    ["it could not be loaded", { state: "failed" }],
  ])("is that of the first course when %s", async (_, profile) => {
    api.profile = profile;
    expect(await getStudentGrade(inCourse)).toBe("ssc");
    expect(await getStudentGrade([])).toBeNull();
  });
});
