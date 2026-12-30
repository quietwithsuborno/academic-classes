// Mock student-এর তথ্য (A-04): backend আসা পর্যন্ত cookie `mock_profile`-এ JSON (D-123-এর মতো)।
// popupPending = login-এর পরে তথ্যের popup দেখাতে হবে কি না। Mock-এ প্রতিটা login-এ নতুন করে বসে,
// তাই প্রতিবার login-এ একবার আসে (D-125); আগে থেকে কোর্স থাকা student-এর তথ্য পূরণ করা, popup আসে না।
// Backend এলে: `/me/profile` (তথ্য) আর UI-50-এর নিয়মে popup দেখানোর হিসাব।

import { cookies } from "next/headers";
import { usesApi } from "@/lib/api/session";
import { emptyProfile, isProfileField } from "@/lib/profile-validation";
import { isMascot } from "@/lib/mascot";
import type { Mascot, StudentProfile } from "@/lib/types";
import { getMockAccount, mockUsers, type MockAccount } from "./auth";

export const MOCK_PROFILE_COOKIE = "mock_profile";

export type MockProfileRecord = { profile: StudentProfile; popupPending: boolean; mascot?: Mascot };

/** Login-এর সময় বসানো তথ্য: নতুন account-এ শুধু Google-এর নাম (A-B12); student-এর পূরণ করা */
export const mockProfileSeed: Record<MockAccount, MockProfileRecord> = {
  user: { profile: { ...emptyProfile, fullName: mockUsers.user.name }, popupPending: true },
  student: {
    profile: {
      fullName: mockUsers.student.name,
      mobile: "01712345678",
      guardianMobile: "01812345678",
      address: "মিরপুর, ঢাকা",
      gradeSlug: "ssc",
      groupSlug: "science",
      institutionName: "মিরপুর বয়েজ স্কুল",
    },
    popupPending: false,
  },
};

/**
 * D-12-এর ছবির পাশের তথ্য (PF-B01): login-এর Gmail (বদলানো যায় না, PF-B06) আর Student ID (প্রস্তাব; ধরন
 * "AC-" + বছর + ক্রম, backend ঠিক করবে)। নমুনা ঠিকানা, আসল মানুষের না।
 */
export const mockAccountInfo: Record<MockAccount, { email: string; studentId: string }> = {
  user: { email: "tania.demo@gmail.com", studentId: "AC-260457" },
  student: { email: "rafi.demo@gmail.com", studentId: "AC-260123" },
};

/** Cookie-র লেখা থেকে record; ভাঙা বা অচেনা হলে null (cookie হাতে বদলানো যায়, তাই সাবধানে পড়া) */
export function parseProfileRecord(value: string | undefined): MockProfileRecord | null {
  if (!value) return null;
  try {
    const data: unknown = JSON.parse(value);
    if (typeof data !== "object" || data === null) return null;
    const { profile, popupPending, mascot } = data as Record<string, unknown>;
    if (typeof profile !== "object" || profile === null) return null;
    const clean: StudentProfile = { ...emptyProfile };
    for (const [key, field] of Object.entries(profile)) {
      if (isProfileField(key) && typeof field === "string") clean[key] = field;
    }
    return { profile: clean, popupPending: popupPending === true, ...(isMascot(mascot) && { mascot }) };
  } catch {
    return null;
  }
}

/** Login করা account-এর তথ্য (visitor-এ null) */
export async function getMockProfile(): Promise<MockProfileRecord | null> {
  // শিক্ষার্থীর তথ্য রাখার API এখনো নেই; browser-এ রাখলে মনে হতো জমা হয়েছে
  if (usesApi() || !(await getMockAccount())) return null;
  return parseProfileRecord((await cookies()).get(MOCK_PROFILE_COOKIE)?.value);
}
