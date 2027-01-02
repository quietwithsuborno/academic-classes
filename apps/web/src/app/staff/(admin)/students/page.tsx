import { Suspense } from "react";
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { outlineButton } from "@/components/common/buttons";
import { EmptyNote, EmptyState } from "@/components/common/empty-state";
import { StaffLoadFailed } from "@/components/staff/staff-load-failed";
import { StaffLoading } from "@/components/staff/staff-loading";
import { StudentFilters } from "@/components/student-admin/student-filters";
import { StudentList } from "@/components/student-admin/student-list";
import { buildStudentRows } from "@/components/student-admin/student-rows";
import { routes } from "@/config/site";
import { defaultLocale, isLocale } from "@/i18n/config";
import { loadStudents, requireStudentManager } from "@/lib/api/staff";
import { readStudentFilter, type StudentFilter, studentFilterParams, studentQuery } from "@/lib/student-search";
import { cn } from "@/lib/utils";

export const instant = false;

export async function generateMetadata() {
  await requireStudentManager();
  const t = await getTranslations("StudentAdmin");
  return { title: `${t("title")} | Academic Classes` };
}

// G-31 সব শিক্ষার্থী (SU-B03–B07)
export default async function StaffStudentsPage({ searchParams }: PageProps<"/staff/students">) {
  await requireStudentManager();
  const filter = readStudentFilter(await searchParams);
  const key = studentFilterParams(filter);
  const t = await getTranslations("StudentAdmin");
  return (
    <div className="flex flex-col gap-4 lg:gap-5">
      <h1 className="text-[22px] font-bold lg:text-[30px]">{t("title")}</h1>
      <Suspense key={key} fallback={<StaffLoading />}>
        <Students filter={filter} />
      </Suspense>
    </div>
  );
}

async function Students({ filter }: { filter: StudentFilter }) {
  const [list, rawLocale, t] = await Promise.all([loadStudents(studentQuery(filter)), getLocale(), getTranslations("StudentAdmin")]);
  if (list?.students.length === 0 && !filter.search && !filter.onlyClosed) {
    return <EmptyState title={t("empty")}>{t("emptyText")}</EmptyState>;
  }
  const everyone = (
    <Link href={routes.staffStudents} className={cn(outlineButton, "self-start")}>
      {t("everyone")}
    </Link>
  );
  const by = !filter.search ? "nothing" : filter.search.includes("@") ? "gmail" : "name";
  return (
    <>
      <StudentFilters filter={filter} />
      {!list ? (
        <StaffLoadFailed />
      ) : list.students.length === 0 ? (
        <>
          <EmptyNote>{t(filter.onlyClosed ? "noneClosed" : "none", { by })}</EmptyNote>
          {everyone}
        </>
      ) : (
        <div className="flex flex-col items-start gap-4">
          <StudentList
            filter={filter}
            first={{ rows: await buildStudentRows(list, isLocale(rawLocale) ? rawLocale : defaultLocale), next: list.next }}
          />
          {filter.search && everyone}
        </div>
      )}
    </>
  );
}
