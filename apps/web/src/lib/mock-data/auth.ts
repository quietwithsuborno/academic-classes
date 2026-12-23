// Mock login অবস্থা আর account-এর data: backend ও আসল Google login আসা পর্যন্ত।
// সব থাকে cookie-তে (D-114, D-123), তাই server প্রথম render-এই সঠিক দেখায় (header-এর cart-এর সংখ্যা-সহ):
//   mock_auth     = কোন mock account-এ login ("user" বা "student"); না থাকলে visitor
//   mock_cart     = cart-এ থাকা course-এর slug, কমা দিয়ে
//   mock_enrolled = enrolled course-এর slug (কেনা বা ফ্রি এনরোল), কমা দিয়ে
//   mock_profile  = A-04-এর তথ্য আর popup বাকি কি না (JSON) — `profile.ts`
// অবস্থা হিসাব হয় data থেকে (spec D-B17): login করা + অন্তত একটা enrolled course = student, নাহলে user।
//
// Google button চাপলে কোন mock account-এ login, তা নিচের MOCK_LOGIN_AS-এ:
//   "user"    = নতুন account, কোনো কোর্স নেই (ফ্রি এনরোল বা কিনলে student হয়ে যায়)
//   "student" = আগে থেকে কোর্স আছে (নমুনা enrolled/cart নিচে) → login-এর পর Dashboard
// MOCK_DEVICE_LIMIT = true হলে student-এর Google login "তৃতীয় device" ধরা হয় → A-05 popup (`devices.ts`)।
// দুটোই শুধু শুরুর মান: development-এ বাঁ পাশের "Mock" panel থেকে বদলানো যায় (cookie, `mock-session.ts`, A-4)।

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { routes } from "@/config/site";
import { getSession } from "@/lib/api/session";
import type { AuthState, AuthUser, LoggedInStatus } from "@/lib/types";

export const MOCK_AUTH_COOKIE = "mock_auth";
export const MOCK_CART_COOKIE = "mock_cart";
export const MOCK_ENROLLED_COOKIE = "mock_enrolled";

/** Google button চাপলে এই mock account-এ login ("user" বা "student") */
export const MOCK_LOGIN_AS: LoggedInStatus = "user";

/** Student-এর login-এ device-এর সীমার popup (A-05) আসবে কি না; user-এ কখনো আসে না (A-B20) */
export const MOCK_DEVICE_LIMIT = true;

/** কোন mock account; নাম আর শুরুর data */
export type MockAccount = LoggedInStatus;

export const mockUsers: Record<MockAccount, AuthUser> = {
  user: { id: "usr_001", name: "তানিয়া ইসলাম", avatarUrl: null },
  student: { id: "stu_001", name: "রাফি আহমেদ", avatarUrl: null },
};

/**
 * Login-এর সময় account-এর শুরুর data। Student-এর নমুনা: ৪টা চলমান কোর্স (চার রকম Layout, D-09) (Dashboard-এর "চালিয়ে যাও" আর
 * আমার কোর্স-এ একাধিক card দেখাতে, wireframe-এর মতো), একটা cart-এ। পুরোনো কোর্স আলাদা (`enrolled-courses.ts`)।
 */
export const mockAccountSeed: Record<MockAccount, { enrolled: string[]; cart: string[] }> = {
  user: { enrolled: [], cart: [] },
  student: {
    enrolled: ["ssc-physics-full-course", "ssc-general-math", "ssc-english-grammar", "ssc-science-combo"],
    cart: ["hsc-physics-1st-paper"],
  },
};

export function isMockAccount(value: unknown): value is MockAccount {
  return value === "user" || value === "student";
}

export function parseSlugList(value: string | undefined): string[] {
  return value ? value.split(",").filter(Boolean) : [];
}

/**
 * Login করা mock account (না থাকলে null) — cart/enrolled-এর জন্য। API থাকলে login আছে কি না তা আসল session থেকে;
 * কোর্স আর cart তখনও এই cookie-গুলোতে (Enrollment-এর backend, ধাপ ৩)।
 */
export async function getMockAccount(): Promise<{ account: MockAccount; enrolled: string[]; cart: string[] } | null> {
  const session = await getSession();
  if (session && !session.user) return null;
  const store = await cookies();
  const saved = store.get(MOCK_AUTH_COOKIE)?.value;
  const account = isMockAccount(saved) ? saved : session ? "user" : null;
  if (!account) return null;
  return {
    account,
    enrolled: parseSlugList(store.get(MOCK_ENROLLED_COOKIE)?.value),
    cart: parseSlugList(store.get(MOCK_CART_COOKIE)?.value),
  };
}

/**
 * D-12-এ বদলানো নাম header-এও দেখাতে: `mock_profile` cookie-র পূর্ণ নাম (না থাকলে Google-এর নাম)।
 * `profile.ts` এই file import করে, তাই এখানে শুধু নামটা পড়া (ঘুরপাক import এড়াতে)।
 */
function nameFromProfileCookie(value: string | undefined): string | null {
  if (!value) return null;
  try {
    const name: unknown = (JSON.parse(value) as { profile?: { fullName?: unknown } }).profile?.fullName;
    return typeof name === "string" && name.trim() !== "" ? name : null;
  } catch {
    return null;
  }
}

/** কে login করা: API থাকলে আসল session, না থাকলে mock account। "student" কি না তা এখনো mock। */
export async function getMockAuth(): Promise<AuthState> {
  const data = await getMockAccount();
  if (!data) return { status: "visitor" };
  const user = (await getSession())?.user;
  const base = user ? { id: user.id, name: user.name, avatarUrl: user.avatarUrl } : mockUsers[data.account];
  const name = nameFromProfileCookie((await cookies()).get("mock_profile")?.value) ?? base.name;
  return { status: data.enrolled.length > 0 ? "student" : "user", user: { ...base, name } };
}

/** Header-এর cart-এর সংখ্যা (visitor-এ ০); backend এলে `/cart` */
export async function getMockCartCount(): Promise<number> {
  return (await getMockAccount())?.cart.length ?? 0;
}

/**
 * Student portal-এর পাহারা (D-B17 #2, D-135): student না হলে (visitor বা কোর্স নেই এমন user) কোর্সের তালিকায়
 * (P-02) পাঠায়। শুধু button লুকানো যথেষ্ট না, তাই server-এ — portal-এর layout আর প্রতিটা page নিজে ডাকে
 * (layout নতুন page-এ গেলে আবার চলে না, Next.js-এর authentication guide)। Backend এলে session যাচাই।
 */
export async function requireStudent(): Promise<AuthUser> {
  const auth = await getMockAuth();
  if (auth.status !== "student") redirect(routes.courses);
  return auth.user;
}
