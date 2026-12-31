import type { ReactNode } from "react";
import { getLocale, getTranslations } from "next-intl/server";
import { defaultLocale, isLocale } from "@/i18n/config";
import type { History } from "@/lib/api/staff-types";
import { formatPrice } from "@/lib/format";
import { describeEntry, type HistoryWords } from "@/lib/history";
import { localize } from "@/lib/localized";
import { permissionNames } from "@/lib/member-permissions";
import { memberRoles } from "@/lib/member-search";
import { formatRecentMoment } from "@/lib/schedule-format";

export type HistoryRow = {
  id: string;
  when: string;
  /** null: একজনের ইতিহাসে তিনি নিজেই করেছেন, আবার লেখার দরকার নেই */
  who: string | null;
  what: ReactNode;
  reason: string | null;
};

const providers = ["bkash", "nagad", "rocket"] as const;

/** ইতিহাসের সারি, লেখা server-এ তৈরি। `ownId`: যিনি দেখছেন; `aboutId`: যাঁর ইতিহাস। */
export async function buildHistoryRows({ entries, names }: History, ownId: string, aboutId?: string): Promise<HistoryRow[]> {
  const [t, role, permission, provider, course, rawLocale] = await Promise.all([
    getTranslations("MemberAdmin.log"),
    getTranslations("Staff.roles"),
    getTranslations("MemberAdmin.switches.names"),
    getTranslations("PaymentAdmin.providers"),
    getTranslations("CourseAdmin"),
    getLocale(),
  ]);
  const locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const words: HistoryWords = {
    name: (id) => (typeof id === "string" && names[id] && localize(names[id], locale)) || t("noName"),
    text: (value) => (value && localize(value, locale)) || t("noName"),
    role: (value) => (memberRoles.some((one) => one === value) ? role(value as (typeof memberRoles)[number]) : value),
    permission: (value) => {
      const known = permissionNames.find((one) => one === value);
      return known ? permission(known) : value;
    },
    price: (taka) => (taka === null ? t("noName") : taka === 0 ? course("free") : formatPrice(taka, locale)),
    provider: (value) => {
      const known = providers.find((one) => one === value);
      return known ? provider(known) : value;
    },
    fields: (fields) => {
      const labels = fields.map((field) => t(`fields.${field}`));
      const last = labels.pop() ?? "";
      return labels.length > 0 ? t("and", { list: labels.join(", "), last }) : last;
    },
  };
  return entries.map((entry) => {
    const { key, values } = describeEntry(entry, words);
    const { actor } = entry;
    const who = !actor ? t("server") : actor.id === ownId ? t("you") : (actor.name ?? t("noName"));
    return {
      id: entry.id,
      when: formatRecentMoment(entry.occurredAt, locale),
      who: aboutId && actor?.id === aboutId ? null : who,
      what: t.rich(`say.${key}`, { ...values, b: (text) => <b>{text}</b> }),
      reason: entry.reason && t("reason", { reason: entry.reason }),
    };
  });
}
