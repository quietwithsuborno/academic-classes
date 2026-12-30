import { sideNavFrame, sideNavPanel } from "@/components/common/side-nav";
import { getLocale, getTranslations } from "next-intl/server";
import { QbIcon } from "@/components/question-bank/qb-icon";
import { qbNav } from "@/components/question-bank/qb-nav";
import { NibirMascot } from "@/components/question-bank/nibir-mascot";
import { QbToastRegion } from "@/components/question-bank/qb-toast";
import type { StaffNavLink } from "@/components/staff/staff-nav";
import { StaffNavList } from "@/components/staff/staff-nav-list";
import { StaffTopbar } from "@/components/staff/staff-topbar";
import { routes } from "@/config/site";
import { defaultLocale, isLocale } from "@/i18n/config";
import { getSession } from "@/lib/api/session";
import { formatNumber } from "@/lib/format";
import { getMockQbMenuCounts } from "@/lib/mock-data/question-bank";
import { hasQbPermission, requireStaff } from "@/lib/mock-data/staff";

// প্রশ্নব্যাংকের shell (QB-2, wireframe Q-01): উপরের বার, desktop-এ বাঁয়ে sidebar, mobile/tablet-এ ☰ sheet।
// Student portal-এর মতো public header/footer নেই (`(public)`-এর বাইরে)। শুধু staff: এখানে আর প্রতিটা page-এ
// `requireStaff()` (layout নতুন page-এ আবার চলে না)। Cookie-নির্ভর, তাই instant validation বন্ধ (D-09, D-142)।
export const instant = false;

export default async function QuestionBankLayout({ children }: { children: React.ReactNode }) {
  const user = await requireStaff();
  const rawLocale = await getLocale();
  const locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const t = await getTranslations("QuestionBank");
  const tn = await getTranslations("QuestionBank.nibir");
  const counts = await getMockQbMenuCounts(user);

  // Permission না থাকলে menu-তে নেই (spec 2.1); সংখ্যা শুধু অনুমোদন আর ভুলে
  const nav: StaffNavLink[] = qbNav
    .filter((item) => !item.permission || hasQbPermission(user, item.permission))
    .map((item) => {
      const label = t(`nav.${item.key}`);
      const count = item.key === "approvals" ? counts.approvals : item.key === "reports" ? counts.reports : 0;
      const link = {
        key: item.key,
        href: item.href,
        label,
        icon: <QbIcon name={item.key} />,
        // ড্যাশবোর্ড শুধু নিজের page-এ চালু, নইলে প্রশ্নব্যাংকের সব page-এ চালু দেখাত
        exact: item.key === "dashboard",
      };
      if (count === 0) return { ...link, countText: null };
      return {
        ...link,
        countText: formatNumber(count, locale),
        ariaLabel: t("navCount", { label, count, countText: formatNumber(count, locale) }),
      };
    });

  const permissions = (await getSession())?.user?.staff?.permissions ?? [];
  const worksOnCourses = permissions.some((permission) => permission === "catalog.manageCourses" || permission === "catalog.editOwnCourse");
  const adminHref = worksOnCourses
    ? routes.staffCourses
    : permissions.includes("site.edit")
      ? routes.staffMentors
      : permissions.includes("commerce.verifyPayments")
        ? routes.staffPayments
        : null;

  return (
    <>
      <StaffTopbar
        user={user}
        locale={locale}
        nav={nav}
        homeHref={routes.questionBank}
        title={t("title")}
        menuTitle={t("menu")}
        openMenuLabel={t("openMenu")}
        otherArea={adminHref ? { href: adminHref, label: (await getTranslations("Admin"))("title") } : null}
      />
      <div className="lg:flex">
        <nav aria-label={t("menu")} className={sideNavFrame}>
          <div className={sideNavPanel}>
            <StaffNavList items={nav} onPink />
          </div>
        </nav>
        {/* Portal-এর মতো (D-195): sidebar-এর পাশে content বাঁয়ে লাগানো, ১১৮০px (২xl-এ ১৪০০px) */}
        <main className="min-w-0 flex-1 px-4 pt-3.5 pb-12 md:px-6 md:pt-5 lg:pt-7 lg:pr-8 lg:pl-4">
          <div className="max-w-[1180px] 2xl:max-w-[1400px]">{children}</div>
        </main>
      </div>
      <NibirMascot
        labels={{
          name: tn("name"),
          button: tn("button"),
          pickHint: tn("pickHint"),
          cancel: tn("cancel"),
          noTarget: tn("noTarget"),
          panelTitle: tn("name"),
          close: tn("close"),
          inputLabel: tn("inputLabel"),
          placeholder: tn("placeholder"),
          send: tn("send"),
          thinking: tn("thinking"),
          empty: tn("empty"),
          reply: tn("reply"),
        }}
      />
      <QbToastRegion />
    </>
  );
}
