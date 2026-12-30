import { getTranslations } from "next-intl/server";
import { LanguageToggle } from "@/components/layout/language-toggle";
import { Logo } from "@/components/layout/logo";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import type { Locale } from "@/i18n/config";
import type { StaffUser } from "@/lib/types";
import { StaffAccountMenu } from "./staff-account-menu";
import { StaffMobileMenu } from "./staff-mobile-menu";
import type { StaffNavLink } from "./staff-nav";

// Staff-এর উপরের বার (wireframe Q-01, G-22): লোগো (চাপলে ওই অংশের শুরু), অংশের নাম | ভাষা, dark mode,
// ছবি + "নাম · role ▾"। Mobile/tablet-এ বাঁয়ে ☰ (menu sheet)। ঘণ্টা এখনো নেই: staff-এর নোটিফিকেশন (যেমন AI সীমা ৮০%)
// backend-এর সাথে আসবে।
export async function StaffTopbar({
  user,
  locale,
  nav,
  homeHref,
  title,
  menuTitle,
  openMenuLabel,
  otherArea,
}: {
  user: Pick<StaffUser, "id" | "name" | "role">;
  locale: Locale;
  nav: StaffNavLink[];
  homeHref: string;
  title: string;
  menuTitle: string;
  openMenuLabel: string;
  /** Staff-এর অন্য অংশের link, অ্যাকাউন্টের menu-তে; ঢোকার অনুমতি না থাকলে null */
  otherArea: { href: string; label: string } | null;
}) {
  const t = await getTranslations("QuestionBank");
  const th = await getTranslations("Header");
  const troles = await getTranslations("Staff.roles");
  const roleLabel = troles(user.role);

  return (
    <header className="sticky top-0 z-40 px-2 pt-2 lg:px-5 print:hidden">
      <div className="flex h-14 items-center gap-2 rounded-full bg-card px-1.5 shadow-(--clay-shadow) md:gap-3 md:pr-2.5 md:pl-4 lg:h-[65px] lg:gap-4 lg:pl-7">
        <StaffMobileMenu items={nav} openLabel={openMenuLabel} title={menuTitle} />
        <Logo href={homeHref} className="shrink-0 [&_img]:h-8 md:[&_img]:h-10" />
        <span className="hidden text-[17px] font-semibold md:inline">{title}</span>
        <span className="flex-1" />
        <div className="lg:hidden">
          <LanguageToggle locale={locale} variant="compact" label={th("switchLanguage")} />
        </div>
        <div className="hidden lg:block">
          <LanguageToggle locale={locale} variant="full" label={th("switchLanguage")} />
        </div>
        <div className="hidden md:block">
          <ThemeToggle label={th("toggleTheme")} />
        </div>
        <StaffAccountMenu
          userId={user.id}
          name={user.name}
          roleLabel={roleLabel}
          otherArea={otherArea}
          labels={{ trigger: t("accountMenu", { name: user.name, role: roleLabel }), logout: t("logout") }}
        />
      </div>
    </header>
  );
}
