import { Suspense } from "react";
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { outlineButton } from "@/components/common/buttons";
import { EmptyNote } from "@/components/common/empty-state";
import { PaymentFilters } from "@/components/payment-admin/payment-filters";
import { buildPayments } from "@/components/payment-admin/payment-rows";
import { PaymentTabs } from "@/components/payment-admin/payment-tabs";
import { PaymentsDone } from "@/components/payment-admin/payments-done";
import { StaffLoadFailed } from "@/components/staff/staff-load-failed";
import { StaffLoading } from "@/components/staff/staff-loading";
import { routes } from "@/config/site";
import { defaultLocale, isLocale } from "@/i18n/config";
import { loadPayments, type PaymentQuery, requirePaymentChecker } from "@/lib/api/staff";
import { localize } from "@/lib/localized";
import { cn } from "@/lib/utils";

export const instant = false;

type Search = Pick<PageProps<"/staff/payments/done">, "searchParams">;

export async function generateMetadata() {
  const t = await getTranslations("PaymentAdmin");
  return { title: `${t("done")} | Academic Classes` };
}

function readQuery(params: Awaited<Search["searchParams"]>): PaymentQuery {
  const one = (name: string) => {
    const value = params[name];
    return (typeof value === "string" && value.trim()) || undefined;
  };
  const search = one("search")?.slice(0, 100);
  const course = one("course");
  return {
    // API এক অক্ষরে খোঁজে না
    search: search && search.length > 1 ? search : undefined,
    courseId: course && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(course) ? course : undefined,
    period: (["today", "lastMonth", "all"] as const).find((period) => period === one("period")) ?? "thisMonth",
  };
}

// G-27 পেমেন্ট হয়ে গেছে
export default async function StaffPaymentsDonePage({ searchParams }: Search) {
  const t = await getTranslations("PaymentAdmin");
  return (
    <div className="flex flex-col items-start gap-4 *:w-full lg:gap-5 [&>button]:w-auto">
      <h1 className="text-[22px] font-bold lg:text-[30px]">{t("title")}</h1>
      <Suspense fallback={<StaffLoading />}>
        <DonePayments searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function DonePayments({ searchParams }: Search) {
  await requirePaymentChecker();
  const query = readQuery(await searchParams);
  const t = await getTranslations("PaymentAdmin");
  const rawLocale = await getLocale();
  const locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const list = await loadPayments(query);
  if (!list) return <StaffLoadFailed />;
  const rows = await buildPayments(list, locale);
  return (
    <>
      <PaymentTabs current="done" waiting={list.waiting}>
        <PaymentFilters key={JSON.stringify(query)} query={query} courses={list.courses.map(({ id, title }) => ({ value: id, label: localize(title, locale) }))} />
      </PaymentTabs>
      {rows.length > 0 ? (
        <PaymentsDone key={JSON.stringify(query)} query={query} first={rows} more={list.more} />
      ) : list.courses.length === 0 ? (
        <EmptyNote>{t("emptyDone")}</EmptyNote>
      ) : (
        <div className="flex flex-col gap-3">
          <EmptyNote>{t("emptyFilter")}</EmptyNote>
          <Link href={`${routes.staffPaymentsDone}?period=all`} className={cn(outlineButton, "self-start")}>
            {t("clearFilter")}
          </Link>
        </div>
      )}
    </>
  );
}
