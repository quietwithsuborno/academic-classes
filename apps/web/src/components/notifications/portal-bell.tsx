import { getTranslations } from "next-intl/server";
import { dashboardSettings, routes } from "@/config/site";
import type { Locale } from "@/i18n/config";
import { formatNumber } from "@/lib/format";
import { usesApi } from "@/lib/api/session";
import { getBellNotifications } from "@/lib/notifications";
import { BellWatcher } from "./bell-watcher";
import { NotificationBell } from "./notification-bell";
import { buildNotificationRows } from "./notification-rows";

/**
 * Portal-এর বাইরের page-এর ঘণ্টা (D-10-এর উপরের বার): portal layout-এর মতোই সংখ্যা আর ছোট তালিকা (D-13) নিজে বানায়।
 * Portal-এর ভেতরে `PortalTopbar` layout থেকে data পায়, তাই সেখানে এটা লাগে না।
 */
export async function PortalBell({ locale }: { locale: Locale }) {
  const t = await getTranslations("Portal");
  const tn = await getTranslations("Notifications");
  const notifications = await getBellNotifications();
  const unread = notifications.filter((item) => !item.read);
  const read = notifications.filter((item) => item.read).slice(0, dashboardSettings.bellReadCount);
  const rows = await buildNotificationRows([...unread, ...read].slice(0, dashboardSettings.bellMaxItems), locale);
  const count = unread.length;
  return (
    <>
      {usesApi() && <BellWatcher unread={count} />}
      <NotificationBell
        href={routes.notifications}
        countText={count > 0 ? formatNumber(count, locale) : null}
        rows={rows}
        labels={{
          bell: count > 0 ? t("notificationsCount", { count, countText: formatNumber(count, locale) }) : t("notifications"),
          title: tn("pageTitle"),
          markAll: tn("markAll"),
          all: tn("allNotifications"),
          empty: tn("previewEmpty"),
          unread: tn("unread"),
          urgent: tn("urgent"),
          joinClass: tn("joinClass"),
        }}
      />
    </>
  );
}
