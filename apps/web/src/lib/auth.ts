import { redirect } from "next/navigation";
import { routes } from "@/config/site";
import { loadMyCourses } from "./api/me";
import { usesApi } from "./api/session";
import { getMockAuth } from "./mock-data/auth";
import type { AuthState, AuthUser } from "./types";

/**
 * কে login করা। অন্তত একটা কোর্স থাকলে, মেয়াদ শেষ হলেও, "student"; নাহলে "user" (D-B17)। কোর্সের তালিকা আনা না গেলে
 * "user": public page তখনও চলে।
 */
export async function getAuth(): Promise<AuthState> {
  const auth = await getMockAuth();
  if (!usesApi() || auth.status === "visitor") return auth;
  const courses = await loadMyCourses();
  const isStudent = courses.state === "ok" && courses.data.courses.length > 0;
  return { ...auth, status: isStudent ? "student" : "user" };
}

/**
 * Student portal-এর পাহারা (D-B17 #2, D-135): student না হলে কোর্সের তালিকায় পাঠায়। Portal-এর layout আর প্রতিটা page
 * নিজে ডাকে (layout নতুন page-এ গেলে আবার চলে না)। কোন কোর্স কার, তা প্রতিবার API নিজে দেখে।
 */
export async function requireStudent(): Promise<AuthUser> {
  const auth = await getAuth();
  if (auth.status !== "student") redirect(routes.courses);
  return auth.user;
}
