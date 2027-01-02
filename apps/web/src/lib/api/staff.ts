import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { routes } from "@/config/site";
import { getSession, serverApi, usesApi } from "./session";
import type {
  AttemptList,
  CourseTeacher,
  History,
  HistoryQuery,
  Invitation,
  MemberCourse,
  MemberDetails,
  MemberList,
  MemberQuery,
  MentorAccount,
  MentorDetails,
  MentorSubject,
  PaymentList,
  PaymentNumber,
  PaymentPeriod,
  QbClass,
  SiteDraft,
  SiteTab,
  StaffCourse,
  StaffGrade,
  StaffMentor,
  StaffOutline,
  StudentDetails,
  StudentHistory,
  StudentList,
  StudentQuery,
  SubjectUsage,
} from "./staff-types";

// Admin-এর page-গুলোর পাহারা আর server-এ আনা তথ্য (ধাপ ২-৫)। এগুলোর mock নেই: API ছাড়া (Vercel-এর demo) page নেই।
// এখানকার পাহারা শুধু ঠিক page দেখানোর জন্য; কে কী পারেন তা প্রতিবার API নিজে দেখে।

/** Staff-এর যে কেউ, আর Admin-এর কোন কোন অংশে তাঁর কাজ আছে */
export async function requireStaffUser() {
  if (!usesApi()) notFound();
  const user = (await getSession())?.user;
  if (!user?.staff) redirect(routes.home);
  const { permissions } = user.staff;
  const manages = permissions.includes("catalog.manageCourses");
  return {
    ...user,
    staff: user.staff,
    manages,
    worksOnCourses: manages || permissions.includes("catalog.editOwnCourse"),
    editsSite: permissions.includes("site.edit"),
    checksPayments: permissions.includes("commerce.verifyPayments"),
    managesStudents: permissions.includes("identity.manageUsers"),
    /** পেমেন্ট নম্বর আর Staff শুধু এঁর */
    isSuperAdmin: user.staff.role === "superAdmin",
  };
}

/** Admin-এ ঢুকলে যে page খোলে: তাঁর menu-র প্রথমটা (D-313); কোথাও কাজ না থাকলে null */
export function adminHome(permissions: readonly string[]) {
  if (permissions.includes("commerce.verifyPayments")) return routes.staffPayments;
  if (permissions.includes("identity.manageUsers")) return routes.staffStudents;
  if (permissions.includes("catalog.manageCourses") || permissions.includes("catalog.editOwnCourse")) return routes.staffCourses;
  if (permissions.includes("site.edit")) return routes.staffMentors;
  return null;
}

/** Login-এর পর staff যেখানে যান: Super Admin Admin-এ, বাকিরা প্রশ্নব্যাংকে (D-312) */
export function staffHome({ role, permissions }: { role: string; permissions: readonly string[] }) {
  return (role === "superAdmin" && adminHome(permissions)) || routes.questionBank;
}

/** Admin-এর অংশে যাঁর কিছু না কিছু কাজ আছে; বাকিরা প্রশ্নব্যাংকে */
export async function requireAdminStaff() {
  const user = await requireStaffUser();
  if (!user.worksOnCourses && !user.editsSite && !user.checksPayments && !user.managesStudents) redirect(routes.questionBank);
  return user;
}

/** এই অংশে কাজ না থাকলে যেখানে কাজ আছে সেখানে */
function sendHome(user: Awaited<ReturnType<typeof requireStaffUser>>): never {
  redirect(adminHome(user.staff.permissions) ?? routes.questionBank);
}

/** যিনি পেমেন্ট যাচাই করেন */
export async function requirePaymentChecker() {
  const user = await requireAdminStaff();
  if (!user.checksPayments) sendHome(user);
  return user;
}

/** যিনি শিক্ষার্থীর account চালান (D-319) */
export async function requireStudentManager() {
  const user = await requireAdminStaff();
  if (!user.managesStudents) sendHome(user);
  return user;
}

/** যিনি মেন্টর আর সাইটের লেখা বদলান */
export async function requireSiteEditor() {
  const user = await requireAdminStaff();
  if (!user.editsSite) sendHome(user);
  return user;
}

/** যিনি staff যোগ করেন, সরান আর তাঁদের ইতিহাস দেখেন */
export async function requireSuperAdmin() {
  const user = await requireAdminStaff();
  if (!user.isSuperAdmin) sendHome(user);
  return user;
}

/**
 * যিনি কোর্সে কাজ করেন: কোর্স চালান (`manages`), বা নিজের কোর্সের Teacher। Layout আর প্রতিটা page নিজে ডাকে (layout নতুন
 * page-এ আবার চলে না)। কোন কোর্স কার, তা API দেখে।
 */
export async function requireCourseStaff() {
  const user = await requireAdminStaff();
  if (!user.worksOnCourses) sendHome(user);
  return user;
}

/** শুধু যিনি কোর্স চালান */
export async function requireCourseManager() {
  const user = await requireCourseStaff();
  if (!user.manages) redirect(routes.staffCourses);
  return user;
}

const timeLimit = () => AbortSignal.timeout(8000);

/** `missing`: কোর্সটা নেই। `failed`: API থেকে উত্তর আসেনি। */
export type Found<T> = { state: "ok"; data: T } | { state: "missing" } | { state: "failed" };

export type CourseForStaff = { course: StaffCourse; outline: StaffOutline };

/** অন্য কিছু API-তে 400 পেত */
const isId = (id: string) => /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id);

export const loadCourseForStaff = cache(async (id: string): Promise<Found<CourseForStaff>> => {
  if (!isId(id)) return { state: "missing" };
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

/** প্রশ্নব্যাংকের শ্রেণি আর বিষয়, আর্কাইভ করাগুলোও */
export const loadQbClasses = (): Promise<QbClass[] | null> =>
  load("the subjects", async () => (await (await serverApi()).GET("/api/v1/staff/qb/classes", { signal: timeLimit() })).data?.classes);

export const loadSubjectUsage = (): Promise<SubjectUsage | null> =>
  load("the courses of the subjects", async () => (await (await serverApi()).GET("/api/v1/staff/subject-usage", { signal: timeLimit() })).data?.subjects);

export const loadStaffMentors = (): Promise<StaffMentor[] | null> =>
  load("the mentors", async () => (await (await serverApi()).GET("/api/v1/staff/mentors", { signal: timeLimit() })).data?.mentors);

export const loadMentor = cache(async (id: string): Promise<Found<MentorDetails>> => {
  if (!isId(id)) return { state: "missing" };
  try {
    const { data, response } = await (await serverApi()).GET("/api/v1/staff/mentors/{id}", { params: { path: { id } }, signal: timeLimit() });
    if (response.status === 404) return { state: "missing" };
    if (data) return { state: "ok", data };
    console.error("A mentor could not be loaded", response.status);
  } catch (error) {
    console.error("A mentor could not be loaded", error);
  }
  return { state: "failed" };
});

export const loadMentorSubjects = (): Promise<MentorSubject[] | null> =>
  load("the subjects of mentors", async () => (await (await serverApi()).GET("/api/v1/staff/mentor-subjects", { signal: timeLimit() })).data?.subjects);

/** যাঁরা এখন Teacher */
export const loadMentorAccounts = (): Promise<MentorAccount[] | null> =>
  load("the Teacher accounts", async () => (await (await serverApi()).GET("/api/v1/staff/mentor-accounts", { signal: timeLimit() })).data?.teachers);

export type SiteDrafts = { [Tab in SiteTab]: SiteDraft<Tab> };

/** "সাইটের লেখা"-র পাঁচ ট্যাব একসাথে, তাই ট্যাব বদলালে অপেক্ষা নেই */
export const loadSiteDrafts = (): Promise<SiteDrafts | null> =>
  load("the text of the site", async () => {
    const api = await serverApi();
    const options = { signal: timeLimit() };
    const [home, faqs, policies, contact, display] = await Promise.all([
      api.GET("/api/v1/staff/site-drafts/home", options),
      api.GET("/api/v1/staff/site-drafts/faqs", options),
      api.GET("/api/v1/staff/site-drafts/policies", options),
      api.GET("/api/v1/staff/site-drafts/contact", options),
      api.GET("/api/v1/staff/site-drafts/display", options),
    ]);
    if (!home.data || !faqs.data || !policies.data || !contact.data || !display.data) return undefined;
    return { home: home.data, faqs: faqs.data, policies: policies.data, contact: contact.data, display: display.data };
  });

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

/** G-26: যাচাই বাকি, পুরোনো আগে */
export const loadAttempts = (after?: string): Promise<AttemptList | null> =>
  load("the payments to check", async () =>
    (await (await serverApi()).GET("/api/v1/staff/payment-attempts", { params: { query: { after } }, signal: timeLimit() })).data,
  );

export type PaymentQuery = { search?: string; courseId?: string; period?: PaymentPeriod; after?: string };

/** G-27: যে টাকা এসেছে, নতুন আগে */
export const loadPayments = (query: PaymentQuery): Promise<PaymentList | null> =>
  load("the payments", async () => (await (await serverApi()).GET("/api/v1/staff/payments", { params: { query }, signal: timeLimit() })).data);

export const loadPaymentNumbers = (): Promise<PaymentNumber[] | null> =>
  load("our payment numbers", async () => (await (await serverApi()).GET("/api/v1/staff/payment-numbers", { signal: timeLimit() })).data?.numbers);

/** G-31: staff বাদে সবাই, যে শেষে login করেছে সে আগে */
export const loadStudents = (query: StudentQuery): Promise<StudentList | null> =>
  load("the students", async () => (await (await serverApi()).GET("/api/v1/students", { params: { query }, signal: timeLimit() })).data);

/** G-32। `missing`: এই id-র কেউ নেই, বা তিনি staff */
export const loadStudent = cache(async (id: string): Promise<Found<StudentDetails>> => {
  if (!isId(id)) return { state: "missing" };
  try {
    const { data, response } = await (await serverApi()).GET("/api/v1/students/{id}", { params: { path: { id } }, signal: timeLimit() });
    if (response.status === 404) return { state: "missing" };
    if (data) return { state: "ok", data };
    console.error("A student could not be loaded", response.status);
  } catch (error) {
    console.error("A student could not be loaded", error);
  }
  return { state: "failed" };
});

/** নতুন আগে; শুধু account আর device-এর ঘটনা */
export const loadStudentHistory = (id: string, before?: string): Promise<StudentHistory | null> =>
  load(
    "the history of a student",
    async () =>
      (await (await serverApi()).GET("/api/v1/students/{id}/history", { params: { path: { id }, query: { before } }, signal: timeLimit() })).data,
  );

/** G-28: সব role এক তালিকায় */
export const loadMembers = (query: MemberQuery): Promise<MemberList | null> =>
  load("the staff", async () => (await (await serverApi()).GET("/api/v1/staff-members", { params: { query }, signal: timeLimit() })).data);

/** যাঁরা এখনো login করেননি */
export const loadInvitations = cache((): Promise<Invitation[] | null> =>
  load("the invitations", async () => (await (await serverApi()).GET("/api/v1/staff-invitations", { signal: timeLimit() })).data?.invitations),
);

/** G-29। `missing`: এই id-র কেউ staff না */
export const loadMember = cache(async (id: string): Promise<Found<MemberDetails>> => {
  if (!isId(id)) return { state: "missing" };
  try {
    const { data, response } = await (await serverApi()).GET("/api/v1/staff-members/{id}", { params: { path: { id } }, signal: timeLimit() });
    if (response.status === 404) return { state: "missing" };
    if (data) return { state: "ok", data };
    console.error("A staff member could not be loaded", response.status);
  } catch (error) {
    console.error("A staff member could not be loaded", error);
  }
  return { state: "failed" };
});

export const loadMemberCourses = (id: string): Promise<MemberCourse[] | null> =>
  load(
    "the courses of a Teacher",
    async () =>
      (await (await serverApi()).GET("/api/v1/staff-members/{id}/courses", { params: { path: { id } }, signal: timeLimit() })).data?.courses,
  );

/** G-30, আর `userId` দিলে একজনের ইতিহাস; নতুন আগে */
export const loadHistory = (query: HistoryQuery): Promise<History | null> =>
  load("the history", async () => (await (await serverApi()).GET("/api/v1/audit-log", { params: { query }, signal: timeLimit() })).data);
