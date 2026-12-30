"use client";

import { useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Loader2Icon } from "lucide-react";
import { normalizeManualProof } from "@/lib/payment-validation";
import type { ManualProofKind } from "@/lib/types";
import { cn } from "@/lib/utils";
import { MobileBar, focusRing, purchaseCard } from "./purchase-parts";
import { filledButtonLg } from "@/components/common/buttons";
import { type CopyRow, CopyRows } from "./copy-rows";
import { type OrderToPay, PayNumbers } from "./pay-numbers";
import { useBuying } from "./use-buying";

type KindLabels = { tab: string; label: string; placeholder: string; hint: string; error: string; inputMode: "text" | "numeric" | "tel" };

// C-03 ম্যানুয়াল পেমেন্ট (PU-B08–B10): ধাপ ১ নম্বর আর টাকা "কপি" করে পাঠানো, ধাপ ২ তিনটার যেকোনো একটা তথ্য।
// ফাঁকা থাকলে "জমা দাও" বন্ধ; ভুল হলে ঘরের নিচে লাল লেখা (ঘর ছাড়লে বা জমা চাপলে)। বাংলা/English অঙ্ক দুটোই চলে।
export function ManualForm({
  order,
  copyRows,
  retryOrderId,
  paymentHref,
  aside,
  labels,
}: {
  /** আসল অর্ডার; demo-তে null, তখন `copyRows` আর `retryOrderId` */
  order: OrderToPay | null;
  copyRows: CopyRow[];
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
  const [numberId, setNumberId] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const buying = useBuying();
  const problemText = useTranslations("Purchase.problems");
  const [isPending, startTransition] = useTransition();

  const current = labels.kinds[kind];
  const valid = normalizeManualProof(kind, value) !== null;
  const showError = touched && value.trim() !== "" && !valid;
  const errorId = "manual-proof-error";

  const submit = () => {
    setTouched(true);
    if (!valid || isPending) return;
    setFailed(null);
    startTransition(async () => {
      const answer = await buying.sendProof(order?.id ?? retryOrderId, { kind, value, numberId });
      if (!answer.ok) return setFailed(answer.problem === "failed" ? labels.failed : problemText(answer.problem));
      router.push(paymentHref.replace("{id}", answer.data));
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
          {order ? (
            <PayNumbers order={order} onChoose={setNumberId} />
          ) : (
            <>
              <p className="mt-1 text-sm text-muted-foreground">{labels.step1Text}</p>
              <CopyRows rows={copyRows} labels={labels} />
            </>
          )}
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
            {failed}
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
