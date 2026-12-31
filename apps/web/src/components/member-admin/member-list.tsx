import { getTranslations } from "next-intl/server";
import { StaffBadge } from "@/components/staff/staff-badge";
import { routes } from "@/config/site";
import type { Locale } from "@/i18n/config";
import type { Invitation, MemberList as Members } from "@/lib/api/staff-types";
import { formatDayMonthOf, formatRecentMoment } from "@/lib/schedule-format";
import { InvitationActions } from "./invitation-actions";
import { StaffRows } from "@/components/staff/staff-rows";

/** G-28 "Login করেছেন" (ST-B02): সারি চাপলে তাঁর page */
export async function MemberList({ staff, ownId, locale }: { staff: Members["staff"]; ownId: string; locale: Locale }) {
  const t = await getTranslations("MemberAdmin");
  const role = await getTranslations("Staff.roles");
  const missing = <span className="text-sm text-muted-foreground">{t("notGiven")}</span>;
  return (
    <StaffRows
      label={t("list")}
      grid="[--columns:minmax(0,4fr)_minmax(0,5fr)_minmax(0,4fr)_minmax(0,5fr)_minmax(0,4fr)_minmax(0,5fr)_20px]"
      rows={staff.map((person) => ({
        id: person.id,
        href: routes.staffMember(person.id),
        cells: [
          { name: t("col.name"), value: <b className="list-name">{person.id === ownId ? t("you", { name: person.name }) : person.name}</b> },
          { name: t("col.gmail"), value: person.email },
          { name: t("col.phone"), value: person.phone ?? missing, needsName: !person.phone },
          { name: t("col.address"), value: person.address ?? missing, needsName: !person.address },
          {
            name: t("col.role"),
            value: (
              <span className="inline-flex flex-wrap items-center gap-2">
                {role(person.staffRole)}
                {person.status === "suspended" && <StaffBadge on={false}>{t("suspended")}</StaffBadge>}
              </span>
            ),
          },
          { name: t("col.lastLogin"), value: formatRecentMoment(person.lastLoginAt, locale), needsName: true },
        ],
      }))}
    />
  );
}

/** G-28 "এখনো login করেননি" (ST-B04) */
export async function InvitationList({ invitations, ownId, locale }: { invitations: Invitation[]; ownId: string; locale: Locale }) {
  const t = await getTranslations("MemberAdmin");
  const role = await getTranslations("Staff.roles");
  const missing = <span className="text-sm text-muted-foreground">{t("notGiven")}</span>;
  return (
    <StaffRows
      label={t("waitingList")}
      grid="[--columns:minmax(0,4fr)_minmax(0,3fr)_minmax(0,3fr)_minmax(0,2fr)_minmax(0,4fr)_minmax(0,7fr)]"
      rows={invitations.map((invitation) => ({
        id: invitation.id,
        cells: [
          { name: t("col.gmail"), value: <b>{invitation.email}</b> },
          { name: t("col.phone"), value: invitation.phone ?? missing, needsName: !invitation.phone },
          { name: t("col.address"), value: invitation.address ?? missing, needsName: !invitation.address },
          { name: t("col.role"), value: role(invitation.role) },
          {
            name: t("col.invitation"),
            value: invitation.expired ? <b>{t("expired")}</b> : t("loginBy", { date: formatDayMonthOf(invitation.expiresAt, locale) }),
          },
          { name: "actions", value: <InvitationActions invitation={invitation} ownId={ownId} />, isAction: true },
        ],
      }))}
    />
  );
}
