import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { AlertCircleIcon, BanIcon, CheckCircle2Icon, ClockIcon, HourglassIcon, ReceiptTextIcon, TimerOffIcon, XCircleIcon } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { LoadFailed } from "@/components/common/load-failed";
import { MarkReadOnView } from "@/components/notifications/mark-read-on-view";
import { ReorderButton } from "@/components/purchase/reorder-button";
import { OrderChecker, ReviewWatcher } from "@/components/purchase/order-checker";
import { getPurchaseContext } from "@/components/purchase/purchase-context";
import { PurchaseLoginGate, PurchaseSteps, purchaseCard, purchaseMain } from "@/components/purchase/purchase-parts";
import { filledButtonLg, outlineButtonLg } from "@/components/common/buttons";
import { StatusBadge } from "@/components/purchase/status-badge";
import { openQuestionConfig, routes, siteConfig } from "@/config/site";
import { formatDigits, formatNumber } from "@/lib/format";
import { localize } from "@/lib/localized";
import { usesApi } from "@/lib/api/session";
import { getAuth } from "@/lib/auth";
import { canSendAgain, getOrder } from "@/lib/buying";
import { getUnreadOfOrder } from "@/lib/notifications";
import { formatDateTime, isPast } from "@/lib/schedule-format";
import type { PaymentStatus } from "@/lib/types";
import { cn } from "@/lib/utils";

type Props = { params: Promise<{ orderId: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { orderId } = await params;
  const t = await getTranslations("Purchase");
  const found = (await getAuth()).status === "visitor" ? null : await getOrder(orderId);
  const name = found?.state === "ok" ? t("result.metaTitle", { id: found.data.number }) : t("payments.title");
  return { title: `${name} | ${siteConfig.name}` };
}

export const instant = false;

const icons = {
  paid: CheckCircle2Icon,
  checking: ClockIcon,
  reviewing: HourglassIcon,
  rejected: AlertCircleIcon,
  failed: XCircleIcon,
  expired: TimerOffIcon,
  needsProof: ReceiptTextIcon,
  activating: CheckCircle2Icon,
  cancelled: BanIcon,
} satisfies Record<PaymentStatus, unknown>;

const iconTone: Record<PaymentStatus, string> = {
  paid: "bg-success/10 text-success dark:bg-success/15",
  checking: "bg-secondary text-primary",
  reviewing: "bg-secondary text-primary",
  rejected: "bg-destructive/10 text-destructive",
  failed: "bg-destructive/10 text-destructive",
  expired: "bg-muted text-muted-foreground",
  needsProof: "bg-secondary text-primary",
  activating: "bg-success/10 text-success dark:bg-success/15",
  cancelled: "bg-muted text-muted-foreground",
};

/** উপরের ধাপ: সফল হলে সব ✓, অপেক্ষায় "শেষ"-এ, না হলে "পেমেন্ট"-এ */
const stepOf: Record<PaymentStatus, 2 | 3 | 4> = {
  paid: 4,
  checking: 3,
  reviewing: 3,
  rejected: 2,
  failed: 2,
  expired: 2,
  needsProof: 2,
  activating: 3,
  cancelled: 2,
};

// C-04 পেমেন্টের ফল ও অবস্থা (PU-B11–B14): একই page অর্ডারের অবস্থা অনুযায়ী — সফল, মেলানো হচ্ছে (নিজে
// বদলায়), হয়নি, তথ্য জমা (যাচাই চলছে), মেলেনি (কারণ আর "আবার তথ্য দাও"), সময় শেষ। অন্যের অর্ডার দেখা যায় না।
export default async function PaymentResultPage({ params }: Props) {
  const { t, locale, price, title, statusText, stepLabels, help } = await getPurchaseContext();
  const auth = await getAuth();
  if (auth.status === "visitor") {
    return <PurchaseLoginGate title={t("loginTitle")} text={t("loginText")} login={t("login")} />;
  }
  const { orderId } = await params;
  await connection(); // টাকা পাঠানোর সময় শেষ কি না এখনকার সময়ে (D-96)
  const [found, unread] = await Promise.all([getOrder(orderId), getUnreadOfOrder(orderId)]);
  if (found.state === "missing") redirect(routes.payments);
  if (found.state === "failed") {
    return (
      <main className={purchaseMain}>
        <LoadFailed />
      </main>
    );
  }
  const order = found.data;

  const { status, rejection } = order;
  /** টাকা এসেছে, কিন্তু কম, বা কোর্সটা আগেই ছিল: শিক্ষার্থীর করার কিছু নেই, আমরা যোগাযোগ করি */
  const settledByUs = status === "rejected" && !canSendAgain(order) ? rejection?.code : undefined;
  const isLate = order.priceEndsAt !== null && isPast(order.priceEndsAt);
  const time = (iso: string | null) => (iso ? formatDateTime(iso, locale) : "");
  const Icon = icons[status];
  const hours = formatNumber(openQuestionConfig.paymentReviewHours, locale);
  const text: Record<PaymentStatus, string> = {
    paid: t("result.paidText"),
    checking: t("result.checkingText"),
    reviewing: t("result.reviewingText", { hours }),
    rejected:
      settledByUs === "underpaid"
        ? t("result.underpaidText", {
            came: price(rejection?.receivedTaka ?? 0),
            less: price(order.amount - (rejection?.receivedTaka ?? 0)),
          })
        : settledByUs === "alreadyOwned"
          ? t("result.alreadyOwnedText")
          : t("result.rejectedText"),
    failed: t("result.failedText"),
    expired: t("result.expiredText"),
    needsProof: isLate ? t("result.lateProofText", { time: time(order.proofEndsAt) }) : t("result.needsProofText"),
    activating: t("result.activatingText"),
    cancelled: t("result.cancelledText"),
  };
  const proofText = order.proof
    ? `${t(`manual.kinds.${order.proof.kind}.tab`)}: ${order.proof.kind === "transactionId" ? order.proof.value : formatDigits(order.proof.value, locale)}`
    : null;

  const rows: { label: string; value: React.ReactNode }[] = [
    {
      label: t("result.course"),
      value: (
        <ul>
          {order.items.map((item) => (
            <li key={item.slug}>{title(item.title)}</li>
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
    rows.push({ label: t("result.status"), value: <StatusBadge status={status} label={statusText(order)} /> });
  }
  if (status === "needsProof" && !isLate && order.priceEndsAt)
    rows.push({ label: t("result.payBy"), value: t("result.until", { time: time(order.priceEndsAt) }) });
  if (status === "rejected" && proofText) rows.push({ label: t("result.yourProof"), value: proofText });
  rows.push({ label: t("result.orderId"), value: formatDigits(order.number, locale) });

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
    rejected: settledByUs
      ? [
          { href: routes.payments, label: t("result.myPayments") },
          { href: routes.courses, label: t("result.browse") },
        ]
      : [
          { href: routes.manualPayment(order.id), label: t("result.resubmit") },
          { href: routes.payments, label: t("result.myPayments") },
        ],
    failed: [
      { href: routes.checkout, label: t("result.retry") },
      { href: routes.manualPayment(), label: t("result.payManual") },
    ],
    // প্রথম কাজটা "আবার কার্টে যোগ করো" (নিচে)
    expired: [{ href: routes.payments, label: t("result.myPayments") }],
    needsProof: [
      { href: routes.manualPayment(order.id), label: t(isLate ? "result.giveProofOnly" : "result.giveProof") },
      { href: routes.payments, label: t("result.myPayments") },
    ],
    activating: [
      { href: routes.enrolledCourses, label: t("result.goCourses") },
      { href: routes.payments, label: t("result.myPayments") },
    ],
    cancelled: [
      { href: routes.payments, label: t("result.myPayments") },
      { href: routes.courses, label: t("result.browse") },
    ],
  }[status];

  return (
    <main className={purchaseMain}>
      {unread.map((id) => (
        <MarkReadOnView key={id} id={id} />
      ))}
      {(status === "checking" || status === "activating") && <OrderChecker orderId={order.id} />}
      {status === "reviewing" && usesApi() && <ReviewWatcher />}
      <div className="mx-auto max-w-[640px]">
        <PurchaseSteps current={stepOf[status]} labels={stepLabels} />
        <section aria-live="polite" className={cn(purchaseCard, "p-5 md:p-8")}>
          <div className="flex flex-col items-center text-center">
            <span className={cn("grid size-16 place-items-center rounded-full", iconTone[status])}>
              <Icon aria-hidden="true" className={cn("size-8", (status === "checking" || status === "activating") && "motion-safe:animate-pulse")} />
            </span>
            <h1 className="mt-3 text-[22px] font-bold lg:text-[30px]">{t(settledByUs ? `result.${settledByUs}Title` : `result.${status}Title`)}</h1>
            <p className="mt-1 max-w-[460px] text-muted-foreground">{text[status]}</p>
          </div>

          {status === "checking" && (
            <p className="mt-5 rounded-lg bg-secondary px-4 py-3 text-sm text-secondary-foreground">
              <strong className="block text-base">{t("result.checkingWarn")}</strong>
              {t("result.checkingWarnText")}
            </p>
          )}
          {status === "rejected" && rejection?.reason && (
            <div className="mt-5 rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm">
              <p className="font-bold text-destructive">{t("result.reason")}</p>
              <p className="mt-0.5">{localize(rejection.reason, locale)}</p>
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
            {status === "expired" && (
              <ReorderButton
                courses={order.items.map(({ courseId, slug }) => ({ id: courseId, slug }))}
                cartHref={routes.cart}
                label={t("result.reorder")}
              />
            )}
            {actions.map((action, index) => (
              <Link key={action.href} href={action.href} className={index === 0 && status !== "expired" ? filledButtonLg : outlineButtonLg}>
                {action.label}
              </Link>
            ))}
          </div>
        </section>
        <p className="mt-4 text-center text-sm">{help}</p>
      </div>
    </main>
  );
}
