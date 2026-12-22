"use client";

import { useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { CheckIcon, CopyIcon, Loader2Icon } from "lucide-react";
import { normalizeManualProof } from "@/lib/payment-validation";
import { mockSubmitManual } from "@/lib/mock-data/orders-actions";
import type { ManualProofKind } from "@/lib/types";
import { cn } from "@/lib/utils";
import { MobileBar, focusRing, purchaseCard } from "./purchase-parts";
import { filledButtonLg } from "@/components/common/buttons";

type KindLabels = { tab: string; label: string; placeholder: string; hint: string; error: string; inputMode: "text" | "numeric" | "tel" };

// C-03 ম্যানুয়াল পেমেন্ট (PU-B08–B10): ধাপ ১ নম্বর আর টাকা "কপি" করে পাঠানো, ধাপ ২ তিনটার যেকোনো একটা তথ্য।
// ফাঁকা থাকলে "জমা দাও" বন্ধ; ভুল হলে ঘরের নিচে লাল লেখা (ঘর ছাড়লে বা জমা চাপলে)। বাংলা/English অঙ্ক দুটোই চলে।
export function ManualForm({
  copyRows,
  retryOrderId,
  paymentHref,
  aside,
  labels,
}: {
  /** ধাপ ১-এর "কপি" করার লাইন: লেবেল, দেখানোর লেখা, কপি হওয়া লেখা */
  copyRows: { label: string; display: string; value: string }[];
  retryOrderId: string | null;
  /** অর্ডার নম্বর বসানোর জায়গা `{id}` */
  paymentHref: string;
  /** ডানের card-এর উপরের অংশ (অর্ডার, ২৪ ঘণ্টার কথা) — server-এ বানানো */
  aside: ReactNode;
  labels: {
    step1: string;
    /** ধাপের নম্বর, ভাষা অনুযায়ী অঙ্কে */
    stepNumbers: [string, string];
    step1Text: string;
    copy: string;
    copied: string;
    step2: string;
    step2Text: string;
    kindsLabel: string;
    kinds: Record<ManualProofKind, KindLabels>;
    submit: string;
    submitting: string;
    /** ফাঁকা থাকলে button-এর নিচে: কেন বন্ধ */
    submitHint: string;
    failed: string;
    help: ReactNode;
    total: string;
    totalText: string;
  };
}) {
  const router = useRouter();
  const [kind, setKind] = useState<ManualProofKind>("transactionId");
  const [value, setValue] = useState("");
  const [touched, setTouched] = useState(false);
  const [copiedRow, setCopiedRow] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [isPending, startTransition] = useTransition();

  const current = labels.kinds[kind];
  const valid = normalizeManualProof(kind, value) !== null;
  const showError = touched && value.trim() !== "" && !valid;
  const errorId = "manual-proof-error";

  const copy = async (row: { label: string; value: string }) => {
    try {
      await navigator.clipboard.writeText(row.value);
      setCopiedRow(row.label);
      window.setTimeout(() => setCopiedRow((label) => (label === row.label ? null : label)), 2000);
    } catch {
      // Clipboard বন্ধ থাকলে লেখা দেখা যায়, নিজে লিখে নিতে পারে
    }
  };

  const submit = () => {
    setTouched(true);
    if (!valid || isPending) return;
    setFailed(false);
    startTransition(async () => {
      const orderId = await mockSubmitManual(kind, value, retryOrderId ?? undefined);
      if (!orderId) {
        setFailed(true);
        return;
      }
      router.push(paymentHref.replace("{id}", orderId));
    });
  };

  const submitButton = (className?: string) => (
    <button
      type="submit"
      form="manual-form"
      disabled={value.trim() === "" || isPending}
      className={cn(filledButtonLg, className)}
    >
      {isPending && <Loader2Icon aria-hidden="true" className="size-5 motion-safe:animate-spin" />}
      {isPending ? labels.submitting : labels.submit}
    </button>
  );

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_380px] lg:items-start lg:gap-8">
      <form
        id="manual-form"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
        className="flex flex-col gap-4"
      >
        <section className={cn(purchaseCard, "p-4 md:p-5")}>
          <h2 className="flex items-center gap-2 text-lg font-bold">
            <StepNumber>{labels.stepNumbers[0]}</StepNumber>
            {labels.step1}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">{labels.step1Text}</p>
          <ul className="mt-3 flex flex-col gap-2">
            {copyRows.map((row) => (
              <li key={row.label} className="flex items-center gap-3 rounded-lg bg-muted px-3 py-2">
                <span className="min-w-0 flex-1">
                  <span className="block text-xs text-muted-foreground">{row.label}</span>
                  <span className="text-lg font-bold tracking-wide">{row.display}</span>
                </span>
                <button
                  type="button"
                  onClick={() => copy(row)}
                  className={cn(
                    "inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-md border bg-card px-3 text-sm font-semibold hover:border-primary hover:text-primary",
                    focusRing
                  )}
                >
                  {copiedRow === row.label ? (
                    <CheckIcon aria-hidden="true" className="size-4" />
                  ) : (
                    <CopyIcon aria-hidden="true" className="size-4" />
                  )}
                  {copiedRow === row.label ? labels.copied : labels.copy}
                  <span className="sr-only">: {row.label}</span>
                </button>
              </li>
            ))}
          </ul>
          <p aria-live="polite" className="sr-only">
            {copiedRow ? `${copiedRow} ${labels.copied}` : ""}
          </p>
        </section>

        <section className={cn(purchaseCard, "p-4 md:p-5")}>
          <h2 className="flex items-center gap-2 text-lg font-bold">
            <StepNumber>{labels.stepNumbers[1]}</StepNumber>
            {labels.step2}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">{labels.step2Text}</p>
          <div role="group" aria-label={labels.kindsLabel} className="mt-3 grid grid-cols-3 gap-1 rounded-lg bg-muted p-1">
            {(Object.keys(labels.kinds) as ManualProofKind[]).map((item) => (
              <button
                key={item}
                type="button"
                aria-pressed={kind === item}
                onClick={() => {
                  setKind(item);
                  setValue("");
                  setTouched(false);
                }}
                className={cn(
                  "min-h-11 rounded-md px-1 text-[13px] font-semibold leading-tight md:text-sm",
                  kind === item ? "bg-card text-primary shadow-sm" : "text-muted-foreground hover:text-foreground",
                  focusRing
                )}
              >
                {labels.kinds[item].tab}
              </button>
            ))}
          </div>
          <label htmlFor="manual-proof" className="mt-4 block text-sm font-semibold">
            {current.label}
          </label>
          <input
            id="manual-proof"
            value={value}
            onChange={(event) => setValue(event.target.value)}
            onBlur={() => setTouched(true)}
            inputMode={current.inputMode}
            autoComplete="off"
            placeholder={current.placeholder}
            aria-invalid={showError}
            aria-describedby={showError ? errorId : undefined}
            className={cn(
              "mt-1.5 h-12 w-full rounded-lg border bg-background px-3 text-base outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/30",
              showError && "border-destructive"
            )}
          />
          {showError ? (
            <p id={errorId} className="mt-1.5 text-sm font-semibold text-destructive">
              {current.error}
            </p>
          ) : (
            current.hint && <p className="mt-1.5 text-sm text-muted-foreground">{current.hint}</p>
          )}
        </section>
      </form>

      <aside className={cn(purchaseCard, "p-5 lg:sticky lg:top-24")}>
        {aside}
        {failed && (
          <p role="alert" className="mt-3 text-sm font-semibold text-destructive">
            {labels.failed}
          </p>
        )}
        <div className="mt-4 hidden lg:block">{submitButton("w-full")}</div>
        {value.trim() === "" && <p className="mt-2 hidden text-center text-[13px] text-muted-foreground lg:block">{labels.submitHint}</p>}
        <p className="mt-3 text-sm">{labels.help}</p>
      </aside>

      <MobileBar>
        <p className="min-w-0 flex-1 leading-tight">
          <span className="block text-xs text-muted-foreground">{labels.total}</span>
          <span className="text-lg font-bold">{labels.totalText}</span>
        </p>
        {submitButton("px-6")}
      </MobileBar>
    </div>
  );
}

function StepNumber({ children }: { children: ReactNode }) {
  return (
    <span
      aria-hidden="true"
      className="grid size-7 shrink-0 place-items-center rounded-full bg-primary text-sm font-bold text-primary-foreground"
    >
      {children}
    </span>
  );
}
