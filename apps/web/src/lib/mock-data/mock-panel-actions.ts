"use server";

import { cookies } from "next/headers";
import { isMockAccount } from "./auth";
import { DEVICE_CHANGE_LIMIT, MOCK_DEVICE_CHANGES_COOKIE } from "./devices";
import { MOCK_LIVE_COOKIE, isMockLiveState, serializeMockLive } from "./live-class-state";
import { MOCK_PURCHASE_COOKIE, isMockBkashResult, serializeMockPurchase } from "./purchase-state";
import { MOCK_PAGES_COOKIE, isMockPageFlag, parseMockPages, serializeMockPages } from "./pages-state";
import { MOCK_STAFF_COOKIE, isStaffRole } from "./staff";
import {
  MOCK_DEVICE_LIMIT_COOKIE,
  MOCK_LOGIN_AS_COOKIE,
  clearAllMockCookies,
  clearMockAccountCookies,
  isMockPanelEnabled,
  mockCookieOptions,
  setMockAccountCookies,
} from "./mock-session";

// Development-এর Mock panel-এর কাজ (A-4, D-05)। Server action বাইরে থেকেও ডাকা যায়, তাই প্রতিটাতে আগে
// `isMockPanelEnabled()` — আসল site-এ এগুলো কিছুই করে না। Input-ও আবার যাচাই।

const settingOptions = { ...mockCookieOptions, maxAge: 60 * 60 * 24 * 365 };

/** Google button চাপলে কোন mock account-এ login */
export async function mockSetLoginAs(account: string): Promise<void> {
  if (!isMockPanelEnabled() || !isMockAccount(account)) return;
  (await cookies()).set(MOCK_LOGIN_AS_COOKIE, account, settingOptions);
}

/** Student-এর login-এ A-05 (device-এর সীমা) চালু/বন্ধ */
export async function mockSetDeviceLimit(on: boolean): Promise<void> {
  if (!isMockPanelEnabled()) return;
  (await cookies()).set(MOCK_DEVICE_LIMIT_COOKIE, on ? "on" : "off", settingOptions);
}

/** Device বদলানোর বাকি আবার শুরুর মানে (২) */
export async function mockResetDeviceChanges(): Promise<void> {
  if (!isMockPanelEnabled()) return;
  (await cookies()).set(MOCK_DEVICE_CHANGES_COOKIE, String(DEVICE_CHANGE_LIMIT), settingOptions);
}

/** Popup ছাড়া সরাসরি অবস্থা বদল: visitor = logout; user/student = সেই account-এর শুরুর data (A-04, A-05 আসে না) */
export async function mockSwitchAccount(target: string): Promise<void> {
  if (!isMockPanelEnabled()) return;
  if (target === "visitor") await clearMockAccountCookies();
  else if (isMockAccount(target)) await setMockAccountCookies(target, { profilePopup: false });
}

/** সব mock data মুছে শুরু থেকে (visitor, শুরুর setting, বাকি ২) */
export async function mockResetAll(): Promise<void> {
  if (!isMockPanelEnabled()) return;
  await clearAllMockCookies();
}

/** D-15 লাইভ ক্লাসের অবস্থা (client-কে সব screen দেখাতে): auto = আসল সময় থেকে */
export async function mockSetLive(state: string, chatClosed: boolean, videoFail: boolean): Promise<void> {
  if (!isMockPanelEnabled() || !isMockLiveState(state)) return;
  (await cookies()).set(
    MOCK_LIVE_COOKIE,
    serializeMockLive({ state, chatClosed: chatClosed === true, videoFail: videoFail === true }),
    settingOptions
  );
}

/** C-01–C-04 (client-কে সব screen দেখাতে): bKash-এর ফল, দাম বদলেছে, bKash বন্ধ */
export async function mockSetPurchase(bkashResult: string, priceChanged: boolean, bkashDown: boolean): Promise<void> {
  if (!isMockPanelEnabled() || !isMockBkashResult(bkashResult)) return;
  (await cookies()).set(
    MOCK_PURCHASE_COOKIE,
    serializeMockPurchase({ bkashResult, priceChanged: priceChanged === true, bkashDown: bkashDown === true }),
    settingOptions
  );
}

/** P-13–P-17 (client-কে সব screen দেখাতে): একটা flag চালু/বন্ধ */
export async function mockTogglePageFlag(flag: string): Promise<void> {
  if (!isMockPanelEnabled() || !isMockPageFlag(flag)) return;
  const store = await cookies();
  const settings = parseMockPages(store.get(MOCK_PAGES_COOKIE)?.value);
  store.set(MOCK_PAGES_COOKIE, serializeMockPages({ ...settings, [flag]: !settings[flag] }), settingOptions);
}

/** প্রশ্নব্যাংকের staff (QB-1): কোন role-এ login; "none" = staff নেই */
export async function mockSetStaff(role: string): Promise<void> {
  if (!isMockPanelEnabled()) return;
  const store = await cookies();
  if (role === "none") store.delete(MOCK_STAFF_COOKIE);
  else if (isStaffRole(role)) store.set(MOCK_STAFF_COOKIE, role, settingOptions);
}
