// A-04 তথ্যের popup-এর ঘর যাচাই (spec A-B12, A-B14, A-B16)। Client (ঘর থেকে বের হলে বার্তা) আর
// server action (সেভের আগে) দুই জায়গায় একই নিয়ম — তাই এখানে, কোনো browser/server জিনিস ছাড়া।

import type { Grade, ProfileField, StudentGroup, StudentProfile } from "@/lib/types";

export const emptyProfile: StudentProfile = {
  fullName: null,
  mobile: null,
  guardianMobile: null,
  address: null,
  gradeSlug: null,
  groupSlug: null,
  institutionName: null,
};

export const profileFields = Object.keys(emptyProfile) as ProfileField[];

export function isProfileField(value: unknown): value is ProfileField {
  return typeof value === "string" && (profileFields as string[]).includes(value);
}

/** লেখার ঘর (শ্রেণি/বিভাগ chip বাদে) */
export type ProfileTextField = Exclude<ProfileField, "gradeSlug" | "groupSlug">;

export const PROFILE_TEXT_FIELDS: ProfileTextField[] = ["fullName", "mobile", "guardianMobile", "address", "institutionName"];

/** ঘরের নিচের বার্তার key (messages-এর `ProfilePrompt.errors.*`) */
export type ProfileError = "mobile" | "nameShort" | "addressShort" | "sameMobile";

/** অতিরিক্ত লম্বা লেখা আটকাতে (server-এ cookie/database বাঁচাতে) */
const MAX_LENGTH = 150;

const BANGLA_DIGITS = "০১২৩৪৫৬৭৮৯";

/** "০১৭১২…" → "01712…" (A-B16: বাংলা সংখ্যা দিলেও চলবে, সেভ English-এ) */
export function toEnglishDigits(value: string): string {
  return value.replace(/[০-৯]/g, (digit) => String(BANGLA_DIGITS.indexOf(digit)));
}

/** ১১ সংখ্যা, 01 দিয়ে শুরু, তৃতীয় সংখ্যা 3–9 (A-B16) */
const MOBILE_PATTERN = /^01[3-9]\d{8}$/;

/** ফাঁকা, dash বাদ; সামনে +88/88 থাকলে সরানো, যাতে "+8801712…" লিখলেও মানে */
export function normalizeMobile(value: string): string {
  const digits = toEnglishDigits(value).replace(/[\s-]/g, "");
  return digits.replace(/^\+?88(?=01)/, "");
}

export function isValidMobile(value: string): boolean {
  return MOBILE_PATTERN.test(normalizeMobile(value));
}

/**
 * অক্ষর গোনা code point ধরে: "ঢাকা" = ৪ (ঢ া ক া), "রা" = ২। Grapheme ধরলে "ঢাকা" মাত্র ২ হয়ে ঠিকানা
 * হিসেবে আটকে যেত — ন্যূনতম সীমার উদ্দেশ্য শুধু এক-অক্ষরের ভুল ধরা, তাই নরম গোনাই ঠিক।
 */
function letterCount(value: string): number {
  return Array.from(value).length;
}

const MIN_LETTERS: Partial<Record<ProfileTextField, { min: number; error: ProfileError }>> = {
  fullName: { min: 2, error: "nameShort" },
  address: { min: 3, error: "addressShort" },
};

/**
 * এক লেখার ঘর যাচাই। ফাঁকা = ঠিক (সব ঘর ঐচ্ছিক, A-B13), মান null।
 * ঠিক হলে `value` = যা সেভ হবে (ছাঁটা, নম্বর English সংখ্যায়)।
 */
export function checkTextField(
  field: ProfileTextField,
  raw: string
): { value: string | null; error: ProfileError | null } {
  const trimmed = raw.trim().replace(/\s+/g, " ").slice(0, MAX_LENGTH);
  if (trimmed === "") return { value: null, error: null };
  if (field === "mobile" || field === "guardianMobile") {
    const mobile = normalizeMobile(trimmed);
    return MOBILE_PATTERN.test(mobile) ? { value: mobile, error: null } : { value: null, error: "mobile" };
  }
  const rule = MIN_LETTERS[field];
  if (rule && letterCount(trimmed) < rule.min) return { value: null, error: rule.error };
  return { value: trimmed, error: null };
}

/** অভিভাবকের নম্বর নিজের নম্বরের সমান হতে পারে না (PF-B04); দুটো ঘরই আগে আলাদা করে ঠিক হতে হবে */
export function isSameMobile(mobile: string | null, guardianMobile: string | null): boolean {
  return mobile !== null && guardianMobile !== null && normalizeMobile(mobile) === normalizeMobile(guardianMobile);
}

/** শ্রেণি বাছলে বিভাগ লাগবে কি না (A-B14) */
export function gradeHasGroups(grades: Grade[], gradeSlug: string | null): boolean {
  return grades.some((grade) => grade.slug === gradeSlug && grade.hasGroups);
}

/**
 * শ্রেণি/বিভাগ বদলের পর profile-এর নতুন অবস্থা। শ্রেণি বদলালে আগের বিভাগ মুছে যায় (A-B14);
 * অচেনা slug বা বিভাগহীন শ্রেণিতে বিভাগ হলে কিছু বদলায় না (null ফেরত)।
 */
export function applyChoice(
  profile: StudentProfile,
  field: "gradeSlug" | "groupSlug",
  slug: string | null,
  grades: Grade[],
  groups: StudentGroup[]
): StudentProfile | null {
  if (field === "gradeSlug") {
    if (slug !== null && !grades.some((grade) => grade.slug === slug)) return null;
    if (slug === profile.gradeSlug) return profile;
    return { ...profile, gradeSlug: slug, groupSlug: null };
  }
  if (slug === null) return { ...profile, groupSlug: null };
  if (!gradeHasGroups(grades, profile.gradeSlug) || !groups.some((group) => group.slug === slug)) return null;
  return { ...profile, groupSlug: slug };
}
