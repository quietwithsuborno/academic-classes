import type { MemberDetails, MemberRole } from "./api/staff-types";

type Setting = MemberDetails["permissions"][number];
export type PermissionName = Setting["name"];
type Group = "questionBank" | "courses" | "siteAndMoney";

/** কোন কাজের switch কোন ভাগে। `null`: এর কোনো page এখনো নেই, তাই switch-ও নেই। নতুন কাজ যোগ হলে এখানে না লিখলে typecheck ধরবে। */
const groupOf: Record<PermissionName, Group | null> = {
  "qb.addQuestion": "questionBank",
  "qb.aiImport": "questionBank",
  "qb.reports": "questionBank",
  "qb.approve": "questionBank",
  "qb.deleteQuestion": "questionBank",
  "qb.papers": "questionBank",
  "qb.topics": "questionBank",
  "qb.aiUsage": "questionBank",
  "catalog.editOwnCourse": "courses",
  "catalog.manageCourses": "courses",
  "catalog.deleteCourses": "courses",
  "site.edit": "siteAndMoney",
  "commerce.verifyPayments": "siteAndMoney",
  "identity.manageUsers": null,
};
export const permissionNames = Object.keys(groupOf) as PermissionName[];
const groups: Group[] = ["questionBank", "courses", "siteAndMoney"];

/** `usual`: এই role হলে শুরুতে যা থাকে */
export type MemberSwitch = { name: PermissionName; usual: boolean; allowed: boolean };

export function readSwitches(permissions: Setting[], role: MemberRole): MemberSwitch[] {
  return permissions
    .filter(({ name }) => groupOf[name] !== null)
    // কোর্স শুধু Teacher-কে দেওয়া যায়, বাকিদের "নিজের কোর্স" হয় না
    .filter(({ name }) => name !== "catalog.editOwnCourse" || role === "teacher")
    .map(({ name, setting, allowed }) => ({ name, allowed, usual: setting === "default" ? allowed : setting === "off" }));
}

/** Role যা দেয় তার বাইরে কয়টা কাজ আলাদা করে চালু করা; role বদলালে এগুলো থাকে না */
export const extraPermissions = (permissions: Setting[]) => permissions.filter(({ name, setting }) => setting === "on" && groupOf[name] !== null).length;

/** ভাগ করে, খালি ভাগ বাদে */
export const groupSwitches = (switches: MemberSwitch[]) =>
  groups
    .map((group) => ({
      group,
      switches: permissionNames
        .filter((name) => groupOf[name] === group)
        .flatMap((name) => switches.filter((one) => one.name === name)),
    }))
    .filter(({ switches }) => switches.length > 0);
