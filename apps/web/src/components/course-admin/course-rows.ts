import { getTranslations } from "next-intl/server";
import type { StaffCourse, StaffCourseRow } from "@/lib/api/staff-types";
import type { Locale } from "@/i18n/config";
import { formatPrice } from "@/lib/format";
import { localize } from "@/lib/localized";
import { daysFromToday, formatClock, formatDayMonth, formatFullDate } from "@/lib/schedule-format";

/** G-22-এর এক সারি, লেখা server-এ তৈরি */
export type CourseRow = {
  id: string;
  title: string;
  grade: string;
  price: string;
  status: StaffCourse["status"];
  statusLabel: string;
  changed: string;
  /** Teacher-এর নিজের তালিকার কলাম (ST-B19) */
  own: { paid: string | null; kind: string; price: string; published: string };
};

/** API-র layout ৪ মানে লাইভ কোর্স, বাকিগুলো রেকর্ডেড */
const LIVE_LAYOUT = 4;

export async function buildCourseRows(courses: StaffCourseRow[], locale: Locale): Promise<CourseRow[]> {
  const t = await getTranslations("CourseAdmin");
  const changed = (iso: string) => {
    const day = daysFromToday(iso);
    if (day === 0) return t("today", { time: formatClock(iso, locale) });
    if (day === -1) return t("yesterday");
    // অনেক আগের হলে সাল ছাড়া বোঝা যায় না
    return day > -180 ? formatDayMonth(iso, locale) : formatFullDate(iso, locale);
  };
  return courses.map(({ id, title, grade, priceTaka, status, layout, firstPublishedAt, updatedAt }) => ({
    id,
    title: localize(title, locale) || t("noName"),
    grade: localize(grade.name, locale),
    price: priceTaka === null ? t("noPrice") : priceTaka === 0 ? t("free") : formatPrice(priceTaka, locale),
    status,
    statusLabel: t(`status.${status}`),
    changed: changed(updatedAt),
    own: {
      paid: priceTaka === null ? null : t(priceTaka === 0 ? "free" : "paid"),
      kind: t(layout === LIVE_LAYOUT ? "live" : "recorded"),
      price: priceTaka === null ? t("noPrice") : formatPrice(priceTaka, locale),
      published: firstPublishedAt ? formatFullDate(firstPublishedAt, locale) : t("neverPublished"),
    },
  }));
}
