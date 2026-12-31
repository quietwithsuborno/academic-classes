import { getTranslations } from "next-intl/server";
import { AccountMenu } from "@/components/auth/account-menu";
import { ExtraNavLinks } from "@/components/layout/extra-nav-links";
import { LanguageToggle } from "@/components/layout/language-toggle";
import { Logo } from "@/components/layout/logo";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { NotificationBell } from "@/components/notifications/notification-bell";
import type { NotificationRow } from "@/components/notifications/notification-rows";
import { routes } from "@/config/site";
import type { Locale } from "@/i18n/config";
import { formatNumber } from "@/lib/format";
import { showsLanguageSwitch } from "@/lib/display";
import type { AuthUser, SiteDisplay } from "@/lib/types";

// Student portal-এর উপরের বার (D-B02, D-B15), wireframe D-01/D-02। Server component; ক্লিকের অংশ
// (ভাষা, theme, profile menu) client।
// Desktop (lg): লোগো (চাপলে website-এর home), বই ও স্টেশনারি ↗, ই-বুক (MC-B07) | ভাষা, dark mode, ঘণ্টা, ছবি + নাম ▾।
// Mobile/tablet: লোগো, ভাষা, ঘণ্টা, ছবি; dark mode আর বই/ই-বুক "আরো" sheet-এ।
export async function PortalTopbar({
  user,
  locale,
  booksHref,
  unreadCount,
  bellRows,
  display,
}: {
  user: AuthUser;
  locale: Locale;
  booksHref: string | null;
  unreadCount: number;
  /** ঘণ্টার ছোট তালিকা (desktop hover, D-13) */
  bellRows: NotificationRow[];
  display: SiteDisplay["everyPage"];
}) {
  const t = await getTranslations("Portal");
  const th = await getTranslations("Header");
  const thero = await getTranslations("Hero");
  const tn = await getTranslations("Notifications");

  const showLanguageSwitch = showsLanguageSwitch(display, locale);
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
    <header className="sticky top-0 z-40 px-2 pt-2 lg:px-5 print:hidden">
      {/* ---------- Mobile / tablet ---------- */}
      <div className="flex h-[57px] items-center gap-2 rounded-full bg-card pr-1.5 pl-4 shadow-(--clay-shadow) md:pl-6 lg:hidden">
        <Logo className="flex-1 justify-start [&_img]:h-8 md:[&_img]:h-10" />
        {showLanguageSwitch && <LanguageToggle locale={locale} variant="compact" label={th("switchLanguage")} />}
        {bell}
        {/* Spec D-B15-এ ছবি চাপলে সরাসরি আমার প্রোফাইল; desktop-এর মতো ছোট menu রাখা হয়েছে
            (আমার প্রোফাইল, লগআউট) — লগআউট "আরো"-তেও আছে (D-139) */}
        <AccountMenu userId={user.id} name={user.name} mascot={user.mascot} labels={accountLabels} profile={profile} />
      </div>

      {/* ---------- Desktop ---------- */}
      <div className="hidden h-[65px] items-center gap-4 rounded-full bg-card pr-2.5 pl-7 shadow-(--clay-shadow) lg:flex">
        <Logo className="shrink-0" />
        <nav aria-label={t("otherLinks")} className="ml-3 flex items-center gap-6 text-base font-medium">
          <ExtraNavLinks
            books={booksHref ? { href: booksHref, label: thero("booksAndStationery"), externalLabel: thero("booksExternalLabel") } : null}
            ebook={display.showEbooksLink ? { href: routes.ebooks, label: thero("ebook") } : null}
          />
        </nav>
        <span className="flex-1" />
        {showLanguageSwitch && <LanguageToggle locale={locale} variant="full" label={th("switchLanguage")} />}
        {display.showThemeSwitch && <ThemeToggle label={th("toggleTheme")} />}
        {bell}
        <AccountMenu userId={user.id} name={user.name} mascot={user.mascot} labels={accountLabels} profile={profile} showName />
      </div>
    </header>
  );
}
