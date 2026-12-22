import type { Metadata } from "next";
import Link from "next/link";
import { ReceiptIcon } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { getPurchaseContext } from "@/components/purchase/purchase-context";
import { PurchaseLoginGate, focusRing, purchaseCard, purchaseMain } from "@/components/purchase/purchase-parts";
import { filledButtonLg, outlineButtonLg } from "@/components/common/buttons";
import { StatusBadge } from "@/components/purchase/status-badge";
import { routes, siteConfig } from "@/config/site";
import { formatDigits } from "@/lib/format";
import { getMockAuth } from "@/lib/mock-data/auth";
import { getMockOrders } from "@/lib/mock-data/orders";
import { formatDayMonth } from "@/lib/schedule-format";
import type { PaymentOrder } from "@/lib/types";
import { cn } from "@/lib/utils";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Purchase");
  return { title: `${t("payments.title")} | ${siteConfig.name}` };
}

export const instant = false;

// C-04 আমার পেমেন্ট (PU-B15): সব অর্ডার, নতুন আগে; কোর্স না থাকা user-ও দেখে (যাচাই চলার সময় সে এখনো
// student না), তাই portal-এর বাইরে public page (D-178)। প্রতিটা সারিতে অবস্থা আর পরের কাজ।
export default async function PaymentsPage() {
  const { t, locale, price, courseTitle, help } = await getPurchaseContext();
  const auth = await getMockAuth();
  if (auth.status === "visitor") {
    return <PurchaseLoginGate title={t("loginTitle")} text={t("loginText")} login={t("login")} />;
  }
  const orders = await getMockOrders();

  const actionOf = (order: PaymentOrder) => {
    if (order.status === "paid") return { href: routes.courseLearn(order.courseSlugs[0]), label: t("payments.goClass") };
    if (order.status === "rejected") return { href: routes.manualPayment(order.id), label: t("payments.resubmit") };
    return { href: routes.paymentResult(order.id), label: t("payments.view") };
  };

  return (
    <main className={purchaseMain}>
      <div className="mx-auto max-w-[860px]">
        <h1 className="mb-4 text-[22px] font-bold lg:mb-5 lg:text-[30px]">{t("payments.title")}</h1>
        {orders.length === 0 ? (
          <div className={cn(purchaseCard, "flex flex-col items-center gap-2 px-6 py-14 text-center")}>
            <ReceiptIcon aria-hidden="true" className="size-9 text-muted-foreground" />
            <h2 className="text-xl font-bold">{t("payments.emptyTitle")}</h2>
            <p className="text-muted-foreground">{t("payments.emptyText")}</p>
            <Link href={routes.courses} className={cn(filledButtonLg, "mt-3")}>
              {t("payments.browse")}
            </Link>
          </div>
        ) : (
          <ul className={cn(purchaseCard, "divide-y")}>
            {orders.map((order) => {
              const action = actionOf(order);
              const id = formatDigits(order.id, locale);
              return (
                <li
                  key={order.id}
                  aria-label={t("payments.rowLabel", { id })}
                  className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-2 p-4 md:grid-cols-[1fr_auto_auto_auto] md:px-5"
                >
                  <div className="min-w-0">
                    <p className="text-[13px] text-muted-foreground">
                      <Link href={routes.paymentResult(order.id)} className={cn("font-semibold hover:text-primary", focusRing)}>
                        {id}
                      </Link>{" "}
                      · {formatDayMonth(order.createdAt, locale)}
                    </p>
                    <p className="mt-0.5 text-base font-bold">{order.courseSlugs.map(courseTitle).join(", ")}</p>
                  </div>
                  <p className="text-right text-base font-bold md:order-none">{price(order.amount)}</p>
                  <StatusBadge status={order.status} label={t(`status.${order.status}`)} className="justify-self-start md:justify-self-auto" />
                  <Link
                    href={action.href}
                    className={cn(
                      order.status === "rejected" ? filledButtonLg : outlineButtonLg,
                      "min-h-11 justify-self-end px-4 text-sm"
                    )}
                  >
                    {action.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
        <p className="mt-4 text-center text-sm">{help}</p>
      </div>
    </main>
  );
}
