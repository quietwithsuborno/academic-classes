"use server";

import { cookies } from "next/headers";
import { getMockAccount } from "./auth";
import { mockCookieOptions } from "./mock-session";
import { MOCK_NOTIF_READ_COOKIE, getMockNotifications, getMockReadIds, serializeReadIds } from "./notifications";

// D-13 "পড়া হয়েছে" (mock)। Backend এলে `POST /me/notifications/:id/read` আর `/me/notifications/read-all`।

/** একটা নোটিফিকেশন চাপলে */
export async function mockMarkNotificationRead(id: string): Promise<void> {
  if (!(await getMockAccount()) || typeof id !== "string") return;
  const exists = (await getMockNotifications()).some((item) => item.id === id);
  if (!exists) return;
  const ids = await getMockReadIds();
  ids.add(id);
  (await cookies()).set(MOCK_NOTIF_READ_COOKIE, serializeReadIds(ids), mockCookieOptions);
}

/** "সব পড়া হয়েছে": ঘণ্টার সংখ্যা শূন্য */
export async function mockMarkAllNotificationsRead(): Promise<void> {
  if (!(await getMockAccount())) return;
  const ids = await getMockReadIds();
  for (const item of await getMockNotifications()) ids.add(item.id);
  (await cookies()).set(MOCK_NOTIF_READ_COOKIE, serializeReadIds(ids), mockCookieOptions);
}
