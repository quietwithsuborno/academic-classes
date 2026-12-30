"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { Loader2Icon } from "lucide-react";
import { focusRing, outlineButton } from "@/components/common/buttons";
import { defaultLocale, isLocale } from "@/i18n/config";
import type { PayNumber } from "@/lib/buying";
import { formatDigits, formatPrice } from "@/lib/format";
import { cn } from "@/lib/utils";
import { CopyRows } from "./copy-rows";
import { type BuyingProblem, fetchPayNumbers } from "./use-buying";

export type OrderToPay = {
  id: string;
  amount: number;
  /** এখনো টাকা পাঠানো যায়; না গেলে শুধু আগে দেখানো নম্বর, আর "আবার পাঠিও না" */
  canPay: boolean;
  shownNumbers: PayNumber[];
  /** দাম কবে পর্যন্ত, বা আবার টাকা না পাঠানোর কথা */
  note: string;
  /** `note`-টা সতর্ক করার জন্য */
  warns: boolean;
};

/**
 * C-03-এর ধাপ ১, আসল অর্ডারে: নম্বরটা page খোলার সময়ই আনা হয়, কারণ Admin বদলাতে পারেন, আর কোনটা দেখানো হলো API তা মনে
 * রাখে। একের বেশি নম্বর থাকলে আগে বাছাই। `onChoose`: টাকা কোন নম্বরে গেছে, টাকার তথ্যের সাথে যায়।
 */
export function PayNumbers({ order, onChoose }: { order: OrderToPay; onChoose: (numberId: string | null) => void }) {
  const { id, canPay } = order;
  const router = useRouter();
  const t = useTranslations("Purchase");
  const rawLocale = useLocale();
  const locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const [numbers, setNumbers] = useState<PayNumber[] | null>(canPay ? null : order.shownNumbers);
  const [chosenId, setChosenId] = useState<string | null>(null);
  const [problem, setProblem] = useState<BuyingProblem | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!canPay) return;
    let active = true;
    void fetchPayNumbers(id).then((answer) => {
      if (!active) return;
      if (answer.ok) {
        setNumbers(answer.data.numbers);
        setProblem(null);
        return onChoose(answer.data.numbers[0].id);
      }
      // অন্য tab-এ তথ্য দিয়ে ফেলেছে: page নিজে অর্ডারের অবস্থায় নিয়ে যায়
      if (answer.problem === "alreadySent") router.refresh();
      setProblem(answer.problem);
    });
    return () => {
      active = false;
    };
  }, [id, canPay, attempt, onChoose, router]);

  const note = (
    <p className={cn("mt-1 text-sm", order.warns ? "font-semibold text-destructive" : "text-muted-foreground")}>{order.note}</p>
  );

  if (problem) {
    return (
      <div className="mt-2 flex flex-col items-start gap-3">
        <p role="alert" className="text-sm font-semibold text-destructive">
          {t(`problems.${problem}`)}
        </p>
        <button type="button" onClick={() => setAttempt((count) => count + 1)} className={outlineButton}>
          {t("result.retry")}
        </button>
      </div>
    );
  }
  if (!numbers) {
    return (
      <p role="status" className="mt-3 flex min-h-32 items-center justify-center gap-2 text-sm text-muted-foreground">
        <Loader2Icon aria-hidden="true" className="size-5 motion-safe:animate-spin" />
        {t("manual.loading")}
      </p>
    );
  }

  // টাকা পাঠানোর আগে প্রথমটা বাছা থাকে; পাঠিয়ে ফেলার পরে আন্দাজ না করে জিজ্ঞেস করা হয়
  const chosen = numbers.find((number) => number.id === chosenId) ?? (canPay || numbers.length === 1 ? numbers[0] : undefined);
  const provider = (number: PayNumber) => t(`providers.${number.provider}`);
  const choice = canPay ? t("manual.whichProvider") : t("manual.whichSent");

  return (
    <>
      {note}
      {numbers.length > 1 && (
        <fieldset className="mt-3">
          <legend className="mb-2 text-sm font-semibold">{choice}</legend>
          <div className="flex flex-wrap gap-2">
            {numbers.map((number) => (
              <button
                key={number.id}
                type="button"
                aria-pressed={number === chosen}
                onClick={() => {
                  setChosenId(number.id);
                  onChoose(number.id);
                }}
                className={cn(
                  "min-h-11 rounded-full border-[1.5px] px-4 text-[15px] font-semibold transition-colors motion-reduce:transition-none",
                  number === chosen ? "border-primary bg-secondary text-secondary-foreground" : "border-input hover:border-primary/60",
                  focusRing
                )}
              >
                {provider(number)}
              </button>
            ))}
          </div>
        </fieldset>
      )}
      {chosen && canPay && (
        <p className="mt-3 text-[15px] font-semibold">{t(`manual.${chosen.kind}`, { provider: provider(chosen) })}</p>
      )}
      {chosen && (
        <CopyRows
          rows={[
            {
              label: canPay ? t("manual.number") : t("manual.sentTo"),
              display: formatDigits(chosen.number, locale),
              value: chosen.number,
            },
            ...(canPay
              ? [{ label: t("manual.amount"), display: formatPrice(order.amount, locale), value: String(order.amount) }]
              : []),
          ]}
          labels={{ copy: t("manual.copy"), copied: t("manual.copied") }}
        />
      )}
    </>
  );
}
