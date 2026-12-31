import { Suspense } from "react";
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { outlineButton } from "@/components/common/buttons";
import { EmptyNote } from "@/components/common/empty-state";
import { MemberFilters } from "@/components/member-admin/member-filters";
import { InvitationList, MemberList } from "@/components/member-admin/member-list";
import { MembersPage } from "@/components/member-admin/members-page";
import { StaffLoadFailed } from "@/components/staff/staff-load-failed";
import { StaffLoading } from "@/components/staff/staff-loading";
import { routes } from "@/config/site";
import { defaultLocale, isLocale } from "@/i18n/config";
import { loadInvitations, loadMembers, requireSuperAdmin } from "@/lib/api/staff";
import { findInvitations, type MemberFilter, memberFilterParams, readMemberFilter } from "@/lib/member-search";
import { cn } from "@/lib/utils";

export const instant = false;

export async function generateMetadata() {
  await requireSuperAdmin();
  const t = await getTranslations("MemberAdmin");
  return { title: `${t("title")} | Academic Classes` };
}

// G-28 সব staff (ST-B02–B04)
export default async function StaffMembersPage({ searchParams }: PageProps<"/staff/members">) {
  const { id } = await requireSuperAdmin();
  const filter = readMemberFilter(await searchParams);
  return (
    <MembersPage
      current={routes.staffMembers}
      tools={
        <Suspense>
          <Filters filter={filter} />
        </Suspense>
      }
    >
      <Suspense fallback={<StaffLoading />}>{filter.waiting ? <Waiting filter={filter} ownId={id} /> : <Members filter={filter} ownId={id} />}</Suspense>
    </MembersPage>
  );
}

const readLocale = async () => {
  const locale = await getLocale();
  return isLocale(locale) ? locale : defaultLocale;
};

/** কয়জন এখনো login করেননি, তা সব তালিকাতেই filter-এ লেখা থাকে */
async function Filters({ filter }: { filter: MemberFilter }) {
  const [invitations, t] = await Promise.all([loadInvitations(), getTranslations("MemberAdmin.filter")]);
  return <MemberFilters key={memberFilterParams(filter)} filter={filter} waitingLabel={t("waiting", { count: invitations?.length ?? 0 })} />;
}

async function Members({ filter: { search, role }, ownId }: { filter: MemberFilter; ownId: string }) {
  const [list, locale, t] = await Promise.all([loadMembers({ search, role }), readLocale(), getTranslations("MemberAdmin")]);
  if (!list) return <StaffLoadFailed />;
  if (list.staff.length === 0) return <NotFound text={t("noneFound")} />;
  return (
    <>
      <MemberList staff={list.staff} ownId={ownId} locale={locale} />
      <p role="status" className="text-sm text-muted-foreground">
        {t(list.more ? "countMore" : "count", { count: list.staff.length })}
      </p>
    </>
  );
}

async function Waiting({ filter, ownId }: { filter: MemberFilter; ownId: string }) {
  const [all, locale, t] = await Promise.all([loadInvitations(), readLocale(), getTranslations("MemberAdmin")]);
  if (!all) return <StaffLoadFailed />;
  if (all.length === 0) return <EmptyNote>{t("noneWaiting")}</EmptyNote>;
  const found = findInvitations(all, filter);
  if (found.length === 0) return <NotFound text={t("noneFoundWaiting")} waiting />;
  return <InvitationList invitations={found} ownId={ownId} locale={locale} />;
}

async function NotFound({ text, waiting = false }: { text: string; waiting?: boolean }) {
  const t = await getTranslations("MemberAdmin");
  return (
    <div className="flex flex-col gap-3">
      <EmptyNote>{text}</EmptyNote>
      <Link href={`${routes.staffMembers}${memberFilterParams({ waiting })}`} className={cn(outlineButton, "self-start")}>
        {t("clearFilter")}
      </Link>
    </div>
  );
}
