import { getTranslations } from "next-intl/server";
import { MentorList } from "@/components/mentor-admin/mentor-list";
import { StaffLoadFailed } from "@/components/staff/staff-load-failed";
import { loadMentorSubjects, loadStaffMentors, requireSiteEditor } from "@/lib/api/staff";

export const instant = false;

export async function generateMetadata() {
  await requireSiteEditor();
  const t = await getTranslations("MentorAdmin");
  return { title: `${t("title")} | Academic Classes` };
}

// G-24 মেন্টরের তালিকা (AS-B18)
export default async function StaffMentorsPage() {
  await requireSiteEditor();
  const [mentors, subjects] = await Promise.all([loadStaffMentors(), loadMentorSubjects()]);
  if (!mentors || !subjects) return <StaffLoadFailed />;
  return <MentorList mentors={mentors} subjects={subjects} />;
}
