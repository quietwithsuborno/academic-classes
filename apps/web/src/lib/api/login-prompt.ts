import { cookies } from "next/headers";
import { getGrades } from "@/lib/public-site";
import type { Grade } from "@/lib/types";
import { loadMyProfile } from "./me";
import { getSession, usesApi } from "./session";

/** Login-এর পরের popup-এ কী কী বাকি (D-304, D-321): চরিত্র, শ্রেণি। শুধু popup একবার দেখানোর চিহ্ন; বাছাই থাকে database-এ। */
export const LOGIN_PROMPT_COOKIE = "login_prompt";

/** `grades`: বাছার শ্রেণিগুলো; শ্রেণি চাইতে না হলে ফাঁকা */
export type LoginPrompt = { asksMascot: boolean; grades: Grade[] };

/** এইমাত্র login করা শিক্ষার্থীর যা দেওয়া নেই। কিছু না থাকলে null। শ্রেণি আছে কি না জানা না গেলে চাওয়া হয় না। */
export async function findMissing(): Promise<LoginPrompt | null> {
  const user = (await getSession())?.user;
  if (!user || user.staff) return null;
  const [profile, grades] = await Promise.all([loadMyProfile(), getGrades()]);
  const asksGrade = profile.state === "ok" && !profile.data.grade;
  return orNothing({ asksMascot: !user.mascot, grades: (asksGrade && grades) || [] });
}

export const toCookie = ({ asksMascot, grades }: LoginPrompt) => [asksMascot && "mascot", grades.length > 0 && "grade"].filter(Boolean).join("-");

/** এখন popup দেখাতে হলে তাতে কী থাকবে। Cookie-ই ঠিক করে, তাই মাঝে API উত্তর না দিলেও popup আসে। */
export async function getLoginPrompt(): Promise<LoginPrompt | null> {
  if (!usesApi()) return null;
  const asked = (await cookies()).get(LOGIN_PROMPT_COOKIE)?.value.split("-");
  const user = asked && (await getSession())?.user;
  if (!user) return null;
  const grades = asked.includes("grade") ? await getGrades() : null;
  return orNothing({ asksMascot: asked.includes("mascot") && !user.mascot, grades: grades ?? [] });
}

const orNothing = (prompt: LoginPrompt) => (prompt.asksMascot || prompt.grades.length > 0 ? prompt : null);
