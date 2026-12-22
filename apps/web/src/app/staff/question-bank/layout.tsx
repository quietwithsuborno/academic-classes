import { getLocale, getTranslations } from "next-intl/server";
import { qbNav, type QbNavLink } from "@/components/question-bank/qb-nav";
import { QbNavList } from "@/components/question-bank/qb-nav-list";
import { StaffTopbar } from "@/components/question-bank/staff-topbar";
import { NibirMascot } from "@/components/question-bank/nibir-mascot";
import { QbToastRegion } from "@/components/question-bank/qb-toast";
import { defaultLocale, isLocale } from "@/i18n/config";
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
  const nav: QbNavLink[] = qbNav
    .filter((item) => !item.permission || hasQbPermission(user, item.permission))
    .map((item) => {
      const label = t(`nav.${item.key}`);
      const count = item.key === "approvals" ? counts.approvals : item.key === "reports" ? counts.reports : 0;
      if (count === 0) return { key: item.key, href: item.href, label, countText: null };
      return {
        key: item.key,
        href: item.href,
        label,
        countText: formatNumber(count, locale),
        ariaLabel: t("navCount", { label, count, countText: formatNumber(count, locale) }),
      };
    });

  return (
    <>
      <StaffTopbar user={user} locale={locale} nav={nav} />
      <div className="lg:flex">
        <nav aria-label={t("menu")} className="hidden w-[230px] shrink-0 border-r px-3.5 py-5 lg:block print:hidden">
          <div className="sticky top-[93px]">
            <QbNavList items={nav} />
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
