import type { ReactNode } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { focusRing } from "@/components/common/buttons";
import { routes } from "@/config/site";
import { defaultLocale, isLocale } from "@/i18n/config";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

/** G-26 আর G-27-এর মাঝে যাওয়া (AP-B01); ডানে G-27-এর খোঁজ */
export function PaymentTabs({ current, waiting, children }: { current: "toCheck" | "done"; waiting: number; children?: ReactNode }) {
  const t = useTranslations("PaymentAdmin");
  const rawLocale = useLocale();
  const countText = formatNumber(waiting, isLocale(rawLocale) ? rawLocale : defaultLocale);
  const tab = (name: "toCheck" | "done", href: string, count: boolean) => (
    <li>
      <Link
        href={href}
        aria-current={name === current ? "page" : undefined}
        aria-label={count ? t("toCheckCount", { countText }) : undefined}
        className={cn(
          "flex min-h-12 items-center border-b-[3px] gap-2 px-3 text-[15px] whitespace-nowrap md:px-4 md:text-base",
          focusRing,
          "focus-visible:-outline-offset-2",
          name === current ? "border-primary font-bold" : "border-transparent font-medium text-muted-foreground hover:text-foreground",
        )}
      >
        {t(name)}
        {count && (
          <span className="flex h-6 min-w-6 items-center justify-center rounded-full bg-primary px-1.5 text-[13px] font-bold text-primary-foreground">
            {countText}
          </span>
        )}
      </Link>
    </li>
  );
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b">
      <nav aria-label={t("parts")} className="max-w-full overflow-x-auto [scrollbar-width:none]">
        <ul className="flex">
          {tab("toCheck", routes.staffPayments, waiting > 0)}
          {tab("done", routes.staffPaymentsDone, false)}
        </ul>
      </nav>
      {children}
    </div>
  );
}
