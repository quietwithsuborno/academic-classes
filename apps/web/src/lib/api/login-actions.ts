"use server";

import { getLocale } from "next-intl/server";
import { getAuth } from "@/lib/auth";
import { defaultLocale, isLocale } from "@/i18n/config";
import { buildDeviceLimitPrompt } from "@/lib/mock-data/devices";
import type { DeviceLimitPrompt, LoginResult } from "@/lib/types";
import { getSession, serverApi, usesApi } from "./session";

/**
 * Google থেকে সফল হয়ে ফেরার পর: কে login করা আর তার কোর্স আছে কি না, সব API থেকে। তথ্যের popup (A-04) আসে না,
 * কারণ সেগুলো রাখার API এখনো নেই। আসলে login না থাকলে null।
 */
export async function completeApiLogin(): Promise<Exclude<LoginResult, { status: "device-limit" }> | null> {
  const [session, { status }] = await Promise.all([getSession(), getAuth()]);
  if (!session?.user || status === "visitor") return null;
  return { status, profilePending: false, isStaff: Boolean(session.user.staff) };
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
