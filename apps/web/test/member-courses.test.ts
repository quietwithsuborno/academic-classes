import { describe, expect, it } from "vitest";
import type { Answered } from "../src/lib/api/staff-call";
import { giveCourses } from "../src/lib/member-courses";

const yes: Answered<unknown> = { ok: true, data: undefined };
const no: Answered<unknown> = { ok: false, reached: false, code: null, error: null };

describe("giving several courses", () => {
  it("gives all of them, in order", async () => {
    const asked: string[] = [];
    const result = await giveCourses(["a", "b"], async (id) => (asked.push(id), yes));
    expect(result).toEqual({ done: ["a", "b"], failed: null });
    expect(asked).toEqual(["a", "b"]);
  });

  it("stops at the first failure and says what was done", async () => {
    const asked: string[] = [];
    const result = await giveCourses(["a", "b", "c"], async (id) => (asked.push(id), id === "b" ? no : yes));
    expect(result).toMatchObject({ done: ["a"], failed: { id: "b" } });
    expect(asked).toEqual(["a", "b"]);
  });
});
