import { getTranslations } from "next-intl/server";
import { AccountMenu } from "@/components/auth/account-menu";
import { ExtraNavLinks } from "@/components/layout/extra-nav-links";
import { LanguageToggle } from "@/components/layout/language-toggle";
import { Logo } from "@/components/layout/logo";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { NotificationBell } from "@/components/notifications/notification-bell";
import type { NotificationRow } from "@/components/notifications/notification-rows";
import { routes, siteConfig } from "@/config/site";
import type { Locale } from "@/i18n/config";
import { formatNumber } from "@/lib/format";
import type { AuthUser } from "@/lib/types";

// Student portal-এর উপরের বার (D-B02, D-B15), wireframe D-01/D-02। Server component; ক্লিকের অংশ
// (ভাষা, theme, profile menu) client।
// Desktop (lg): লোগো (চাপলে website-এর home), বই ও স্টেশনারি ↗, ই-বুক (MC-B07) | ভাষা, dark mode, ঘণ্টা, ছবি + নাম ▾।
// Mobile/tablet: লোগো, ভাষা, ঘণ্টা, ছবি; dark mode আর বই/ই-বুক "আরো" sheet-এ।
export async function PortalTopbar({
  user,
  locale,
  unreadCount,
  bellRows,
}: {
  user: AuthUser;
  locale: Locale;
  unreadCount: number;
  /** ঘণ্টার ছোট তালিকা (desktop hover, D-13) */
  bellRows: NotificationRow[];
}) {
  const t = await getTranslations("Portal");
  const th = await getTranslations("Header");
  const thero = await getTranslations("Hero");
  const tn = await getTranslations("Notifications");

  const accountLabels = { trigger: t("profileMenu", { name: user.name }), logout: t("logout") };
  const profile = { href: routes.profile, label: t("myProfile") };
  const bell = (
    <NotificationBell
      href={routes.notifications}
      countText={unreadCount > 0 ? formatNumber(unreadCount, locale) : null}
      rows={bellRows}
      labels={{
        bell:
          unreadCount > 0
            ? t("notificationsCount", { count: unreadCount, countText: formatNumber(unreadCount, locale) })
            : t("notifications"),
        title: tn("pageTitle"),
        markAll: tn("markAll"),
        all: tn("allNotifications"),
        empty: tn("previewEmpty"),
        unread: tn("unread"),
        urgent: tn("urgent"),
        joinClass: tn("joinClass"),
      }}
    />
  );

  return (
    <header className="sticky top-0 z-40 border-b bg-background print:hidden">
      {/* ---------- Mobile / tablet ---------- */}
      <div className="flex items-center gap-2 px-3 py-2.5 md:px-6 lg:hidden">
        <Logo className="flex-1 justify-start [&_img]:h-8 md:[&_img]:h-10" />
        <LanguageToggle locale={locale} variant="compact" label={th("switchLanguage")} />
        {bell}
        {/* Spec D-B15-এ ছবি চাপলে সরাসরি আমার প্রোফাইল; desktop-এর মতো ছোট menu রাখা হয়েছে
            (আমার প্রোফাইল, লগআউট) — লগআউট "আরো"-তেও আছে (D-139) */}
        <AccountMenu userId={user.id} name={user.name} labels={accountLabels} profile={profile} />
      </div>

      {/* ---------- Desktop ---------- */}
      <div className="hidden h-[73px] items-center gap-4 px-7 lg:flex">
        <Logo className="shrink-0" />
        <nav aria-label={t("otherLinks")} className="ml-3 flex items-center gap-6 text-base font-medium">
          <ExtraNavLinks
            books={{
              href: siteConfig.externalLinks.booksAndStationery,
              label: thero("booksAndStationery"),
              externalLabel: thero("booksExternalLabel"),
            }}
            ebook={{ href: routes.ebooks, label: thero("ebook") }}
          />
        </nav>
        <span className="flex-1" />
        <LanguageToggle locale={locale} variant="full" label={th("switchLanguage")} />
        <ThemeToggle label={th("toggleTheme")} />
        {bell}
        <AccountMenu userId={user.id} name={user.name} labels={accountLabels} profile={profile} showName />
      </div>
    </header>
  );
}
