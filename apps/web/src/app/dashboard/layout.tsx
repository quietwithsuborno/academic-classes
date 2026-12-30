import { connection } from "next/server";
import { getLocale, getTranslations } from "next-intl/server";
import { PortalSidebar } from "@/components/portal/portal-sidebar";
import { PortalTabBar } from "@/components/portal/portal-tab-bar";
import { PortalTopbar } from "@/components/portal/portal-topbar";
import { PortalWhatsApp } from "@/components/portal/portal-whatsapp";
import { BellWatcher } from "@/components/notifications/bell-watcher";
import { buildNotificationRows } from "@/components/notifications/notification-rows";
import { dashboardSettings, portalKeysWithApi, portalMoreKeys, portalNav, portalTabKeys, routes } from "@/config/site";
import { defaultLocale, isLocale } from "@/i18n/config";
import { formatNumber } from "@/lib/format";
import { usesApi } from "@/lib/api/session";
import { requireStudent } from "@/lib/auth";
import { getMockDashboardSummary } from "@/lib/mock-data/dashboard";
import { getBellNotifications } from "@/lib/notifications";
import { getDisplay, getSiteContact } from "@/lib/public-site";

// Student portal-এর shell (D-0): উপরের বার, desktop-এ বাম sidebar, mobile/tablet-এ নিচের ভাসমান tab bar,
// desktop-এ WhatsApp। Public site-এর header/footer/ভাসমান button নেই (`(public)` group-এর বাইরে, D-134)।
// শুধু student (D-B17): এখানে আর প্রতিটা page-এ `requireStudent()` (D-135)।
// Visitor-কে redirect করার সময় dev-এর instant-validation "Could not validate `instant`" log দিত; পুরো portal
// cookie-নির্ভর (login অবস্থা), তাই root-এর মতো এখানেও validation বন্ধ (D-09, D-142)।
export const instant = false;

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const user = await requireStudent();
  // সারাংশের mock data এখনকার সময় পড়ে, তাই আগে connection() (D-96)
  await connection();
  const rawLocale = await getLocale();
  const locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const t = await getTranslations("Portal");
  const thero = await getTranslations("Hero");

  const [summary, notifications, contact, { everyPage }] = await Promise.all([
    usesApi() ? null : getMockDashboardSummary(),
    getBellNotifications(),
    getSiteContact(),
    getDisplay(),
  ]);
  const booksHref = contact?.booksHref ?? null;
  // ঘণ্টা (D-13): সংখ্যা = সব না-পড়া; ছোট তালিকায় না-পড়া আগে, তারপর শেষের কয়টা পড়া
  const unreadItems = notifications.filter((item) => !item.read);
  const unreadCount = unreadItems.length;
  const readItems = notifications.filter((item) => item.read).slice(0, dashboardSettings.bellReadCount);
  const bellItems = [...unreadItems, ...readItems].slice(0, dashboardSettings.bellMaxItems);
  const bellRows = await buildNotificationRows(bellItems, locale);
  const shown = usesApi() ? portalNav.filter((item) => portalKeysWithApi.includes(item.key)) : portalNav;
  const nav = shown.map((item) => ({ ...item, label: t(`nav.${item.key}`) }));
  const pick = (keys: string[]) => nav.filter((item) => keys.includes(item.key));
  const homework = summary?.homeworkPending ?? 0;

  return (
    <>
      {usesApi() && <BellWatcher unread={unreadCount} />}
      <PortalTopbar user={user} locale={locale} booksHref={booksHref} unreadCount={unreadCount} bellRows={bellRows} display={everyPage} />
      <div className="lg:flex">
        <PortalSidebar items={nav} label={t("studentMenu")} />
        {/* নিচে tab bar-এর জন্য ১০০px ফাঁকা + safe area (D-B16); desktop-এ সাধারণ padding।
            Desktop-এ sidebar-এর পাশে ১৬px (আগে ৩২px; ৮px বেশি চাপা লাগল, তাই অর্ধেক; D-195), আর content বাঁয়ে লাগানো — মাঝখানে
            বসালে বড় screen-এ sidebar আর content-এর মাঝে আবার ফাঁকা হতো। ১৫৩৬px+ screen-এ ১৪০০px (D-194-এর মতো)। */}
        <main className="min-w-0 flex-1 px-4 pt-3.5 pb-[calc(100px+env(safe-area-inset-bottom))] md:px-6 md:pt-5 lg:pt-7 lg:pr-8 lg:pb-12 lg:pl-4">
          <div className="max-w-[1180px] 2xl:max-w-[1400px]">{children}</div>
        </main>
      </div>
      <PortalTabBar
        label={t("studentMenu")}
        home={{ href: routes.dashboard, label: t("tab.home") }}
        // ৩৬০px-এ ৫ ভাগে "তোমার কোর্স" ধরে না, তাই ছোট নাম
        tabs={pick(portalTabKeys).map((item) => (item.key === "courses" ? { ...item, label: t("tab.courses") } : item))}
        homeworkBadge={
          homework > 0
            ? {
                text: formatNumber(homework, locale),
                label: t("homeworkBadge", { count: homework, countText: formatNumber(homework, locale) }),
              }
            : null
        }
        more={{
          label: t("tab.more"),
          title: t("moreTitle"),
          description: t("moreDescription"),
          pages: pick(portalMoreKeys),
          books: booksHref ? { href: booksHref, label: thero("booksAndStationery"), externalLabel: thero("booksExternalLabel") } : null,
          ebook: everyPage.showEbooksLink ? { href: routes.ebooks, label: thero("ebook") } : null,
          profile: { href: routes.profile, label: t("myProfile") },
          darkMode: everyPage.showThemeSwitch ? t("darkMode") : null,
          logout: t("logout"),
        }}
      />
      {contact?.whatsapp && everyPage.showWhatsappButton && <PortalWhatsApp href={contact.whatsapp.href} label={t("whatsapp")} />}
    </>
  );
}
