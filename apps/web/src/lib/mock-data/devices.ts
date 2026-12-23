// Mock device-এর সীমা (A-05, spec 5.6): backend আসা পর্যন্ত।
// Student আগে থেকেই ২টা device-এ login করা — নিচের নমুনা দুটো। device-এর সীমা চালু থাকলে (`auth.ts`-এর MOCK_DEVICE_LIMIT বা Mock panel) student-এর
// প্রতিটা Google login-কে "তৃতীয় device" ধরা হয়, তাই login-এর জায়গায় A-05 popup আসে (A-B17)।
//
// বাকি কতবার device বদলানো যায় তা cookie `mock_device_changes`-এ (শুরু ২)। Logout-এ এটা মোছে না:
// সাধারণ logout-এ device-এর জায়গা খালি হয় না, আর হিসাব account-এর পুরো সময়ের (A-B22, A-B23)।
// তাই ২ বার "লগআউট করো"-এর পর তৃতীয় login-এ বাকি ০ — ধূসর অবস্থা (A-B24)। আবার ২ থেকে দেখতে:
// Mock panel-এর "আবার ২ করো" (A-4)।
// Backend এলে: login-এর উত্তরেই চালু session-এর তালিকা আর বাকির সংখ্যা (A-B21)।

import { cookies } from "next/headers";
import { getTranslations } from "next-intl/server";
import type { Locale } from "@/i18n/config";
import { daysFromToday, formatClock, formatDateTime } from "@/lib/schedule-format";
import { serverApi, usesApi } from "@/lib/api/session";
import type { DeviceLimitPrompt, RegisteredDevice } from "@/lib/types";

export const MOCK_DEVICE_CHANGES_COOKIE = "mock_device_changes";

/** এক account-এ একসাথে কয়টা device (FR-AUTH-06) */
export const MAX_DEVICES = 2;
/** পুরো সময়ে মোট কতবার device বদলানো যায় (A-B22) */
export const DEVICE_CHANGE_LIMIT = 2;

const HOUR = 3_600_000;

/** নমুনা দুটো device; সময় এখন থেকে পিছিয়ে, তাই সবসময় "আজ" আর "গতকাল"-এর কাছাকাছি */
function getMockDevices(): RegisteredDevice[] {
  const now = Date.now();
  return [
    { id: "dev_android", kind: "phone", os: "Android", browser: "Chrome", lastUsedAt: new Date(now - 2 * HOUR).toISOString() },
    { id: "dev_windows", kind: "laptop", os: "Windows", browser: "Chrome", lastUsedAt: new Date(now - 26 * HOUR).toISOString() },
  ];
}

export function isMockDeviceId(id: string): boolean {
  return getMockDevices().some((device) => device.id === id);
}

/** বাকি কতবার (cookie ভাঙা বা হাতে বদলানো হলে ০–২-এর মধ্যে রাখা) */
export async function getMockDeviceChangesLeft(): Promise<number> {
  const raw = Number.parseInt((await cookies()).get(MOCK_DEVICE_CHANGES_COOKIE)?.value ?? "", 10);
  if (Number.isNaN(raw)) return DEVICE_CHANGE_LIMIT;
  return Math.min(DEVICE_CHANGE_LIMIT, Math.max(0, raw));
}

/** "আজ, সকাল ১০:২০" / "গতকাল, রাত ৯:৪৫"; তার আগের হলে "৩ ডিসেম্বর, সকাল ১০:২০" */
function formatLastUsed(iso: string, locale: Locale, template: (day: string, time: string) => string): string {
  const days = daysFromToday(iso);
  if (days < -1) return formatDateTime(iso, locale);
  const dayWord = new Intl.RelativeTimeFormat(locale === "bn" ? "bn-BD" : "en", { numeric: "auto" }).format(days, "day");
  const day = dayWord.charAt(0).toLocaleUpperCase(locale) + dayWord.slice(1);
  return template(day, formatClock(iso, locale));
}

type DeviceChanges = { limit: number; left: number };

/** API থাকলে আসল device; না থাকলে নমুনা, যার প্রথমটা "এই ডিভাইস"। `changes` null = সীমা নেই (staff)। */
async function getDevices(): Promise<{ devices: (RegisteredDevice & { current: boolean })[]; changes: DeviceChanges | null }> {
  if (usesApi()) {
    const { data } = await (await serverApi()).GET("/api/v1/me/devices");
    return data ?? { devices: [], changes: null };
  }
  return {
    devices: getMockDevices().map((device, index) => ({ ...device, current: index === 0 })),
    changes: { limit: DEVICE_CHANGE_LIMIT, left: await getMockDeviceChangesLeft() },
  };
}

/** D-12-এর "আমার ডিভাইস" (PF-B08): এই ডিভাইস, বাকিগুলো শেষ ব্যবহারের সময় সহ */
export async function getMockProfileDevices(locale: Locale): Promise<{
  devices: { id: string; kind: RegisteredDevice["kind"]; name: string; current: boolean; lastUsed: string }[];
  changes: DeviceChanges | null;
}> {
  const t = await getTranslations({ locale, namespace: "DeviceLimit" });
  const { devices, changes } = await getDevices();
  return {
    devices: devices.map((device) => ({
      id: device.id,
      kind: device.kind,
      name: t("deviceName", { device: t(device.kind, { os: device.os }), browser: device.browser }),
      current: device.current,
      lastUsed: formatLastUsed(device.lastUsedAt, locale, (day, clock) => t("dayTime", { day, time: clock })),
    })),
    changes,
  };
}

/** Mock-এর A-05 */
export async function buildMockDeviceLimitPrompt(locale: Locale): Promise<DeviceLimitPrompt> {
  return buildDeviceLimitPrompt(locale, getMockDevices(), {
    limit: DEVICE_CHANGE_LIMIT,
    left: await getMockDeviceChangesLeft(),
  });
}

/** A-05 popup-এর data, চালু ভাষায় লেখা (server action থেকে ডাকা) */
export async function buildDeviceLimitPrompt(
  locale: Locale,
  devices: RegisteredDevice[],
  { limit, left }: DeviceChanges
): Promise<DeviceLimitPrompt> {
  const t = await getTranslations({ locale, namespace: "DeviceLimit" });
  return {
    title: t("title", { count: devices.length }),
    devices: devices.map((device) => {
      const name = t("deviceName", { device: t(device.kind, { os: device.os }), browser: device.browser });
      const time = formatLastUsed(device.lastUsedAt, locale, (day, clock) => t("dayTime", { day, time: clock }));
      return {
        id: device.id,
        kind: device.kind,
        name,
        lastUsed: t("lastUsed", { time }),
        logoutLabel: t("logoutDevice", { device: name }),
      };
    }),
    changeLimit: limit,
    changesLeft: left,
    changesText: left > 0 ? t("changesLeft", { limit, left }) : t("noChangesLeft", { limit }),
  };
}
