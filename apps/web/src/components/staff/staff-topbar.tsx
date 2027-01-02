import { getTranslations } from "next-intl/server";
import { LanguageToggle } from "@/components/layout/language-toggle";
import { Logo } from "@/components/layout/logo";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import type { Locale } from "@/i18n/config";
import type { StaffUser } from "@/lib/types";
import { StaffAccountMenu } from "./staff-account-menu";
import { StaffAreaSwitch, type StaffArea } from "./staff-area-switch";
import { StaffMobileMenu } from "./staff-mobile-menu";
import type { StaffNavLink } from "./staff-nav";

// Staff-এর উপরের বার (wireframe Q-01, G-22): লোগো (চাপলে ওই অংশের শুরু), প্রশ্নব্যাংক আর Admin-এর button (D-311) | ভাষা, dark mode,
// ছবি + "নাম · role ▾"। Mobile/tablet-এ বাঁয়ে ☰ (menu sheet); phone-এ বারে শুধু ☰, লোগো আর account, বাকি সব ☰-এ (D-328)। ঘণ্টা এখনো নেই: staff-এর নোটিফিকেশন (যেমন AI সীমা ৮০%)
// backend-এর সাথে আসবে।
export async function StaffTopbar({
  user,
  locale,
  nav,
  homeHref,
  area,
  adminHref,
  menuTitle,
  openMenuLabel,
}: {
  user: Pick<StaffUser, "id" | "name" | "role">;
  locale: Locale;
  nav: StaffNavLink[];
  homeHref: string;
  area: StaffArea;
  /** Admin-এর প্রথম page; সেখানে কাজ না থাকলে null, তখন button-এর বদলে শুধু অংশের নাম */
  adminHref: string | null;
  menuTitle: string;
  openMenuLabel: string;
}) {
  const t = await getTranslations("QuestionBank");
  const th = await getTranslations("Header");
  const troles = await getTranslations("Staff.roles");
  const tareas = await getTranslations("Staff.areas");
  const roleLabel = troles(user.role);

  return (
    <header className="sticky top-0 z-40 px-2 pt-2 lg:px-5 print:hidden">
      <div className="flex h-14 items-center gap-2 rounded-full bg-card px-1.5 shadow-(--clay-shadow) md:gap-3 md:pr-2.5 md:pl-4 lg:h-[65px] lg:gap-4 lg:pl-7">
        <StaffMobileMenu
          items={nav}
          openLabel={openMenuLabel}
          title={menuTitle}
          areas={adminHref && <StaffAreaSwitch area={area} adminHref={adminHref} />}
          settings={
            <>
              <LanguageToggle locale={locale} variant="full" label={th("switchLanguage")} rowText={th("language")} />
              <ThemeToggle label={th("toggleTheme")} rowText={th("darkMode")} />
            </>
          }
        />
        <Logo href={homeHref} className="shrink-0 [&_img]:h-8 md:[&_img]:h-10" />
        {adminHref ? (
          <StaffAreaSwitch area={area} adminHref={adminHref} className="hidden [--field:var(--field-in)] md:block lg:ml-3" />
        ) : (
          <span className="hidden text-[17px] font-semibold md:inline">{tareas(area)}</span>
        )}
        <span className="flex-1" />
        <div className="hidden md:block lg:hidden">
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
          labels={{ trigger: t("accountMenu", { name: user.name, role: roleLabel }), logout: t("logout") }}
        />
      </div>
    </header>
  );
}
