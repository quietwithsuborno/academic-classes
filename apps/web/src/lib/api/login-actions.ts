"use server";

import { getLocale } from "next-intl/server";
import { defaultLocale, isLocale } from "@/i18n/config";
import { buildDeviceLimitPrompt } from "@/lib/mock-data/devices";
import { getMockSettings, setMockAccountCookies } from "@/lib/mock-data/mock-session";
import type { DeviceLimitPrompt, LoginResult } from "@/lib/types";
import { getSession, serverApi, usesApi } from "./session";

/**
 * Google থেকে সফল হয়ে ফেরার পর। কে login করা তা API-র session থেকে; কোর্স, cart আর প্রোফাইলের তথ্য এখনো mock,
 * তাই নতুন login-এ সেগুলো শুরু থেকে বসে। আসলে login না থাকলে null।
 */
export async function completeApiLogin(): Promise<Exclude<LoginResult, { status: "device-limit" }> | null> {
  const user = (await getSession())?.user;
  if (!user) return null;
  // Staff-কে শিক্ষার্থীর তথ্যের popup (A-04) দেখানো হয় না
  if (user.staff) return { ...(await setMockAccountCookies("user", { profilePopup: false })), isStaff: true };
  return setMockAccountCookies((await getMockSettings()).loginAs, { profilePopup: true });
}

/** A-05-এর তালিকা, মাঝপথে আটকে থাকা login-এর জন্য; সেই login-এর সময় পেরোলে null */
export async function getPendingDevices(): Promise<DeviceLimitPrompt | null> {
  if (!usesApi()) return null;
  const locale = await getLocale();
  try {
    const { data } = await (await serverApi()).GET("/api/v1/auth/pending-device");
    if (!data?.changes) return null;
    return await buildDeviceLimitPrompt(isLocale(locale) ? locale : defaultLocale, data.devices, data.changes);
  } catch (error) {
    console.error("The devices could not be loaded", error);
    return null;
  }
}
