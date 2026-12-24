import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { routes } from "@/config/site";
import { getSession, serverApi, usesApi } from "./session";
import type { CourseTeacher, StaffCourse, StaffGrade, StaffMentor, StaffOutline } from "./staff-types";

// Admin-এর page-গুলোর পাহারা আর server-এ আনা তথ্য (ধাপ ২-৫)। এগুলোর mock নেই: API ছাড়া (Vercel-এর demo) page নেই।
// এখানকার পাহারা শুধু ঠিক page দেখানোর জন্য; কে কী পারেন তা প্রতিবার API নিজে দেখে।

/** যিনি কোর্স চালান। Layout আর প্রতিটা page নিজে ডাকে (layout নতুন page-এ আবার চলে না)। */
export async function requireCourseManager() {
  if (!usesApi()) notFound();
  const user = (await getSession())?.user;
  if (!user?.staff) redirect(routes.home);
  if (!user.staff.permissions.includes("catalog.manageCourses")) redirect(routes.questionBank);
  return { ...user, staff: user.staff };
}

const timeLimit = () => AbortSignal.timeout(8000);

/** `missing`: কোর্সটা নেই। `failed`: API থেকে উত্তর আসেনি। */
type Found<T> = { state: "ok"; data: T } | { state: "missing" } | { state: "failed" };

export type CourseForStaff = { course: StaffCourse; outline: StaffOutline };

export const loadCourseForStaff = cache(async (id: string): Promise<Found<CourseForStaff>> => {
  // অন্য কিছু API-তে 400 পেত
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) return { state: "missing" };
  const params = { params: { path: { id } }, signal: timeLimit() };
  try {
    const api = await serverApi();
    const [course, outline] = await Promise.all([
      api.GET("/api/v1/staff/courses/{id}", params),
      api.GET("/api/v1/staff/courses/{id}/outline", params),
    ]);
    if (course.response.status === 404) return { state: "missing" };
    if (course.data && outline.data) return { state: "ok", data: { course: course.data, outline: outline.data } };
    console.error("A course could not be loaded", course.response.status, outline.response.status);
  } catch (error) {
    console.error("A course could not be loaded", error);
  }
  return { state: "failed" };
});

/** না এলে null */
async function load<T>(what: string, run: () => Promise<T | undefined>): Promise<T | null> {
  try {
    const data = await run();
    if (data) return data;
    console.error(`Could not load ${what}`);
  } catch (error) {
    console.error(`Could not load ${what}`, error);
  }
  return null;
}

export const loadStaffGrades = (): Promise<StaffGrade[] | null> =>
  load("the classes", async () => (await (await serverApi()).GET("/api/v1/staff/grades", { signal: timeLimit() })).data?.grades);

export const loadStaffMentors = (): Promise<StaffMentor[] | null> =>
  load("the mentors", async () => (await (await serverApi()).GET("/api/v1/staff/mentors", { signal: timeLimit() })).data?.mentors);

export const loadCourseTeachers = (id: string): Promise<CourseTeacher[] | null> =>
  load(
    "the Teachers of a course",
    async () =>
      (await (await serverApi()).GET("/api/v1/staff/courses/{id}/teachers", { params: { path: { id } }, signal: timeLimit() }))
        .data?.teachers,
  );

export type CourseQuery = { after?: string; status?: StaffCourse["status"]; grade?: string; search?: string };

export const loadStaffCourses = (query: CourseQuery) =>
  load("the courses", async () => (await (await serverApi()).GET("/api/v1/staff/courses", { params: { query }, signal: timeLimit() })).data);
