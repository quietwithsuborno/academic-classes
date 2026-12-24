import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { EyeIcon } from "lucide-react";
import { outlineButton } from "@/components/common/buttons";
import { CourseDetailView } from "@/components/course-detail/course-detail-view";
import { StaffLoadFailed } from "@/components/staff/staff-load-failed";
import { routes } from "@/config/site";
import { loadCourseForStaff, requireCourseManager } from "@/lib/api/staff";
import { toCoursePreview } from "@/lib/api/staff-preview";

export const instant = false;

type Props = PageProps<"/staff/course-preview/[id]">;

export async function generateMetadata({ params }: Props) {
  // এখানেও পাহারা: নিচের Suspense-এর ভেতরে শুধু থাকলে 404 বা redirect-এর আগেই 200 চলে যেত
  await requireCourseManager();
  if ((await loadCourseForStaff((await params).id)).state === "missing") notFound();
  const t = await getTranslations("CourseAdmin");
  return { title: `${t("preview")} | Academic Classes` };
}

// G-23 "যেমন দেখাবে": আসল course page-এর একই component, শেষ জমা হওয়া লেখা দিয়ে। Admin-এর sidebar নেই, নইলে মাপ আলাদা হতো।
export default function CoursePreviewPage({ params }: Props) {
  return (
    <Suspense>
      <CoursePreviewContent params={params} />
    </Suspense>
  );
}

async function CoursePreviewContent({ params }: Pick<Props, "params">) {
  await requireCourseManager();
  const { id } = await params;
  const loaded = await loadCourseForStaff(id);
  if (loaded.state === "missing") notFound();
  const t = await getTranslations("CourseAdmin");
  const preview = loaded.state === "ok" ? await toCoursePreview(loaded.data) : null;
  return (
    <>
      <div className="sticky top-0 z-40 border-b bg-secondary text-secondary-foreground">
        <div className="mx-auto flex min-h-16 max-w-page flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2 lg:px-6">
          <EyeIcon aria-hidden="true" className="size-5 shrink-0" />
          <p className="min-w-0 flex-[1_1_220px] text-[15px]">{t("previewBar")}</p>
          <Link href={routes.staffCourse(id)} className={outlineButton}>
            {t("previewClose")}
          </Link>
        </div>
      </div>
      {preview ? (
        <CourseDetailView
          data={preview.data}
          preview={{ noPriceText: preview.hasPrice ? null : t("listing.cardNoPrice"), lectureVideos: preview.lectureVideos }}
        />
      ) : (
        <main className="mx-auto max-w-page px-4 py-10 lg:px-6">
          <StaffLoadFailed />
        </main>
      )}
    </>
  );
}
