import { sideNavFrame, sideNavPanel } from "@/components/common/side-nav";
import { BookOpenIcon, ContactRoundIcon, GraduationCapIcon, PanelsTopLeftIcon, UserCogIcon, UsersIcon, WalletIcon } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { QbToastRegion } from "@/components/question-bank/qb-toast";
import type { StaffNavLink } from "@/components/staff/staff-nav";
import { StaffNavList } from "@/components/staff/staff-nav-list";
import { StaffTopbar } from "@/components/staff/staff-topbar";
import { routes } from "@/config/site";
import { defaultLocale, isLocale } from "@/i18n/config";
import { adminHome, requireAdminStaff } from "@/lib/api/staff";

// Admin-এর shell (wireframe G-22): প্রশ্নব্যাংকের মতোই উপরের বার আর বাঁয়ে sidebar। Teacher শুধু নিজের কোর্স পান।
// যাঁর যে অংশে কাজ আছে, menu-তে শুধু সেগুলো। প্রশ্নব্যাংক এখানে নেই, উপরের বারের button-এ (D-314)।
export const instant = false;

export default async function AdminLayout({ children }: LayoutProps<"/staff">) {
  const user = await requireAdminStaff();
  const rawLocale = await getLocale();
  const locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const t = await getTranslations("Admin");
  const nav: StaffNavLink[] = [
    ...(user.checksPayments
      ? [{ key: "payments", href: routes.staffPayments, label: t("nav.payments"), icon: <WalletIcon aria-hidden="true" />, countText: null }]
      : []),
    ...(user.managesStudents
      ? [{ key: "students", href: routes.staffStudents, label: t("nav.students"), icon: <ContactRoundIcon aria-hidden="true" />, countText: null }]
      : []),
    ...(user.worksOnCourses
      ? [{ key: "courses", href: routes.staffCourses, label: t("nav.courses"), icon: <BookOpenIcon aria-hidden="true" />, countText: null }]
      : []),
    ...(user.manages
      ? [{ key: "grades", href: routes.staffGrades, label: t("nav.grades"), icon: <GraduationCapIcon aria-hidden="true" />, countText: null }]
      : []),
    ...(user.editsSite
      ? [
          { key: "mentors", href: routes.staffMentors, label: t("nav.mentors"), icon: <UsersIcon aria-hidden="true" />, countText: null },
          { key: "site", href: routes.staffSite, label: t("nav.site"), icon: <PanelsTopLeftIcon aria-hidden="true" />, countText: null },
        ]
      : []),
    ...(user.isSuperAdmin
      ? [{ key: "members", href: routes.staffMembers, label: t("nav.members"), icon: <UserCogIcon aria-hidden="true" />, countText: null }]
      : []),
  ];

  const homeHref = adminHome(user.staff.permissions) ?? routes.questionBank;

  return (
    <>
      <StaffTopbar
        user={{ id: user.id, name: user.name, role: user.staff.role }}
        locale={locale}
        nav={nav}
        homeHref={homeHref}
        area="admin"
        adminHref={homeHref}
        menuTitle={t("menu")}
        openMenuLabel={t("openMenu")}
      />
      <div className="lg:flex lg:min-h-[calc(100dvh-74px)]">
        <nav aria-label={t("menu")} className={sideNavFrame}>
          <div className={sideNavPanel}>
            <StaffNavList items={nav} onPink />
          </div>
        </nav>
        <main className="min-w-0 flex-1 px-4 pt-3.5 pb-12 md:px-6 md:pt-5 lg:pt-7 lg:pr-8 lg:pl-4">
          <div className="max-w-[1180px] 2xl:max-w-[1400px]">{children}</div>
        </main>
      </div>
      <QbToastRegion />
    </>
  );
}
