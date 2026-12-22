import { getTranslations } from "next-intl/server";
import type { Locale } from "@/i18n/config";
import { localize } from "@/lib/localized";
import { getMockCourses } from "@/lib/mock-data/courses";
import { daysFromToday, formatClock, formatDayMonth } from "@/lib/schedule-format";
import { formatRelativeShort } from "@/lib/time-ago";
import type { AppNotification, NotificationKind } from "@/lib/types";

// D-13: নোটিফিকেশনকে দেখানোর লেখায় বদলানো (server-এ) — page আর ঘণ্টার ছোট তালিকা দুই জায়গাতেই।

export type NotificationGroup = "new" | "today" | "yesterday" | "older";

export type NotificationRow = {
  id: string;
  kind: NotificationKind;
  href: string;
  /** নোটিশে "নোটিশ: …" */
  title: string;
  /** "শিক্ষকের নাম · কোর্স" / "Admin · সবার জন্য" / অন্য ধরনে নিজের লাইন */
  detail: string | null;
  /** page-এর সময়: আজ হলে "৫ মিনিট আগে", গতকাল হলে "গতকাল, রাত ৮:৩০", আগের হলে "৫ ডিসেম্বর" */
  time: string;
  /** ঘণ্টার ছোট তালিকার সময়: আজ "… আগে", তারপর "গতকাল" / তারিখ */
  shortTime: string;
  unread: boolean;
  urgent: boolean;
  joinHref: string | null;
  group: NotificationGroup;
};

export async function buildNotificationRows(items: AppNotification[], locale: Locale): Promise<NotificationRow[]> {
  const t = await getTranslations("Notifications");
  const courses = new Map(getMockCourses().map((course) => [course.slug, localize(course.title, locale)]));

  return items.map((item): NotificationRow => {
    const days = -daysFromToday(item.createdAt);
    const time =
      days <= 0
        ? formatRelativeShort(item.createdAt, locale)
        : days === 1
          ? t("yesterdayAt", { time: formatClock(item.createdAt, locale) })
          : formatDayMonth(item.createdAt, locale);
    const shortTime =
      days <= 0 ? formatRelativeShort(item.createdAt, locale) : days === 1 ? t("groups.yesterday") : formatDayMonth(item.createdAt, locale);

    let title = localize(item.title, locale);
    let detail = item.detail ? localize(item.detail, locale) : null;
    if (item.notice) {
      title = t("noticePrefix", { title });
      const author = item.notice.author;
      detail =
        author.kind === "admin"
          ? `${t("admin")} · ${t("forEveryone")}`
          : [localize(author.teacherName, locale), courses.get(author.courseSlug)].filter(Boolean).join(" · ");
    }

    return {
      id: item.id,
      kind: item.kind,
      href: item.href,
      title,
      detail,
      time,
      shortTime,
      unread: !item.read,
      urgent: item.notice?.urgent ?? false,
      joinHref: item.joinHref,
      group: !item.read ? "new" : days <= 0 ? "today" : days === 1 ? "yesterday" : "older",
    };
  });
}
