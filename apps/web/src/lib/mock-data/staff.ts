// প্রশ্নব্যাংকের staff-এর mock login (QB-1): backend আর admin-এর login আসা পর্যন্ত।
// Student-এর login (`auth.ts`) থেকে আলাদা cookie, তাই একই browser-এ দুটোই চালু রাখা যায়:
//   mock_staff = কোন role-এ login ("superAdmin" | "subAdmin" | "teacher" | "editor"); না থাকলে staff নেই
// বদলানো যায় development-এর Mock panel থেকে (A-4)। Backend এলে: session থেকে `/staff/me` (role + permission)।

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { routes } from "@/config/site";
import { getSession } from "@/lib/api/session";
import type { QbCatalog, QbPermission, StaffRole, StaffUser } from "@/lib/types";
import { getMockQbCatalog } from "./question-bank-catalog";

export const MOCK_STAFF_COOKIE = "mock_staff";

export const STAFF_ROLES: readonly StaffRole[] = ["superAdmin", "subAdmin", "teacher", "editor"];

export function isStaffRole(value: unknown): value is StaffRole {
  return typeof value === "string" && (STAFF_ROLES as readonly string[]).includes(value);
}

const ALL_PERMISSIONS: QbPermission[] = ["addQuestion", "aiImport", "approve", "reports", "papers", "topics", "aiUsage"];

/**
 * প্রতিটা role-এর mock account। Super Admin-এর সব permission; বাকিদেরটা নমুনা — আসলে Super Admin প্রত্যেককে
 * আলাদা করে দেবেন (FR-ROLE-19–23, D-245)। নাম বানানো (বাস্তব মানুষ না)।
 */
export const mockStaffUsers: Record<StaffRole, StaffUser> = {
  superAdmin: { id: "stf_001", name: "[Super Admin]", avatarUrl: null, role: "superAdmin", permissions: ALL_PERMISSIONS },
  subAdmin: {
    id: "stf_002",
    name: "নাসরিন আক্তার",
    avatarUrl: null,
    role: "subAdmin",
    permissions: ["addQuestion", "aiImport", "approve", "reports"],
  },
  teacher: {
    id: "stf_003",
    name: "মাহফুজ রহমান",
    avatarUrl: null,
    role: "teacher",
    permissions: ["addQuestion", "aiImport", "reports", "papers"],
    // তাঁকে দেওয়া course: এইচএসসি পদার্থবিজ্ঞান (১ম আর ২য় পত্র)। Backend-এ course-এর দায়িত্ব থেকে আসবে।
    subjectIds: ["phy1", "phy2"],
  },
  // Editor-এর "reports": শিক্ষার্থীর বলা ভুল ঠিক করার দায়িত্ব যিনি প্রশ্ন যোগ করেছেন তাঁর (FR-QB-21, D-245), তাই Q-05 খোলে (D-256)
  editor: { id: "stf_004", name: "তাসলিমা খাতুন", avatarUrl: null, role: "editor", permissions: ["addQuestion", "aiImport", "reports"] },
};

/** Login করা staff (না থাকলে null)। API থাকলে role আর permission আসল session থেকে, Mock panel-এর role ধরা হয় না। */
export async function getMockStaff(): Promise<StaffUser | null> {
  const session = await getSession();
  if (session) {
    const { user } = session;
    if (!user?.staff) return null;
    const allowed = new Set<string>(user.staff.permissions);
    return {
      id: user.id,
      name: user.name,
      avatarUrl: user.avatarUrl,
      role: user.staff.role,
      permissions: ALL_PERMISSIONS.filter((permission) => allowed.has(`qb.${permission}`)),
    };
  }
  const role = (await cookies()).get(MOCK_STAFF_COOKIE)?.value;
  return isStaffRole(role) ? mockStaffUsers[role] : null;
}

export function hasQbPermission(user: StaffUser, permission: QbPermission): boolean {
  return user.permissions.includes(permission);
}

/** এই বিষয়ে কাজ করতে পারেন কিনা (Teacher শুধু নিজের course-এর বিষয়ে) */
export function qbSubjectAllowed(user: StaffUser, subjectId: string): boolean {
  return !user.subjectIds || user.subjectIds.includes(subjectId);
}

/** শ্রেণি → বিষয়ের তালিকা থেকে যেগুলোতে কাজ করতে পারেন না সেগুলো বাদ (শ্রেণিও, যদি তার কোনো বিষয় না থাকে) */
export function qbCatalogFor(user: StaffUser, catalog: QbCatalog): QbCatalog {
  if (!user.subjectIds) return catalog;
  const subjects = catalog.subjects.filter((subject) => qbSubjectAllowed(user, subject.id));
  return { classes: catalog.classes.filter((item) => subjects.some((subject) => subject.classId === item.id)), subjects };
}

/** Login করা staff যে শ্রেণি/বিষয়ে কাজ করতে পারেন (page-এর select আর server action-এর যাচাই দুটোতেই) */
export async function getMockQbCatalogForStaff(): Promise<QbCatalog> {
  const [user, catalog] = await Promise.all([getMockStaff(), getMockQbCatalog()]);
  return user ? qbCatalogFor(user, catalog) : catalog;
}

/** Super Admin-এর সেভ সরাসরি bank-এ; বাকিদের প্রশ্ন অনুমোদনে (Q-04) যায় (D-246, D-249) */
export function savesDirectly(user: StaffUser): boolean {
  return user.role === "superAdmin";
}

/**
 * প্রশ্নব্যাংকের পাহারা: staff না হলে home-এ। Permission দিলে সেটা না থাকলে প্রশ্নব্যাংকের ড্যাশবোর্ডে।
 * Student portal-এর `requireStudent()`-এর মতো layout আর প্রতিটা page নিজে ডাকে (layout নতুন page-এ আবার চলে না)।
 */
export async function requireStaff(permission?: QbPermission): Promise<StaffUser> {
  const user = await getMockStaff();
  if (!user) redirect(routes.home);
  if (permission && !hasQbPermission(user, permission)) redirect(routes.questionBank);
  return user;
}
