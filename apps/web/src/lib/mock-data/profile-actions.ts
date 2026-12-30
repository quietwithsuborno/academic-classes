"use server";

import { cookies } from "next/headers";
import {
  PROFILE_TEXT_FIELDS,
  applyChoice,
  checkTextField,
  isProfileField,
  isSameMobile,
  type ProfileError,
  type ProfileTextField,
} from "@/lib/profile-validation";
import { isMascot } from "@/lib/mascot";
import type { ProfileField, StudentProfile } from "@/lib/types";
import { getMockGrades, getMockGroups } from "./grades";
import { MOCK_PROFILE_COOKIE, getMockProfile, type MockProfileRecord } from "./profile";

// A-04 তথ্যের popup-এর সেভ (spec A-B13): ঠিক মান দিয়ে ঘর থেকে বের হলেই এক ঘর চুপচাপ সেভ; "সেভ করো"
// বা × চাপলে popup শেষ। Client-এর পাঠানো সব কিছু আবার যাচাই হয় (cookie/API-তে ভুল মান না ঢোকে)।
// Backend এলে: PATCH `/me/profile`।

const cookieOptions = { path: "/", maxAge: 60 * 60 * 24 * 30, sameSite: "lax", httpOnly: true } as const;

/** এক ঘরের মান profile-এ বসানো; ভুল হলে null (তখন কিছু সেভ হয় না) */
function withField(profile: StudentProfile, field: ProfileField, value: string | null): StudentProfile | null {
  if (field === "gradeSlug" || field === "groupSlug") {
    return applyChoice(profile, field, value, getMockGrades(), getMockGroups());
  }
  if (value === null) return { ...profile, [field]: null };
  const checked = checkTextField(field, value);
  return checked.error ? null : { ...profile, [field]: checked.value };
}

async function writeRecord(record: MockProfileRecord) {
  (await cookies()).set(MOCK_PROFILE_COOKIE, JSON.stringify(record), cookieOptions);
}

/** এক ঘর সেভ; সফল হলে true। Login না থাকলে বা মান ভুল হলে false */
export async function mockSaveProfileField(field: unknown, value: unknown): Promise<boolean> {
  const record = await getMockProfile();
  if (!record || !isProfileField(field) || (value !== null && typeof value !== "string")) return false;
  const profile = withField(record.profile, field, value);
  if (!profile) return false;
  await writeRecord({ ...record, profile });
  return true;
}

export type ProfileSaveResult = { ok: true } | { ok: false; errors: Partial<Record<ProfileTextField, ProfileError>> };

/**
 * D-12-এর "সেভ করো" (PF-B03, PF-B04): সব ঘর একসাথে। একটাও ভুল হলে কিছুই সেভ হয় না, ভুলগুলো ফেরত
 * (client-ও একই যাচাই করে, এখানে আবার, কারণ client-এর পাঠানো কিছু বিশ্বাস করা যায় না)। অভিভাবকের নম্বর আগে
 * দেওয়া থাকলে বদলায় না (PF-B05)। ঘর ফাঁকা করলে মুছে যায় (সব ঘর ঐচ্ছিক, A-B13)।
 */
export async function mockSaveProfile(values: unknown): Promise<ProfileSaveResult> {
  const record = await getMockProfile();
  if (!record || typeof values !== "object" || values === null) return { ok: false, errors: {} };
  const input = values as Record<string, unknown>;
  const errors: Partial<Record<ProfileTextField, ProfileError>> = {};
  let profile: StudentProfile = { ...record.profile };
  const guardianLocked = record.profile.guardianMobile !== null;

  for (const field of PROFILE_TEXT_FIELDS) {
    if (field === "guardianMobile" && guardianLocked) continue;
    const raw = input[field];
    const { value, error } = checkTextField(field, typeof raw === "string" ? raw : "");
    if (error) errors[field] = error;
    else profile = { ...profile, [field]: value };
  }
  if (!errors.mobile && !errors.guardianMobile && isSameMobile(profile.mobile, profile.guardianMobile)) {
    errors[guardianLocked ? "mobile" : "guardianMobile"] = "sameMobile";
  }
  if (Object.keys(errors).length > 0) return { ok: false, errors };

  // শ্রেণি আগে, যাতে বিভাগ সেই শ্রেণি অনুযায়ী যাচাই হয়
  for (const field of ["gradeSlug", "groupSlug"] as const) {
    const raw = input[field];
    profile = applyChoice(profile, field, typeof raw === "string" ? raw : null, getMockGrades(), getMockGroups()) ?? profile;
  }
  await writeRecord({ ...record, profile });
  return { ok: true };
}

/**
 * Popup শেষ ("সেভ করো" বা ×): যতগুলো ঠিক মান এসেছে সেভ, আর popup আর আসবে না।
 * শ্রেণি আগে বসানো হয়, যাতে বিভাগ সেই শ্রেণি অনুযায়ী যাচাই হয়।
 */
export async function mockFinishProfilePopup(values: unknown): Promise<void> {
  const record = await getMockProfile();
  if (!record) return;
  let profile = record.profile;
  if (typeof values === "object" && values !== null) {
    const entries = Object.entries(values).sort(([a], [b]) => Number(b === "gradeSlug") - Number(a === "gradeSlug"));
    for (const [field, value] of entries) {
      if (!isProfileField(field) || (value !== null && typeof value !== "string")) continue;
      profile = withField(profile, field, value) ?? profile;
    }
  }
  await writeRecord({ ...record, profile, popupPending: false });
}

/** বাছা চরিত্র (D-304) */
export async function mockSaveMascot(mascot: unknown): Promise<boolean> {
  const record = await getMockProfile();
  if (!record || !isMascot(mascot)) return false;
  await writeRecord({ ...record, mascot });
  return true;
}
