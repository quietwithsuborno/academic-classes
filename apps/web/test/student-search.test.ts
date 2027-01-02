import { describe, expect, it, vi } from "vitest";
import { routes } from "@/config/site";
import { adminHome } from "@/lib/api/staff";
import { readStudentFilter, studentFilterParams, studentQuery } from "@/lib/student-search";

vi.mock("@/lib/api/session", () => ({}));

describe("the search of students", () => {
  it("reads what it writes in the address, and ignores what it does not know", () => {
    const filter = { search: "রহিম @x", onlyClosed: true };
    expect(readStudentFilter(Object.fromEntries(new URLSearchParams(studentFilterParams(filter))))).toEqual(filter);
    expect(readStudentFilter({ search: ["a", "b"], show: "x", status: "suspended" })).toEqual({ onlyClosed: false });
    expect(studentFilterParams({ search: "", onlyClosed: false })).toBe("");
  });

  it("asks the API only what it accepts", () => {
    expect(readStudentFilter({ search: " a " }).search).toBeUndefined();
    expect(readStudentFilter({ search: "a".repeat(200) }).search).toHaveLength(100);
    expect(studentQuery({ onlyClosed: true })).toEqual({ search: undefined, status: "suspended" });
    expect(studentQuery({ search: "ab", onlyClosed: false })).toEqual({ search: "ab", status: undefined });
  });
});

describe("where Admin opens", () => {
  it("is the first part of the menu that this person works on", () => {
    expect(adminHome(["identity.manageUsers"])).toBe(routes.staffStudents);
    expect(adminHome(["catalog.manageCourses", "identity.manageUsers"])).toBe(routes.staffStudents);
    expect(adminHome(["commerce.verifyPayments", "identity.manageUsers"])).toBe(routes.staffPayments);
    expect(adminHome(["qb.addQuestion"])).toBeNull();
  });
});
