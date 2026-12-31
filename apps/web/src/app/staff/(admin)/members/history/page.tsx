import { Suspense } from "react";
import { getTranslations } from "next-intl/server";
import { EmptyNote } from "@/components/common/empty-state";
import { HistoryFilter } from "@/components/member-admin/history-filter";
import { HistoryList } from "@/components/member-admin/history-list";
import { buildHistoryRows } from "@/components/member-admin/history-rows";
import { MembersPage } from "@/components/member-admin/members-page";
import { StaffLoadFailed } from "@/components/staff/staff-load-failed";
import { StaffLoading } from "@/components/staff/staff-loading";
import { routes } from "@/config/site";
import { loadHistory, loadMembers, requireSuperAdmin } from "@/lib/api/staff";

export const instant = false;

export async function generateMetadata() {
  await requireSuperAdmin();
  const t = await getTranslations("MemberAdmin");
  return { title: `${t("historyTitle")} | Academic Classes` };
}

// G-30 ইতিহাস: কোন staff কখন কী বদলেছেন (ST-B18)
export default async function StaffHistoryPage({ searchParams }: PageProps<"/staff/members/history">) {
  const { id } = await requireSuperAdmin();
  const { by } = await searchParams;
  const actorId = typeof by === "string" && /^[0-9a-f-]{36}$/i.test(by) ? by : undefined;
  return (
    <MembersPage
      current={routes.staffHistory}
      tools={
        <Suspense>
          <Filter ownId={id} actorId={actorId} />
        </Suspense>
      }
    >
      <Suspense key={actorId} fallback={<StaffLoading />}>
        <History ownId={id} actorId={actorId} />
      </Suspense>
    </MembersPage>
  );
}

async function Filter({ ownId, actorId }: { ownId: string; actorId?: string }) {
  const [list, t] = await Promise.all([loadMembers({}), getTranslations("MemberAdmin")]);
  const people = (list?.staff ?? []).map(({ id, name }) => ({ value: id, label: id === ownId ? t("you", { name }) : name }));
  // তিনি এখন আর staff না, link-টা পুরোনো
  if (actorId && !people.some(({ value }) => value === actorId)) people.push({ value: actorId, label: t("log.formerStaff") });
  return <HistoryFilter by={actorId ?? ""} people={people} />;
}

async function History({ ownId, actorId }: { ownId: string; actorId?: string }) {
  const query = actorId ? { actorId } : {};
  const [part, t] = await Promise.all([loadHistory(query), getTranslations("MemberAdmin.log")]);
  if (!part) return <StaffLoadFailed />;
  if (part.entries.length === 0) return <EmptyNote>{t(actorId ? "noneBy" : "none")}</EmptyNote>;
  return <HistoryList key={part.entries[0].id} query={query} first={{ rows: await buildHistoryRows(part, ownId), more: part.more }} />;
}
