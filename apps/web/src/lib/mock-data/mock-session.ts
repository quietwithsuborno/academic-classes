// Mock account-এর cookie বসানো/মোছা আর mock-এর setting (A-4, D-05): login popup, logout আর
// development-এর Mock panel — সবাই এখান থেকে। ("use server" না: এখানকার function সরাসরি browser থেকে
// ডাকা যায় না, শুধু server action-এর ভেতর থেকে।)
//
// Setting-এর cookie (logout-এ মোছে না; "সব mock data মুছে ফেলো"-তে মোছে):
//   mock_login_as     = Google button চাপলে কোন account ("user"/"student"); না থাকলে `auth.ts`-এর MOCK_LOGIN_AS
//   mock_device_limit = student-এর login-এ A-05 ("on"/"off"); না থাকলে `auth.ts`-এর MOCK_DEVICE_LIMIT
// Backend এলে এই file পুরোটা বাদ যাবে।

import { cookies } from "next/headers";
import { getSession } from "@/lib/api/session";
import {
  MOCK_AUTH_COOKIE,
  MOCK_CART_COOKIE,
  MOCK_DEVICE_LIMIT,
  MOCK_ENROLLED_COOKIE,
  MOCK_LOGIN_AS,
  isMockAccount,
  mockAccountSeed,
  type MockAccount,
} from "./auth";
import { MOCK_DEVICE_CHANGES_COOKIE } from "./devices";
import { MOCK_EXAM_COOKIE_PREFIX } from "./exam-submission";
import { MOCK_PRACTICE_COOKIE_PREFIX } from "./practice";
import { MOCK_HOMEWORK_COOKIE_PREFIX } from "./homework";
import { MOCK_REVIEW_COOKIE_PREFIX } from "./reviews-state";
import { MOCK_LECTURE_COOKIE_PREFIX } from "./lecture-watch-state";
import { MOCK_LIVE_COOKIE } from "./live-class-state";
import { MOCK_ORDERS_COOKIE, MOCK_PURCHASE_COOKIE } from "./purchase-state";
import { MOCK_PAGES_COOKIE } from "./pages-state";
import { MOCK_NOTIF_READ_COOKIE } from "./notifications-state";
import { MOCK_STUDY_COOKIE_PREFIX } from "./study-state";
import { MOCK_PROFILE_COOKIE, mockProfileSeed } from "./profile";
import { MOCK_STAFF_COOKIE } from "./staff";
import { MOCK_QB_BANK_COOKIE, MOCK_QB_SENT_COOKIE } from "./question-bank";
import { MOCK_QB_AI_COOKIE } from "./question-bank-ai";
import { MOCK_QB_TOPICS_COOKIE } from "./question-bank-catalog";
import { MOCK_QB_PAPERS_COOKIE } from "./question-bank-papers";
import { MOCK_QB_REPORTS_COOKIE } from "./question-bank-reports";
import { MOCK_QB_REVIEW_COOKIE } from "./question-bank-review";

export const mockCookieOptions = { path: "/", maxAge: 60 * 60 * 24 * 30, sameSite: "lax", httpOnly: true } as const;

export const MOCK_LOGIN_AS_COOKIE = "mock_login_as";
export const MOCK_DEVICE_LIMIT_COOKIE = "mock_device_limit";

/**
 * Mock panel দেখানো আর তার server action চলবে কি না: `npm run dev`-এ সবসময়; production build-এ শুধু
 * env `MOCK_PANEL=1` দিলে (যেমন client-কে demo দেখানোর deploy)। আসল site-এ থাকবে না।
 */
export function isMockPanelEnabled(): boolean {
  return process.env.NODE_ENV === "development" || process.env.MOCK_PANEL === "1";
}

export type MockSettings = { loginAs: MockAccount; deviceLimit: boolean };

export async function getMockSettings(): Promise<MockSettings> {
  const store = await cookies();
  const loginAs = store.get(MOCK_LOGIN_AS_COOKIE)?.value;
  const deviceLimit = store.get(MOCK_DEVICE_LIMIT_COOKIE)?.value;
  return {
    loginAs: isMockAccount(loginAs) ? loginAs : MOCK_LOGIN_AS,
    deviceLimit: deviceLimit === "on" ? true : deviceLimit === "off" ? false : MOCK_DEVICE_LIMIT,
  };
}

/**
 * Mock account-এ login-এর cookie: শুরুর cart/enrolled আর A-04-এর তথ্য। `profilePopup` = false হলে
 * A-04 popup আসে না (Mock panel-এর সরাসরি বদল)।
 */
export async function setMockAccountCookies(account: MockAccount, { profilePopup }: { profilePopup: boolean }) {
  const store = await cookies();
  const seed = mockAccountSeed[account];
  const { popupPending, ...seedRecord } = mockProfileSeed[account];
  // API থাকলে নামটা আসল account-এর
  const realName = (await getSession())?.user?.name;
  const profile = realName ? { ...seedRecord.profile, fullName: realName } : seedRecord.profile;
  store.set(MOCK_AUTH_COOKIE, account, mockCookieOptions);
  store.set(MOCK_ENROLLED_COOKIE, seed.enrolled.join(","), mockCookieOptions);
  store.set(MOCK_CART_COOKIE, seed.cart.join(","), mockCookieOptions);
  // অর্ডার: cookie না থাকলে account-এর নমুনা (`orders.ts`)
  store.delete(MOCK_ORDERS_COOKIE);
  store.delete(MOCK_NOTIF_READ_COOKIE);
  store.set(
    MOCK_PROFILE_COOKIE,
    JSON.stringify({ profile, popupPending: profilePopup && popupPending }),
    mockCookieOptions
  );
  return { status: seed.enrolled.length > 0 ? ("student" as const) : ("user" as const), profilePending: profilePopup && popupPending };
}

/** Logout: account-এর cookie মোছে; device-এর বাকি আর setting থাকে (A-B23) */
export async function clearMockAccountCookies() {
  const store = await cookies();
  for (const name of [MOCK_AUTH_COOKIE, MOCK_ENROLLED_COOKIE, MOCK_CART_COOKIE, MOCK_PROFILE_COOKIE, MOCK_ORDERS_COOKIE, MOCK_NOTIF_READ_COOKIE]) store.delete(name);
  for (const { name } of store.getAll()) if ([MOCK_HOMEWORK_COOKIE_PREFIX, MOCK_REVIEW_COOKIE_PREFIX, MOCK_EXAM_COOKIE_PREFIX, MOCK_PRACTICE_COOKIE_PREFIX, MOCK_LECTURE_COOKIE_PREFIX, MOCK_STUDY_COOKIE_PREFIX].some((prefix) => name.startsWith(prefix))) store.delete(name);
}

/** সব mock data শুরু থেকে: account, device-এর বাকি, setting */
export async function clearAllMockCookies() {
  await clearMockAccountCookies();
  const store = await cookies();
  for (const name of [MOCK_DEVICE_CHANGES_COOKIE, MOCK_LOGIN_AS_COOKIE, MOCK_DEVICE_LIMIT_COOKIE, MOCK_LIVE_COOKIE, MOCK_PURCHASE_COOKIE, MOCK_PAGES_COOKIE, MOCK_STAFF_COOKIE, MOCK_QB_SENT_COOKIE, MOCK_QB_BANK_COOKIE, MOCK_QB_REVIEW_COOKIE, MOCK_QB_REPORTS_COOKIE, MOCK_QB_PAPERS_COOKIE, MOCK_QB_AI_COOKIE, MOCK_QB_TOPICS_COOKIE]) store.delete(name);
}
