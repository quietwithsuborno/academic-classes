import { Suspense } from "react";
import { getLocale, getTranslations } from "next-intl/server";
import { EmptyNote } from "@/components/common/empty-state";
import { CourseFilters } from "@/components/course-admin/course-filters";
import { buildCourseRows } from "@/components/course-admin/course-rows";
import { CourseTable } from "@/components/course-admin/course-table";
import { NewCourseButton } from "@/components/course-admin/new-course-dialog";
import { StaffLoadFailed } from "@/components/staff/staff-load-failed";
import { StaffLoading } from "@/components/staff/staff-loading";
import { defaultLocale, isLocale } from "@/i18n/config";
import { type CourseQuery, loadStaffCourses, loadStaffGrades, requireCourseStaff } from "@/lib/api/staff";
import { localize } from "@/lib/localized";

export const instant = false;

// G-22 কোর্সের তালিকা (AS-B03, AS-B04)। খোঁজ আর filter ঠিকানায়, তাই back করলে বা link পাঠালে একই তালিকা।
export async function generateMetadata() {
  const t = await getTranslations("CourseAdmin");
  return { title: `${t("title")} | Academic Classes` };
}

const statuses = ["draft", "published", "archived", "discarded"] as const;

function readQuery(params: Awaited<PageProps<"/staff/courses">["searchParams"]>): CourseQuery {
  const one = (name: string) => {
    const value = params[name];
    return (typeof value === "string" && value.trim()) || undefined;
  };
  const grade = one("grade");
  return {
    status: statuses.find((status) => status === one("status")),
    grade: grade && /^[0-9a-f-]{36}$/i.test(grade) ? grade : undefined,
    search: one("search")?.slice(0, 100),
  };
}

export default function StaffCoursesPage({ searchParams }: PageProps<"/staff/courses">) {
  return (
    <Suspense fallback={<StaffLoading />}>
      <StaffCourses searchParams={searchParams} />
    </Suspense>
  );
}

async function StaffCourses({ searchParams }: Pick<PageProps<"/staff/courses">, "searchParams">) {
  const { manages } = await requireCourseStaff();
  const query = readQuery(await searchParams);
  const t = await getTranslations("CourseAdmin");
  const rawLocale = await getLocale();
  const locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const [list, grades] = await Promise.all([loadStaffCourses(query), manages ? loadStaffGrades() : null]);
  const gradeOptions = (grades ?? []).map(({ id, name }) => ({ value: id, label: localize(name, locale) }));
  const rows = list && (await buildCourseRows(list.courses, locale));

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[22px] font-bold lg:text-[30px]">{t("title")}</h1>
        {manages && <NewCourseButton grades={gradeOptions} />}
      </div>
      {/* Teacher-এর নিজের কোর্স হাতে গোনা */}
      {manages && (
        <CourseFilters
          key={JSON.stringify(query)}
          query={query}
          grades={gradeOptions}
          statuses={statuses.map((status) => ({ value: status, label: t(`status.${status}`) }))}
        />
      )}
      {!rows ? (
        <StaffLoadFailed />
      ) : rows.length === 0 ? (
        <EmptyNote>{t(query.search || query.grade || query.status ? "emptyFilter" : manages ? "empty" : "emptyTeacher")}</EmptyNote>
      ) : (
        // নতুন তথ্য এলে "আরও দেখুন"-এর পুরোনো সারি যাতে না থাকে
        <CourseTable key={JSON.stringify([query, rows])} query={query} first={rows} more={list?.more ?? false} isOwn={!manages} />
      )}
    </div>
  );
}
