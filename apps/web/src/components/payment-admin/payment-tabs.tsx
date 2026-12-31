import type { ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import { StaffPageTabs } from "@/components/staff/staff-page-tabs";
import { routes } from "@/config/site";
import { defaultLocale, isLocale } from "@/i18n/config";
import { formatNumber } from "@/lib/format";

/** G-26 আর G-27-এর মাঝে যাওয়া (AP-B01); ডানে G-27-এর খোঁজ */
export function PaymentTabs({ current, waiting, children }: { current: "toCheck" | "done"; waiting: number; children?: ReactNode }) {
  const t = useTranslations("PaymentAdmin");
  const rawLocale = useLocale();
  const countText = waiting > 0 ? formatNumber(waiting, isLocale(rawLocale) ? rawLocale : defaultLocale) : null;
  return (
    <StaffPageTabs
      label={t("parts")}
      current={current === "toCheck" ? routes.staffPayments : routes.staffPaymentsDone}
      tabs={[
        { href: routes.staffPayments, label: t("toCheck"), countText, ariaLabel: countText ? t("toCheckCount", { countText }) : undefined },
        { href: routes.staffPaymentsDone, label: t("done") },
      ]}
    >
      {children}
    </StaffPageTabs>
  );
}
