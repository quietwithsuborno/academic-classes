import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { CourseEditor } from "@/components/course-admin/course-editor";
import { StaffLoadFailed } from "@/components/staff/staff-load-failed";
import { StaffLoading } from "@/components/staff/staff-loading";
import { defaultLocale, isLocale } from "@/i18n/config";
import { loadCourseForStaff, loadCourseTeachers, loadQbClasses, loadStaffGrades, loadStaffMentors, requireCourseStaff } from "@/lib/api/staff";
import { localize } from "@/lib/localized";
import { getDisplay } from "@/lib/public-site";

export const instant = false;

type Props = PageProps<"/staff/courses/[id]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  await requireCourseStaff();
  const loaded = await loadCourseForStaff((await params).id);
  if (loaded.state === "missing") notFound();
  const locale = await getLocale();
  const t = await getTranslations("CourseAdmin");
  const name = loaded.state === "ok" && localize(loaded.data.course.title, isLocale(locale) ? locale : defaultLocale);
  return { title: `${name || t("title")} | Academic Classes` };
}

// G-23 একটা কোর্স (AS-B01, AS-B02, AS-B05)
export default function StaffCoursePage({ params }: Props) {
  return (
    <Suspense fallback={<StaffLoading />}>
      <StaffCourseContent params={params} />
    </Suspense>
  );
}

async function StaffCourseContent({ params }: Pick<Props, "params">) {
  const { id: userId, staff, manages } = await requireCourseStaff();
  const { id } = await params;
  const [loaded, siteDisplay, mentors, teachers, grades, qbClasses] = await Promise.all([
    loadCourseForStaff(id),
    getDisplay(),
    // বাকিগুলো Teacher-এর লাগে না, আর API তাঁকে দেয়ও না
    ...(manages ? ([loadStaffMentors(), loadCourseTeachers(id), loadStaffGrades(), loadQbClasses()] as const) : ([null, null, null, null] as const)),
  ]);
  if (loaded.state === "missing") notFound();
  if (loaded.state === "failed") return <StaffLoadFailed />;
  return (
    <CourseEditor
      key={id}
      userId={userId}
      {...loaded.data}
      mentors={mentors}
      teachers={teachers}
      grades={grades}
      qbClasses={qbClasses}
      siteDisplay={siteDisplay}
      canAssign={staff.role === "superAdmin"}
      canRemove={staff.permissions.includes("catalog.deleteCourses")}
    />
  );
}
