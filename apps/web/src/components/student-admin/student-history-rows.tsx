import { getLocale, getTranslations } from "next-intl/server";
import type { HistoryPart } from "@/components/staff/use-history";
import { defaultLocale, isLocale } from "@/i18n/config";
import type { StudentHistory } from "@/lib/api/staff-types";
import { formatRecentMoment } from "@/lib/schedule-format";

/** G-32-এর ইতিহাস (SU-B16), লেখা server-এ তৈরি। কে করেছেন তা বাক্যেই থাকে। `ownId`: যিনি দেখছেন। */
export async function buildStudentHistory({ entries, more }: StudentHistory, name: string, ownId: string): Promise<HistoryPart> {
  const [t, log, rawLocale] = await Promise.all([getTranslations("StudentAdmin.history"), getTranslations("MemberAdmin.log"), getLocale()]);
  const locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  return {
    rows: entries.map(({ id, occurredAt, actor, action, reason, details: { from, to } }) => {
      const values = { name, who: actor?.id === ownId ? "you" : "other", by: actor?.name ?? log("noName") };
      return {
        id,
        when: formatRecentMoment(occurredAt, locale),
        who: null,
        what: {
          "user.suspended": () => t("suspended", values),
          "user.unsuspended": () => t("unsuspended", values),
          "user.deviceChangesGranted": () => t("granted", { ...values, count: Number(to) - Number(from) }),
          "device.replaced": () => t("replaced", { name }),
        }[action](),
        reason: reason && log("reason", { reason }),
      };
    }),
    more,
  };
}
