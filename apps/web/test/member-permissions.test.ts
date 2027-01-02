import { describe, expect, it } from "vitest";
import { extraPermissions, groupSwitches, permissionNames, readSwitches } from "@/lib/member-permissions";
import bn from "../messages/bn.json";
import en from "../messages/en.json";

const all = permissionNames.map((name) => ({ name, setting: "default" as const, allowed: false }));

describe("the switches of one staff member", () => {
  it("knows what the role starts with", () => {
    const read = (setting: "default" | "on" | "off", allowed: boolean) => readSwitches([{ name: "qb.papers", setting, allowed }], "editor")[0]?.usual;
    expect([read("default", true), read("default", false), read("on", true), read("off", false)]).toEqual([true, false, false, true]);
  });

  it("offers own courses only to a Teacher, and student accounts to everyone", () => {
    const names = (role: "teacher" | "editor") => readSwitches(all, role).map(({ name }) => name);
    expect(names("teacher")).toContain("catalog.editOwnCourse");
    expect(names("editor")).not.toContain("catalog.editOwnCourse");
    expect(names("teacher")).toContain("identity.manageUsers");
    expect(names("editor")).toContain("identity.manageUsers");
  });

  it("counts only what was switched on beyond the role", () => {
    const of = (name: (typeof permissionNames)[number], setting: "default" | "on" | "off", allowed: boolean) => ({ name, setting, allowed });
    expect(extraPermissions([of("qb.papers", "on", true), of("qb.reports", "default", true), of("qb.aiImport", "off", false)])).toBe(1);
  });

  it("loses no switch when grouping, and leaves out empty groups", () => {
    const switches = readSwitches(all, "teacher");
    expect(groupSwitches(switches).flatMap((group) => group.switches)).toHaveLength(switches.length);
    expect(groupSwitches(switches.filter(({ name }) => name === "site.edit")).map(({ group }) => group)).toEqual(["siteAndMoney"]);
  });

  it("has a name for every permission in both languages", () => {
    for (const { MemberAdmin } of [bn, en]) {
      const names: Record<string, Record<string, string>> = MemberAdmin.switches.names;
      for (const permission of permissionNames) {
        const [area = "", name = ""] = permission.split(".");
        expect(names[area]?.[name], permission).toBeTruthy();
      }
    }
  });
});
