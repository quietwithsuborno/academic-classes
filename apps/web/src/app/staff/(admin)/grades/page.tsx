import { getTranslations } from "next-intl/server";
import { GradesEditor } from "@/components/grade-admin/grades-editor";
import { StaffLoadFailed } from "@/components/staff/staff-load-failed";
import { loadQbClasses, loadStaffGrades, loadSubjectUsage, requireCourseManager } from "@/lib/api/staff";

export const instant = false;

export async function generateMetadata() {
  await requireCourseManager();
  const t = await getTranslations("GradeAdmin");
  return { title: `${t("title")} | Academic Classes` };
}

// G-08 শ্রেণি ও বিষয় (AS-B17)
export default async function StaffGradesPage() {
  const { staff } = await requireCourseManager();
  const [grades, classes, usage] = await Promise.all([loadStaffGrades(), loadQbClasses(), loadSubjectUsage()]);
  if (!grades || !classes) return <StaffLoadFailed />;
  return <GradesEditor grades={grades} classes={classes} usage={usage} canEditSubjects={staff.permissions.includes("qb.topics")} />;
}
