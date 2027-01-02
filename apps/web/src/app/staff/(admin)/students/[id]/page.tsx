import { ArrowLeftIcon } from "lucide-react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { focusRing } from "@/components/common/buttons";
import { StaffBadge } from "@/components/staff/staff-badge";
import { StaffLoadFailed } from "@/components/staff/staff-load-failed";
import { StaffNote } from "@/components/staff/staff-note";
import { StudentAccount } from "@/components/student-admin/student-account";
import { StudentCourses, StudentDevices } from "@/components/student-admin/student-cards";
import { StudentHistoryCard } from "@/components/student-admin/student-history";
import { buildStudentHistory } from "@/components/student-admin/student-history-rows";
import { routes } from "@/config/site";
import { defaultLocale, isLocale } from "@/i18n/config";
import { loadMember, loadStudent, loadStudentHistory, requireStudentManager } from "@/lib/api/staff";
import type { StudentDetails } from "@/lib/api/staff-types";
import { localize } from "@/lib/localized";
import { formatDayMonth, formatFullDate, formatRecentMoment } from "@/lib/schedule-format";
import { cn } from "@/lib/utils";

export const instant = false;

type Props = PageProps<"/staff/students/[id]">;

export async function generateMetadata({ params }: Props) {
  await requireStudentManager();
  const [found, t] = await Promise.all([loadStudent((await params).id), getTranslations("StudentAdmin")]);
  return { title: `${found.state === "ok" ? found.data.name : t("title")} | Academic Classes` };
}

// G-32 একজন শিক্ষার্থী (SU-B08–B16)
export default async function StaffStudentPage({ params }: Props) {
  const { id: ownId, isSuperAdmin, checksPayments } = await requireStudentManager();
  const { id } = await params;
  const found = await loadStudent(id);
  if (found.state === "missing") {
    // এর মাঝে staff হয়ে গেছেন
    if (isSuperAdmin && (await loadMember(id)).state === "ok") redirect(routes.staffMember(id));
    notFound();
  }
  if (found.state === "failed") return <StaffLoadFailed />;
  const student = found.data;
  const [t, history] = await Promise.all([getTranslations("StudentAdmin"), loadStudentHistory(id)]);
  const firstHistory = history && (await buildStudentHistory(history, student.name, ownId));
  return (
    <div className="flex flex-col gap-4 lg:gap-5">
      <Link href={routes.staffStudents} className={cn("inline-flex min-h-11 items-center gap-1.5 self-start text-[15px] hover:text-primary", focusRing)}>
        <ArrowLeftIcon aria-hidden="true" className="size-[18px]" />
        {t("back")}
      </Link>
      <Top student={student} />
      {student.status === "suspended" && <SuspendedNote student={student} ownId={ownId} />}
      <div className="grid items-start gap-4 md:grid-cols-2 lg:gap-5">
        <StudentCourses student={student} canSeePayments={checksPayments} />
        <StudentDevices student={student} />
        <StudentHistoryCard key={firstHistory?.rows[0]?.id} student={{ id, name: student.name }} first={firstHistory} />
        <StudentAccount student={{ id, name: student.name, status: student.status }} />
      </div>
    </div>
  );
}

async function Top({ student: { name, email, status, createdAt, lastLoginAt, study } }: { student: StudentDetails }) {
  const [t, rawLocale] = await Promise.all([getTranslations("StudentAdmin"), getLocale()]);
  const locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const isEnrolled = study?.courses.some(({ isOpen }) => isOpen) ?? false;
  return (
    <div className="flex flex-wrap items-start gap-3 md:gap-4">
      <span aria-hidden="true" className="grid size-12 shrink-0 place-items-center rounded-full border bg-card text-xl font-bold text-secondary-foreground md:size-16 md:text-2xl">
        {name.charAt(0)}
      </span>
      <div className="flex min-w-0 flex-[1_1_240px] flex-col gap-1">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <h1 className="min-w-0 text-[22px] leading-snug font-bold break-words lg:text-[30px]">{name}</h1>
          {study && <StaffBadge on={isEnrolled}>{t(isEnrolled ? "isEnrolled" : "notEnrolled")}</StaffBadge>}
          {status === "suspended" && <StaffBadge on={false}>{t("closed")}</StaffBadge>}
        </div>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-0.5 text-[15px] text-muted-foreground">
          <span className="min-w-0 wrap-anywhere">{email}</span>
          {study && <span>{study.grade ? t("gradeIs", { grade: localize(study.grade.name, locale) }) : t("noGrade")}</span>}
          <span>{t("firstLogin", { date: formatFullDate(createdAt, locale) })}</span>
          <span>{t("lastLogin", { time: formatRecentMoment(lastLoginAt, locale) })}</span>
        </div>
      </div>
    </div>
  );
}

async function SuspendedNote({ student: { name, suspension }, ownId }: { student: StudentDetails; ownId: string }) {
  const [t, rawLocale] = await Promise.all([getTranslations("StudentAdmin.off"), getLocale()]);
  const locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const by = suspension?.by;
  return (
    <StaffNote>
      <b>{t("now", { name })}</b>{" "}
      {suspension && by && t("by", { who: by.id === ownId ? "you" : "other", by: by.name ?? "", date: formatDayMonth(suspension.at, locale) })}{" "}
      {suspension?.reason && t("reason", { reason: suspension.reason })}
    </StaffNote>
  );
}
