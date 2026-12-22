import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ChevronLeftIcon } from "lucide-react";
import { getTranslations } from "next-intl/server";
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
import { localize } from "@/lib/localized";
import { getMockAuth } from "@/lib/mock-data/auth";
import { cartTotal, getMockCartLines, getMockOrder } from "@/lib/mock-data/orders";
import { MANUAL_PROOF_KINDS } from "@/lib/payment-validation";
import type { ManualProofKind } from "@/lib/types";
import { cn } from "@/lib/utils";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Purchase");
  return { title: `${t("manual.title")} | ${siteConfig.name}` };
}

export const instant = false;

// C-03 ম্যানুয়াল পেমেন্ট (PU-B08–B10, B14): কার্টের কোর্সের নতুন অর্ডার, অথবা `?order=` দিলে মেলেনি এমন
// অর্ডারে আবার তথ্য (টাকা আবার পাঠাতে হয় না, তাই একই নম্বর আর টাকা দেখায়)।
export default async function ManualPaymentPage({ searchParams }: { searchParams: Promise<{ order?: string }> }) {
  const { t, locale, price, courses, stepLabels, help } = await getPurchaseContext();
  const auth = await getMockAuth();
  if (auth.status === "visitor") {
    return <PurchaseLoginGate title={t("loginTitle")} text={t("loginText")} login={t("login")} />;
  }

  const { order: orderParam } = await searchParams;
  const retryOrder = orderParam ? await getMockOrder(orderParam) : null;
  if (orderParam && retryOrder?.status !== "rejected") redirect(retryOrder ? routes.paymentResult(orderParam) : routes.payments);

  let lines: { slug: string; title: string; priceText: string; imageUrl: string }[];
  let amount: number;
  if (retryOrder) {
    lines = retryOrder.courseSlugs.flatMap((slug) => {
      const course = courses.find((item) => item.slug === slug);
      return course
        ? [{ slug, title: localize(course.title, locale), priceText: price(course.price), imageUrl: course.imageUrl }]
        : [];
    });
    amount = retryOrder.amount;
  } else {
    const cartLines = (await getMockCartLines()).filter((line) => line.available);
    if (cartLines.length === 0) redirect(routes.cart);
    lines = cartLines.map((line) => ({
      slug: line.course.slug,
      title: localize(line.course.title, locale),
      priceText: price(line.price),
      imageUrl: line.course.imageUrl,
    }));
    amount = cartTotal(cartLines);
  }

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
        href={retryOrder ? routes.paymentResult(retryOrder.id) : routes.checkout}
        className={cn("-ml-1 mb-1 inline-flex min-h-11 items-center gap-1 text-sm font-semibold hover:text-primary", focusRing)}
      >
        <ChevronLeftIcon aria-hidden="true" className="size-4" />
        {retryOrder ? t("manual.backToStatus") : t("manual.back")}
      </Link>
      <h1 className="mb-4 text-[22px] font-bold lg:mb-5 lg:text-[30px]">
        {retryOrder ? t("manual.retryTitle") : t("manual.title")}
      </h1>
      <ManualForm
        copyRows={[
          { label: t("manual.number"), display: formatDigits(number, locale), value: number },
          { label: t("manual.amount"), display: totalText, value: String(amount) },
        ]}
        retryOrderId={retryOrder?.id ?? null}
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

