import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { ChevronLeftIcon } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { LoadFailed } from "@/components/common/load-failed";
import { ManualForm } from "@/components/purchase/manual-form";
import { getPurchaseContext } from "@/components/purchase/purchase-context";
import {
  OrderLines,
  PurchaseLoginGate,
  PurchaseSteps,
  focusRing,
  purchaseMain,
} from "@/components/purchase/purchase-parts";
import { openQuestionConfig, routes, siteConfig } from "@/config/site";
import { formatDigits, formatNumber } from "@/lib/format";
import { getAuth } from "@/lib/auth";
import { usesApi } from "@/lib/api/session";
import { buyable, canSendAgain, cartTotal, getCart, getOrder, type StudentOrder } from "@/lib/buying";
import { formatDateTime, isPast } from "@/lib/schedule-format";
import { MANUAL_PROOF_KINDS } from "@/lib/payment-validation";
import type { ManualProofKind } from "@/lib/types";
import type { OrderToPay } from "@/components/purchase/pay-numbers";
import { cn } from "@/lib/utils";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Purchase");
  return { title: `${t("manual.title")} | ${siteConfig.name}` };
}

export const instant = false;

// C-03 ম্যানুয়াল পেমেন্ট (PU-B08–B10, B14): `?order=` দিলে সেই অর্ডারের টাকা আর তথ্য, মেলেনি এমন হলে আবার তথ্য (টাকা আবার
// না)। Demo-তে `?order=` ছাড়া কার্টের কোর্স, অর্ডার হয় জমা দিলে।
export default async function ManualPaymentPage({ searchParams }: { searchParams: Promise<{ order?: string }> }) {
  const { t, locale, price, title, stepLabels, help } = await getPurchaseContext();
  const auth = await getAuth();
  if (auth.status === "visitor") {
    return <PurchaseLoginGate title={t("loginTitle")} text={t("loginText")} login={t("login")} />;
  }

  const { order: orderParam } = await searchParams;
  await connection(); // সময় শেষ কি না এখনকার সময়ে (D-96)
  // আসল অর্ডার আগেই হয়ে যায় (চেকআউটে), তাই `?order=` ছাড়া দেখানোর কিছু নেই
  if (!orderParam && usesApi()) redirect(routes.cart);
  const found = orderParam ? await getOrder(orderParam) : null;
  if (found?.state === "missing") redirect(routes.payments);
  const cart = found ? null : await getCart();
  if (found?.state === "failed" || (cart && cart.state !== "ok")) {
    return (
      <main className={purchaseMain}>
        <LoadFailed />
      </main>
    );
  }
  const order = found?.data ?? null;
  if (order && order.status !== "needsProof" && !canSendAgain(order)) redirect(routes.paymentResult(order.id));
  const isRetry = order?.status === "rejected";

  const cartLines = buyable(cart?.data.lines ?? []);
  if (!order && cartLines.length === 0) redirect(routes.cart);
  const lines = order
    ? order.items.map((item) => ({ slug: item.slug, title: title(item.title), priceText: price(item.price) }))
    : cartLines.map((line) => ({ slug: line.slug, title: title(line.title), priceText: price(line.price) }));
  const amount = order?.amount ?? cartTotal(cartLines);

  /** টাকা এখনো পাঠানো যায় কি না, আর তার কথা */
  const toPay = ({ id, priceEndsAt, proofEndsAt, shownNumbers }: StudentOrder): OrderToPay => {
    const canPay = priceEndsAt !== null && !isPast(priceEndsAt);
    const time = (iso: string | null) => (iso ? formatDateTime(iso, locale) : "");
    return {
      id,
      amount,
      canPay,
      shownNumbers,
      note: !canPay
        ? t("manual.dontResendLate", { time: time(proofEndsAt) })
        : isRetry
          ? t("manual.dontResendRejected")
          : t("manual.payBy", { time: time(priceEndsAt) }),
      warns: !canPay || isRetry,
    };
  };

  const totalText = price(amount);
  const hours = formatNumber(openQuestionConfig.paymentReviewHours, locale);
  const number = openQuestionConfig.manualPaymentNumber;
  const inputModes: Record<ManualProofKind, "text" | "numeric" | "tel"> = {
    transactionId: "text",
    sender: "tel",
    lastDigits: "numeric",
  };
  const kinds = Object.fromEntries(
    MANUAL_PROOF_KINDS.map((kind) => [
      kind,
      {
        tab: t(`manual.kinds.${kind}.tab`),
        label: t(`manual.kinds.${kind}.label`),
        placeholder: t(`manual.kinds.${kind}.placeholder`),
        hint: t(`manual.kinds.${kind}.hint`),
        error: t(`manual.kinds.${kind}.error`),
        inputMode: inputModes[kind],
      },
    ])
  ) as Record<ManualProofKind, { tab: string; label: string; placeholder: string; hint: string; error: string; inputMode: "text" | "numeric" | "tel" }>;

  return (
    <main className={purchaseMain}>
      <PurchaseSteps current={2} labels={stepLabels} />
      <Link
        href={isRetry ? routes.paymentResult(order.id) : order ? routes.payments : routes.checkout}
        className={cn("-ml-1 mb-1 inline-flex min-h-11 items-center gap-1 text-sm font-semibold hover:text-primary", focusRing)}
      >
        <ChevronLeftIcon aria-hidden="true" className="size-4" />
        {isRetry ? t("manual.backToStatus") : order ? t("manual.backToPayments") : t("manual.back")}
      </Link>
      <h1 className="mb-4 text-[22px] font-bold lg:mb-5 lg:text-[30px]">
        {isRetry ? t("manual.retryTitle") : t("manual.title")}
      </h1>
      <ManualForm
        order={order && usesApi() ? toPay(order) : null}
        copyRows={[
          { label: t("manual.number"), display: formatDigits(number, locale), value: number },
          { label: t("manual.amount"), display: totalText, value: String(amount) },
        ]}
        retryOrderId={order?.id ?? null}
        paymentHref={routes.paymentResult("{id}")}
        aside={
          <>
            <h2 className="text-lg font-bold">{t("checkout.order")}</h2>
            <OrderLines lines={lines} totalLabel={t("total")} totalText={totalText} compact />
            <p className="mt-4 rounded-lg bg-secondary px-3 py-2.5 text-sm text-secondary-foreground">
              <strong>{t("manual.after")}</strong> {t("manual.afterText", { hours })}
            </p>
          </>
        }
        labels={{
          step1: t("manual.step1"),
          stepNumbers: [formatNumber(1, locale), formatNumber(2, locale)],
          step1Text: t("manual.step1Text", { apps: openQuestionConfig.manualPaymentApps }),
          copy: t("manual.copy"),
          copied: t("manual.copied"),
          step2: t("manual.step2"),
          step2Text: t("manual.step2Text"),
          kindsLabel: t("manual.kindsLabel"),
          kinds,
          submit: t("manual.submit"),
          submitting: t("manual.submitting"),
          submitHint: t("manual.submitHint"),
          failed: t("manual.failed"),
          help,
          total: t("total"),
          totalText,
        }}
      />
    </main>
  );
}

