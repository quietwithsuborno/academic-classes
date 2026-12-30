import { Suspense } from "react";
import { getTranslations } from "next-intl/server";
import { SiteEditor } from "@/components/site-admin/site-editor";
import { StaffLoadFailed } from "@/components/staff/staff-load-failed";
import { StaffLoading } from "@/components/staff/staff-loading";
import { loadPaymentNumbers, loadSiteDrafts, requireSiteEditor } from "@/lib/api/staff";
import { getCourses } from "@/lib/public-site";
import { currentTime, dayKey } from "@/lib/schedule-format";

export const instant = false;

export async function generateMetadata() {
  await requireSiteEditor();
  const t = await getTranslations("SiteAdmin");
  return { title: `${t("title")} | Academic Classes` };
}

// G-25 সাইটের লেখা (AS-B19–AS-B21)
export default function StaffSitePage() {
  return (
    <Suspense fallback={<StaffLoading />}>
      <StaffSiteContent />
    </Suspense>
  );
}

async function StaffSiteContent() {
  const { isSuperAdmin } = await requireSiteEditor();
  // Banner-এর জন্য শুধু সাইটে থাকা কোর্স, তাই public তালিকাটাই; কোর্সের অনুমতি ছাড়াও চলে
  const [drafts, courses, numbers] = await Promise.all([loadSiteDrafts(), getCourses(), isSuperAdmin ? loadPaymentNumbers() : null]);
  if (!drafts || (isSuperAdmin && !numbers)) return <StaffLoadFailed />;
  return (
    <SiteEditor
      drafts={drafts}
      courses={courses && courses.map(({ id, title }) => ({ id, title }))}
      today={dayKey(currentTime())}
      numbers={numbers}
    />
  );
}
