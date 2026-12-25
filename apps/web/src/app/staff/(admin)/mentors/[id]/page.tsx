import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { MentorEditor } from "@/components/mentor-admin/mentor-editor";
import { StaffLoadFailed } from "@/components/staff/staff-load-failed";
import { StaffLoading } from "@/components/staff/staff-loading";
import { loadMentor, loadMentorAccounts, loadMentorSubjects, loadStaffMentors, requireSiteEditor } from "@/lib/api/staff";
import { getCurrentLocale } from "@/lib/current-locale";
import { localize } from "@/lib/localized";
import { currentYear } from "@/lib/schedule-format";

export const instant = false;

type Props = PageProps<"/staff/mentors/[id]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  await requireSiteEditor();
  const loaded = await loadMentor((await params).id);
  if (loaded.state === "missing") notFound();
  const t = await getTranslations("MentorAdmin");
  const name = loaded.state === "ok" && localize((loaded.data.draft ?? loaded.data.live).name, await getCurrentLocale());
  return { title: `${name || t("title")} | Academic Classes` };
}

// G-24 একজন মেন্টর (AS-B18)
export default function StaffMentorPage({ params }: Props) {
  return (
    <Suspense fallback={<StaffLoading />}>
      <StaffMentorContent params={params} />
    </Suspense>
  );
}

async function StaffMentorContent({ params }: Pick<Props, "params">) {
  await requireSiteEditor();
  const { id } = await params;
  const [loaded, subjects, accounts, mentors] = await Promise.all([loadMentor(id), loadMentorSubjects(), loadMentorAccounts(), loadStaffMentors()]);
  if (loaded.state === "missing") notFound();
  if (loaded.state === "failed" || !subjects) return <StaffLoadFailed />;
  // একটা account একজন মেন্টরেরই হয়, তাই অন্যদেরগুলো বাছার তালিকায় নেই
  const taken = new Set(mentors?.filter((mentor) => mentor.id !== id).map(({ teacherUserId }) => teacherUserId));
  return (
    <MentorEditor
      key={id}
      mentor={loaded.data}
      subjects={subjects}
      accounts={accounts && accounts.filter((account) => !taken.has(account.id))}
      thisYear={currentYear()}
    />
  );
}
