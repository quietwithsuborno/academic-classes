import type { Invitation, MemberQuery } from "./api/staff-types";
import { normalizeMobile } from "./profile-validation";

/** G-28-এর খোঁজ: API-র query আর কোন তালিকা (`waiting`: যাঁরা এখনো login করেননি) */
export type MemberFilter = MemberQuery & { waiting: boolean };

const roles = ["superAdmin", "subAdmin", "teacher", "editor"] as const satisfies NonNullable<MemberQuery["role"]>[];
export const memberRoles: readonly NonNullable<MemberQuery["role"]>[] = roles;

/** `login` নামটা নেওয়া যায় না: Google থেকে ফেরার ফল ভেবে site ঠিকানা থেকে মুছে দেয় (`api-login.ts`) */
export function readMemberFilter(params: Record<string, string | string[] | undefined>): MemberFilter {
  const one = (name: string) => {
    const value = params[name];
    return (typeof value === "string" && value.trim()) || undefined;
  };
  return {
    search: one("search")?.slice(0, 100),
    role: roles.find((role) => role === one("role")),
    waiting: one("show") === "waiting",
  };
}

/** `?…`, শুধু যা বাছা হয়েছে; কিছু না হলে "" */
export function memberFilterParams({ search, role, waiting }: MemberFilter): string {
  const params = new URLSearchParams();
  if (waiting) params.set("show", "waiting");
  if (role) params.set("role", role);
  if (search) params.set("search", search);
  return params.size > 0 ? `?${params}` : "";
}

/** আমন্ত্রণ অল্প কয়টা আর একসাথে আসে, তাই খোঁজা এখানেই; নিয়ম API-র staff খোঁজার মতো */
export function findInvitations<T extends Pick<Invitation, "email" | "phone" | "role">>(invitations: T[], { search, role }: MemberFilter): T[] {
  const words = search?.toLowerCase();
  const digits = search ? normalizeMobile(search) : "";
  return invitations.filter(
    (one) =>
      (!role || one.role === role) &&
      (!words || one.email.includes(words) || (/^\d+$/.test(digits) && Boolean(one.phone?.includes(digits)))),
  );
}
