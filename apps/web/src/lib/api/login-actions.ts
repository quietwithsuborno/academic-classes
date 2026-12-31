"use server";

import { cookies } from "next/headers";
import { getLocale } from "next-intl/server";
import { getAuth } from "@/lib/auth";
import { defaultLocale, isLocale } from "@/i18n/config";
import { buildDeviceLimitPrompt } from "@/lib/mock-data/devices";
import type { DeviceLimitPrompt, LoginResult } from "@/lib/types";
import { MASCOT_PROMPT_COOKIE } from "./mascot-prompt";
import { getSession, serverApi, usesApi } from "./session";
import { staffHome } from "./staff";

/**
 * Google থেকে সফল হয়ে ফেরার পর: কে login করা আর তার কোর্স আছে কি না, সব API থেকে। তথ্যের popup-এর (A-04)
 * জায়গায় শুধু চরিত্র বাছা আসে (D-304), কারণ বাকি তথ্য রাখার API এখনো নেই। আসলে login না থাকলে null।
 */
export async function completeApiLogin(): Promise<Exclude<LoginResult, { status: "device-limit" }> | null> {
  const [session, { status }] = await Promise.all([getSession(), getAuth()]);
  if (!session?.user || status === "visitor") return null;
  const { staff, mascot } = session.user;
  const asksMascot = !staff && !mascot;
  if (asksMascot) (await cookies()).set(MASCOT_PROMPT_COOKIE, "1", { path: "/", maxAge: 60 * 60, sameSite: "lax", httpOnly: true });
  return { status, profilePending: asksMascot, staffHome: staff ? staffHome(staff) : undefined };
}

/** চরিত্র বাছার popup শেষ: বেছে, বা না বেছে বন্ধ করে */
export async function finishMascotPrompt(): Promise<void> {
  (await cookies()).delete(MASCOT_PROMPT_COOKIE);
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
