"use client";

import { useState, useTransition, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangleIcon, Loader2Icon } from "lucide-react";
import { mockStartBkash } from "@/lib/mock-data/orders-actions";
import type { PaymentMethod } from "@/lib/types";
import { cn } from "@/lib/utils";
import { MobileBar, purchaseCard, textLink } from "./purchase-parts";
import { filledButtonLg } from "@/components/common/buttons";

/** "bKash-এ নিয়ে যাচ্ছি" কতক্ষণ দেখায়, তারপর (mock-এ) ফলের page */
const REDIRECT_MS = 1200;

// C-02 চেকআউট (PU-B05–B07): bKash (শুরুতে বাছা) বা ম্যানুয়াল। bKash বন্ধ থাকলে বাছা যায় না, ম্যানুয়াল নিজে থেকে।
// bKash চাপলে "নিয়ে যাচ্ছি", দুবার চাপলেও একটাই অর্ডার (চাপার পর button বন্ধ)।
export function CheckoutForm({
  bkashDown,
  orderCard,
  manualHref,
  cartHref,
  paymentHref,
  howToBuy,
  terms,
  labels,
}: {
  bkashDown: boolean;
  /** ডানের "অর্ডার" card-এর কোর্সের তালিকা আর মোট (server-এ বানানো) */
  orderCard: ReactNode;
  manualHref: string;
  cartHref: string;
  /** অর্ডার নম্বর বসানোর জায়গা `{id}` */
  paymentHref: string;
  howToBuy: ReactNode;
  terms: ReactNode;
  labels: {
    how: string;
    bkash: string;
    fastest: string;
    closed: string;
    bkashText: string;
    manual: string;
    manualText: string;
    bkashDown: string;
    order: string;
    changeCart: string;
    payBkash: string;
    goManual: string;
    total: string;
    totalText: string;
    redirecting: string;
    redirectingText: string;
    failed: string;
  };
}) {
  const router = useRouter();
  const [method, setMethod] = useState<PaymentMethod>(bkashDown ? "manual" : "bkash");
  const [redirecting, setRedirecting] = useState(false);
  const [error, setError] = useState(false);
  const [isPending, startTransition] = useTransition();

  const payWithBkash = () => {
    if (redirecting || isPending) return;
    setRedirecting(true);
    setError(false);
    startTransition(async () => {
      const orderId = await mockStartBkash();
      if (!orderId) {
        setRedirecting(false);
        setError(true);
        return;
      }
      // আসলে এখানে bKash-এর নিজের page; mock-এ একটু পরে ফেরত
      await new Promise((resolve) => window.setTimeout(resolve, REDIRECT_MS));
      router.push(paymentHref.replace("{id}", orderId));
    });
  };

  const mainAction = (className?: string) =>
    method === "bkash" ? (
      <button type="button" onClick={payWithBkash} disabled={redirecting} className={cn(filledButtonLg, className)}>
        {redirecting && <Loader2Icon aria-hidden="true" className="size-5 motion-safe:animate-spin" />}
        {labels.payBkash}
      </button>
    ) : (
      <Link href={manualHref} className={cn(filledButtonLg, className)}>
        {labels.goManual}
      </Link>
    );

  const option = (value: PaymentMethod, title: ReactNode, text: string, disabled = false) => (
    <label
      className={cn(
        "flex cursor-pointer items-start gap-3 rounded-[10px] border bg-card p-4 transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-primary motion-reduce:transition-none md:p-5",
        method === value ? "border-2 border-primary bg-secondary/40" : "hover:border-primary/60",
        disabled && "cursor-not-allowed opacity-60 hover:border-border"
      )}
    >
      <input
        type="radio"
        name="method"
        value={value}
        checked={method === value}
        disabled={disabled}
        onChange={() => setMethod(value)}
        className="mt-1 size-5 shrink-0 accent-primary"
      />
      <span>
        <span className="flex flex-wrap items-center gap-2 text-lg font-bold">{title}</span>
        <span className="mt-0.5 block text-sm text-muted-foreground">{text}</span>
      </span>
    </label>
  );

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_380px] lg:items-start lg:gap-8">
      <div>
        <fieldset>
          <legend className="mb-3 text-lg font-bold">{labels.how}</legend>
          {bkashDown && (
            <p role="alert" className="mb-3 flex gap-2 rounded-[10px] bg-muted px-4 py-3 text-sm">
              <AlertTriangleIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
              {labels.bkashDown}
            </p>
          )}
          <div className="flex flex-col gap-3">
            {option(
              "bkash",
              <>
                {labels.bkash}
                <span
                  className={cn(
                    "rounded-md px-2 py-0.5 text-xs font-bold",
                    bkashDown ? "bg-muted text-muted-foreground" : "bg-primary text-primary-foreground"
                  )}
                >
                  {bkashDown ? labels.closed : labels.fastest}
                </span>
              </>,
              labels.bkashText,
              bkashDown
            )}
            {option("manual", labels.manual, labels.manualText)}
          </div>
        </fieldset>
        <div className="mt-4">{howToBuy}</div>
      </div>

      <aside className={cn(purchaseCard, "p-5 lg:sticky lg:top-24")}>
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg font-bold">{labels.order}</h2>
          <Link href={cartHref} className={cn(textLink, "inline-flex min-h-11 items-center text-sm")}>
            {labels.changeCart}
          </Link>
        </div>
        {orderCard}
        {error && (
          <p role="alert" className="mt-3 text-sm font-semibold text-destructive">
            {labels.failed}
          </p>
        )}
        <div className="mt-4 hidden lg:block">{mainAction("w-full")}</div>
        <p className="mt-3 text-[13px] text-muted-foreground">{terms}</p>
      </aside>

      <MobileBar>
        <p className="min-w-0 flex-1 leading-tight">
          <span className="block text-xs text-muted-foreground">{labels.total}</span>
          <span className="text-lg font-bold">{labels.totalText}</span>
        </p>
        {mainAction("max-w-[60%] px-4 text-[15px]")}
      </MobileBar>

      {redirecting && (
        <div
          role="status"
          className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-3 bg-background/95 p-6 text-center"
        >
          <Loader2Icon aria-hidden="true" className="size-10 text-primary motion-safe:animate-spin" />
          <p className="text-xl font-bold">{labels.redirecting}</p>
          <p className="text-muted-foreground">{labels.redirectingText}</p>
        </div>
      )}
    </div>
  );
}

