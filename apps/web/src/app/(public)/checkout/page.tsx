import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { CheckoutForm } from "@/components/purchase/checkout-form";
import { getPurchaseContext } from "@/components/purchase/purchase-context";
import { OrderLines, PurchaseLoginGate, PurchaseSteps, purchaseMain } from "@/components/purchase/purchase-parts";
import { openQuestionConfig, routes, siteConfig } from "@/config/site";
import { formatNumber } from "@/lib/format";
import { localize } from "@/lib/localized";
import { getAuth } from "@/lib/auth";
import { usesApi } from "@/lib/api/session";
import { buyable, cartTotal, getCart } from "@/lib/buying";
import { getMockPurchaseSettings } from "@/lib/mock-data/orders";
import { LoadFailed } from "@/components/common/load-failed";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Purchase");
  return { title: `${t("checkout.title")} | ${siteConfig.name}` };
}

export const instant = false;

// C-02 চেকআউট (PU-B05–B07): কার্টের কেনা যায় এমন কোর্স; কিছু না থাকলে কার্টে ফেরত। P-03-এর "এখনই কিনুন"
// কোর্সটা কার্টে যোগ করে সরাসরি এখানে আনে, কার্টের বাকি কোর্সও অর্ডারে থাকে (UI-83)।
export default async function CheckoutPage() {
  const { t, locale, price, stepLabels, howToBuy, terms, withVideo } = await getPurchaseContext();
  const auth = await getAuth();
  if (auth.status === "visitor") {
    return <PurchaseLoginGate title={t("loginTitle")} text={t("loginText")} login={t("login")} />;
  }
  const cart = await getCart();
  if (cart.state !== "ok") {
    return (
      <main className={purchaseMain}>
        <LoadFailed />
      </main>
    );
  }
  const lines = buyable(cart.data.lines);
  if (lines.length === 0 || !cart.data.buyingOpen) redirect(routes.cart);
  const bkash = usesApi() ? "none" : (await getMockPurchaseSettings()).bkashDown ? "down" : "open";
  const totalText = price(cartTotal(lines));
  const hours = formatNumber(openQuestionConfig.paymentReviewHours, locale);

  return withVideo(
    <main className={purchaseMain}>
      <PurchaseSteps current={2} labels={stepLabels} />
      <h1 className="mb-4 text-[22px] font-bold lg:mb-5 lg:text-[30px]">{t("checkout.title")}</h1>
      <CheckoutForm
        bkash={bkash}
        order={usesApi() ? lines.map(({ courseId, price }) => ({ courseId, priceTaka: price })) : null}
        orderCard={
          <OrderLines
            lines={lines.map((line) => ({
              slug: line.slug,
              title: localize(line.title, locale),
              priceText: price(line.price),
              imageUrl: line.course?.imageUrl,
            }))}
            totalLabel={t("total")}
            totalText={totalText}
          />
        }
        manualHref={usesApi() ? routes.manualPayment("{id}") : routes.manualPayment()}
        cartHref={routes.cart}
        paymentHref={routes.paymentResult("{id}")}
        howToBuy={howToBuy}
        terms={terms}
        labels={{
          how: t("checkout.how"),
          bkash: t("checkout.bkash"),
          fastest: t("checkout.fastest"),
          closed: t("checkout.closed"),
          bkashText: t("checkout.bkashText"),
          manual: t("checkout.manual"),
          manualText: t(bkash === "none" ? "checkout.manualOnly" : "checkout.manualText", { hours }),
          bkashDown: t("checkout.bkashDown"),
          order: t("checkout.order"),
          changeCart: t("checkout.changeCart"),
          payBkash: t("checkout.payBkash", { amount: totalText }),
          goManual: t("checkout.goManual"),
          total: t("total"),
          totalText,
          redirecting: t("checkout.redirecting"),
          redirectingText: t("checkout.redirectingText", { amount: totalText }),
          failed: t("checkout.failed"),
          making: t("checkout.making"),
        }}
      />
    </main>
  );
}
