import { ArrowLeftIcon } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { focusRing } from "@/components/common/buttons";
import { EditContactButton } from "@/components/member-admin/edit-contact";
import { buildHistoryRows } from "@/components/member-admin/history-rows";
import { MemberAccount } from "@/components/member-admin/member-account";
import { type MemberCourseRow, MemberCourses } from "@/components/member-admin/member-courses";
import { MemberHistory } from "@/components/member-admin/member-history";
import { ChangeRoleButton } from "@/components/member-admin/member-role";
import { MemberSwitches } from "@/components/member-admin/member-switches";
import { StaffBadge } from "@/components/staff/staff-badge";
import { StaffCard } from "@/components/staff/staff-card";
import { StaffLoadFailed } from "@/components/staff/staff-load-failed";
import { StaffNote } from "@/components/staff/staff-note";
import { routes } from "@/config/site";
import { defaultLocale, isLocale } from "@/i18n/config";
import { loadHistory, loadMember, loadMemberCourses, requireSuperAdmin } from "@/lib/api/staff";
import type { MemberCourse, MemberDetails } from "@/lib/api/staff-types";
import { localize } from "@/lib/localized";
import { daysFromToday, formatDayMonth, formatFullDate } from "@/lib/schedule-format";
import { cn } from "@/lib/utils";

export const instant = false;

type Props = PageProps<"/staff/members/[id]">;

export async function generateMetadata({ params }: Props) {
  await requireSuperAdmin();
  const [found, t] = await Promise.all([loadMember((await params).id), getTranslations("MemberAdmin")]);
  return { title: `${found.state === "ok" ? found.data.name : t("title")} | Academic Classes` };
}

// G-29 একজন staff (ST-B09–B18)
export default async function StaffMemberPage({ params }: Props) {
  const { id: ownId } = await requireSuperAdmin();
  const found = await loadMember((await params).id);
  if (found.state === "missing") notFound();
  if (found.state === "failed") return <StaffLoadFailed />;
  const member = found.data;
  const isOwn = member.id === ownId;
  const isSuspended = member.status === "suspended";
  const isTeacher = !isSuspended && member.staffRole === "teacher";
  const [t, courses, history] = await Promise.all([
    getTranslations("MemberAdmin"),
    isTeacher ? loadMemberCourses(member.id).then(buildCourseRows) : null,
    loadHistory({ userId: member.id }),
  ]);
  const historyRows = history && { rows: await buildHistoryRows(history, ownId, member.id), more: history.more };
  const courseNames = courses && courses.map(({ title }) => title);
  const can = (name: MemberDetails["permissions"][number]["name"]) => member.permissions.some((one) => one.name === name && one.allowed);
  return (
    <div className="flex flex-col gap-4 lg:gap-5">
      <Link href={routes.staffMembers} className={cn("inline-flex min-h-11 items-center gap-1.5 self-start text-[15px] hover:text-primary", focusRing)}>
        <ArrowLeftIcon aria-hidden="true" className="size-[18px]" />
        {t("back")}
      </Link>
      <Top member={member} isOwn={isOwn} courses={courseNames} />
      {isSuspended && <SuspendedNote member={member} ownId={ownId} />}
      {!isSuspended && !isOwn && member.staffRole === "superAdmin" && (
        <StaffNote>{t.rich("superAdmin", { name: member.name, b: (text) => <b>{text}</b> })}</StaffNote>
      )}
      {isTeacher && (
        <MemberCourses
          teacher={{ id: member.id, name: member.name, canOpenCourses: can("catalog.editOwnCourse") || can("catalog.manageCourses") }}
          courses={courses}
        />
      )}
      {!isSuspended && member.staffRole !== "superAdmin" && <MemberSwitches member={member} />}
      <div className="grid items-start gap-4 md:grid-cols-2 lg:gap-5">
        <MemberHistory key={historyRows?.rows[0]?.id} member={{ id: member.id, name: member.name }} isOwn={isOwn} first={historyRows} />
        {isOwn ? (
          <StaffCard title={t("account.yours")}>
            <p className="text-[15px]">{t("account.own")}</p>
          </StaffCard>
        ) : (
          <MemberAccount member={{ id: member.id, name: member.name, staffRole: member.staffRole, status: member.status }} courses={courseNames} />
        )}
      </div>
    </div>
  );
}

async function buildCourseRows(courses: MemberCourse[] | null): Promise<MemberCourseRow[] | null> {
  const [t, tc, rawLocale] = await Promise.all([getTranslations("MemberAdmin.courses"), getTranslations("CourseAdmin"), getLocale()]);
  const locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  // অনেক আগের হলে সাল ছাড়া বোঝা যায় না
  const day = (iso: string) => (daysFromToday(iso) > -180 ? formatDayMonth(iso, locale) : formatFullDate(iso, locale));
  return (
    courses &&
    courses.map(({ id, title, grade, status, assignedAt }) => ({
      id,
      title: localize(title, locale) || tc("noName"),
      detail: [localize(grade.name, locale), status === "published" ? null : tc(`status.${status}`), t("since", { date: day(assignedAt) })]
        .filter(Boolean)
        .join(" · "),
    }))
  );
}

async function Top({ member, isOwn, courses }: { member: MemberDetails; isOwn: boolean; courses: string[] | null }) {
  const [t, role] = await Promise.all([getTranslations("MemberAdmin"), getTranslations("Staff.roles")]);
  const { id, name, email, phone, address, staffRole, status } = member;
  return (
    <div className="flex flex-wrap items-start gap-3 md:gap-4">
      <span aria-hidden="true" className="grid size-12 shrink-0 place-items-center rounded-full border bg-card text-xl font-bold text-secondary-foreground md:size-16 md:text-2xl">
        {name.charAt(0)}
      </span>
      <div className="min-w-0 flex-[1_1_240px]">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <h1 className="min-w-0 text-[22px] leading-snug font-bold break-words lg:text-[30px]">{isOwn ? t("you", { name }) : name}</h1>
          <span className="inline-flex min-h-[26px] items-center rounded-full border bg-card px-2.5 text-[13px] font-semibold text-secondary-foreground">
            {role(staffRole)}
          </span>
          {status === "suspended" && <StaffBadge on={false}>{t("suspended")}</StaffBadge>}
        </div>
        <div className="flex flex-wrap items-center gap-x-5 text-[15px] text-muted-foreground">
          <span className="min-w-0 wrap-anywhere">{email}</span>
          <span>{phone ?? t("noPhone")}</span>
          <span className="min-w-0 wrap-anywhere">{address ?? t("noAddress")}</span>
          <EditContactButton member={{ id, name, phone, address }} isOwn={isOwn} />
        </div>
      </div>
      {!isOwn && status !== "suspended" && <ChangeRoleButton member={{ id, name, staffRole, permissions: member.permissions }} courses={courses} />}
    </div>
  );
}

async function SuspendedNote({ member: { name, suspension }, ownId }: { member: MemberDetails; ownId: string }) {
  const [t, rawLocale] = await Promise.all([getTranslations("MemberAdmin.off"), getLocale()]);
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
