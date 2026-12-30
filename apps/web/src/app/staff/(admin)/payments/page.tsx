import { Suspense } from "react";
import { getLocale, getTranslations } from "next-intl/server";
import { PaymentChecks } from "@/components/payment-admin/payment-checks";
import { buildAttempts } from "@/components/payment-admin/payment-rows";
import { StaffLoadFailed } from "@/components/staff/staff-load-failed";
import { StaffLoading } from "@/components/staff/staff-loading";
import { defaultLocale, isLocale } from "@/i18n/config";
import { loadAttempts, requirePaymentChecker } from "@/lib/api/staff";

export const instant = false;

export async function generateMetadata() {
  const t = await getTranslations("PaymentAdmin");
  return { title: `${t("toCheck")} | Academic Classes` };
}

// G-26 যাচাই করতে হবে (AP-B01–B15)
export default async function StaffPaymentsPage() {
  const t = await getTranslations("PaymentAdmin");
  return (
    <div className="flex flex-col items-start gap-4 *:w-full lg:gap-5 [&>button]:w-auto">
      <h1 className="text-[22px] font-bold lg:text-[30px]">{t("title")}</h1>
      <Suspense fallback={<StaffLoading />}>
        <StaffPayments />
      </Suspense>
    </div>
  );
}

async function StaffPayments() {
  await requirePaymentChecker();
  const locale = await getLocale();
  const list = await loadAttempts();
  if (!list) return <StaffLoadFailed />;
  const first = await buildAttempts(list, isLocale(locale) ? locale : defaultLocale);
  return <PaymentChecks key={first.rows.map(({ id }) => id).join()} first={first} />;
}
