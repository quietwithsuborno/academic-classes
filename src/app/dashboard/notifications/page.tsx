import type { Metadata } from "next";
import { connection } from "next/server";
import { getTranslations } from "next-intl/server";
import { BellOffIcon, WifiOffIcon } from "lucide-react";
import { RetryButton } from "@/components/ebook/retry-button";
import { NotificationList } from "@/components/notifications/notification-list";
import { buildNotificationRows } from "@/components/notifications/notification-rows";
import { dashboardSettings, siteConfig } from "@/config/site";
import { getCurrentLocale } from "@/lib/current-locale";
import { formatNumber } from "@/lib/format";
import { requireStudent } from "@/lib/mock-data/auth";
import { getMockNotifications } from "@/lib/mock-data/notifications";
import { getMockPageSettings } from "@/lib/mock-data/pages";
import { cn } from "@/lib/utils";
import { filledButton } from "@/components/common/buttons";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Notifications");
  return { title: `${t("pageTitle")} | ${siteConfig.name}` };
}

// Portal-এর page cookie-নির্ভর আর blocking (D-142)
export const instant = false;

// D-13 নোটিফিকেশন (spec 11 Dec, wireframe 15/16): সব ধরনের খবর এক তালিকায়, নোটিশও এখানে (আগের D-14)।
export default async function NotificationsPage() {
  await requireStudent();
  // "কত আগে", আজ/গতকাল — এখনকার সময়ে (D-96)
  await connection();
  const locale = await getCurrentLocale();
  const t = await getTranslations("Notifications");

  const [items, mockPages] = await Promise.all([getMockNotifications(), getMockPageSettings()]);

  if (mockPages.notificationsError) {
    return (
      <StateBox title={t("pageTitle")} icon={<WifiOffIcon aria-hidden="true" className="size-8 text-muted-foreground" />}>
        <p className="text-base font-semibold text-foreground">{t("errorTitle")}</p>
        <p>{t("errorText")}</p>
        <RetryButton className={cn(filledButton, "mt-2 px-5 text-sm disabled:opacity-70")}>
          {t("retry")}
        </RetryButton>
      </StateBox>
    );
  }

  if (items.length === 0) {
    return (
      <StateBox title={t("pageTitle")} icon={<BellOffIcon aria-hidden="true" className="size-8 text-muted-foreground" />}>
        <p className="text-base font-semibold text-foreground">{t("emptyTitle")}</p>
        <p>{t("emptyText")}</p>
      </StateBox>
    );
  }

  const rows = await buildNotificationRows(items, locale);
  const unreadCount = rows.filter((row) => row.unread).length;

  return (
    <NotificationList
      rows={rows}
      pageSize={dashboardSettings.notificationPageSize}
      labels={{
        title: t("pageTitle"),
        markAll: t("markAll"),
        loadMore: t("loadMore"),
        unread: t("unread"),
        urgent: t("urgent"),
        joinClass: t("joinClass"),
        groups: {
          new: t("groups.new", { count: formatNumber(unreadCount, locale) }),
          today: t("groups.today"),
          yesterday: t("groups.yesterday"),
          older: t("groups.older"),
        },
      }}
    />
  );
}

/** ফাঁকা / আনা যায়নি: শিরোনামের নিচে মাঝখানে icon আর লেখা (canvas D13-Empty, D13-Error) */
function StateBox({ title, icon, children }: { title: string; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-4 lg:gap-5">
      <h1 className="text-[22px] font-bold lg:text-[30px]">{title}</h1>
      <div
        role="status"
        className="flex flex-col items-center gap-2 rounded-[10px] border border-dashed px-4 py-12 text-center text-[15px] text-muted-foreground"
      >
        {icon}
        {children}
      </div>
    </div>
  );
}
