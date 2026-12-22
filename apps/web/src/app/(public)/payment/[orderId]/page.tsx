import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AlertCircleIcon, CheckCircle2Icon, ClockIcon, HourglassIcon, TimerOffIcon, XCircleIcon } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { OrderChecker } from "@/components/purchase/order-checker";
import { getPurchaseContext } from "@/components/purchase/purchase-context";
import { PurchaseLoginGate, PurchaseSteps, purchaseCard, purchaseMain } from "@/components/purchase/purchase-parts";
import { filledButtonLg, outlineButtonLg } from "@/components/common/buttons";
import { StatusBadge } from "@/components/purchase/status-badge";
import { openQuestionConfig, routes, siteConfig } from "@/config/site";
import { formatDigits, formatNumber } from "@/lib/format";
import { localize } from "@/lib/localized";
import { getMockAuth } from "@/lib/mock-data/auth";
import { getMockOrder } from "@/lib/mock-data/orders";
import { formatDateTime } from "@/lib/schedule-format";
import type { PaymentStatus } from "@/lib/types";
import { cn } from "@/lib/utils";

type Props = { params: Promise<{ orderId: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { orderId } = await params;
  const t = await getTranslations("Purchase");
  return { title: `${t("result.metaTitle", { id: orderId })} | ${siteConfig.name}` };
}

export const instant = false;

const icons = {
  paid: CheckCircle2Icon,
  checking: ClockIcon,
  reviewing: HourglassIcon,
  rejected: AlertCircleIcon,
  failed: XCircleIcon,
  expired: TimerOffIcon,
} satisfies Record<PaymentStatus, unknown>;

const iconTone: Record<PaymentStatus, string> = {
  paid: "bg-success/10 text-success dark:bg-success/15",
  checking: "bg-secondary text-primary",
  reviewing: "bg-secondary text-primary",
  rejected: "bg-destructive/10 text-destructive",
  failed: "bg-destructive/10 text-destructive",
  expired: "bg-muted text-muted-foreground",
};

/** উপরের ধাপ: সফল হলে সব ✓, অপেক্ষায় "শেষ"-এ, না হলে "পেমেন্ট"-এ ফেরত */
const stepOf: Record<PaymentStatus, 2 | 3 | 4> = {
  paid: 4,
  checking: 3,
  reviewing: 3,
  rejected: 2,
  failed: 2,
  expired: 2,
};

// C-04 পেমেন্টের ফল ও অবস্থা (PU-B11–B14): একই page অর্ডারের অবস্থা অনুযায়ী — সফল, মেলানো হচ্ছে (নিজে
// বদলায়), হয়নি, তথ্য জমা (যাচাই চলছে), মেলেনি (কারণ আর "আবার তথ্য দাও"), সময় শেষ। অন্যের অর্ডার দেখা যায় না।
export default async function PaymentResultPage({ params }: Props) {
  const { t, locale, price, courseTitle, stepLabels, help } = await getPurchaseContext();
  const auth = await getMockAuth();
  if (auth.status === "visitor") {
    return <PurchaseLoginGate title={t("loginTitle")} text={t("loginText")} login={t("login")} />;
  }
  const { orderId } = await params;
  const order = await getMockOrder(orderId);
  if (!order) redirect(routes.payments);

  const { status } = order;
  const Icon = icons[status];
  const hours = formatNumber(openQuestionConfig.paymentReviewHours, locale);
  const text: Record<PaymentStatus, string> = {
    paid: t("result.paidText"),
    checking: t("result.checkingText"),
    reviewing: t("result.reviewingText", { hours }),
    rejected: t("result.rejectedText"),
    failed: t("result.failedText"),
    expired: t("result.expiredText"),
  };
  const proofText = order.proof
    ? `${t(`manual.kinds.${order.proof.kind}.tab`)}: ${order.proof.kind === "transactionId" ? order.proof.value : formatDigits(order.proof.value, locale)}`
    : null;

  const rows: { label: string; value: React.ReactNode }[] = [
    {
      label: t("result.course"),
      value: (
        <ul>
          {order.courseSlugs.map((slug) => (
            <li key={slug}>{courseTitle(slug)}</li>
          ))}
        </ul>
      ),
    },
    { label: t("result.amount"), value: price(order.amount) },
  ];
  if (status === "paid") rows.push({ label: t("result.method"), value: t(`result.methods.${order.method}`) });
  if (order.transactionId) rows.push({ label: t("result.transactionId"), value: order.transactionId });
  if (status === "reviewing") {
    if (proofText) rows.push({ label: t("result.yourProof"), value: proofText });
    rows.push({ label: t("result.submittedAt"), value: formatDateTime(order.submittedAt ?? order.createdAt, locale) });
    rows.push({ label: t("result.status"), value: <StatusBadge status={status} label={t(`status.${status}`)} /> });
  }
  if (status === "rejected" && proofText) rows.push({ label: t("result.yourProof"), value: proofText });
  rows.push({ label: t("result.orderId"), value: formatDigits(order.id, locale) });

  const actions: { href: string; label: string }[] = {
    paid: [
      { href: routes.enrolledCourses, label: t("result.goCourses") },
      { href: routes.payments, label: t("result.myPayments") },
    ],
    checking: [
      { href: routes.payments, label: t("result.myPayments") },
      { href: routes.home, label: t("result.home") },
    ],
    reviewing: [
      { href: routes.payments, label: t("result.myPayments") },
      { href: routes.courses, label: t("result.browse") },
    ],
    rejected: [
      { href: routes.manualPayment(order.id), label: t("result.resubmit") },
      { href: routes.payments, label: t("result.myPayments") },
    ],
    failed: [
      { href: routes.checkout, label: t("result.retry") },
      { href: routes.manualPayment(), label: t("result.payManual") },
    ],
    expired: [
      { href: routes.cart, label: t("result.goCart") },
      { href: routes.payments, label: t("result.myPayments") },
    ],
  }[status];

  return (
    <main className={purchaseMain}>
      {status === "checking" && <OrderChecker orderId={order.id} />}
      <div className="mx-auto max-w-[640px]">
        <PurchaseSteps current={stepOf[status]} labels={stepLabels} />
        <section aria-live="polite" className={cn(purchaseCard, "p-5 md:p-8")}>
          <div className="flex flex-col items-center text-center">
            <span className={cn("grid size-16 place-items-center rounded-full", iconTone[status])}>
              <Icon aria-hidden="true" className={cn("size-8", status === "checking" && "motion-safe:animate-pulse")} />
            </span>
            <h1 className="mt-3 text-[22px] font-bold lg:text-[30px]">{t(`result.${status}Title`)}</h1>
            <p className="mt-1 max-w-[460px] text-muted-foreground">{text[status]}</p>
          </div>

          {status === "checking" && (
            <p className="mt-5 rounded-lg bg-secondary px-4 py-3 text-sm text-secondary-foreground">
              <strong className="block text-base">{t("result.checkingWarn")}</strong>
              {t("result.checkingWarnText")}
            </p>
          )}
          {status === "rejected" && order.rejectReason && (
            <div className="mt-5 rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm">
              <p className="font-bold text-destructive">{t("result.reason")}</p>
              <p className="mt-0.5">{localize(order.rejectReason, locale)}</p>
            </div>
          )}

          <dl className="mt-5 divide-y rounded-lg border px-4">
            {rows.map((row) => (
              <div key={row.label} className="flex gap-4 py-3 text-[15px]">
                <dt className="w-28 shrink-0 text-muted-foreground md:w-36">{row.label}</dt>
                <dd className="min-w-0 flex-1 text-right font-semibold break-words">{row.value}</dd>
              </div>
            ))}
          </dl>

          <div className="mt-6 grid gap-3 md:grid-cols-2">
            <Link href={actions[0].href} className={filledButtonLg}>
              {actions[0].label}
            </Link>
            <Link href={actions[1].href} className={outlineButtonLg}>
              {actions[1].label}
            </Link>
          </div>
        </section>
        <p className="mt-4 text-center text-sm">{help}</p>
      </div>
    </main>
  );
}
