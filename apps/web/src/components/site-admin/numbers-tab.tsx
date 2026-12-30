"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Dialog } from "radix-ui";
import { filledButton, outlineButton } from "@/components/common/buttons";
import { problemOf } from "@/components/payment-admin/payment-check-form";
import { showQbToast } from "@/components/question-bank/qb-toast";
import { QbSelect } from "@/components/qb-papers/qb-paper-fields";
import { StaffCard } from "@/components/staff/staff-card";
import { StaffConfirm } from "@/components/staff/staff-confirm";
import { StaffTextField } from "@/components/staff/staff-field";
import { api } from "@/lib/api/client";
import { answerTime, ask } from "@/lib/api/staff-call";
import type { PaymentNumber, PaymentProvider } from "@/lib/api/staff-types";
import { PressKeys } from "@/lib/press-keys";

const providers: PaymentProvider[] = ["bkash", "nagad", "rocket"];
type Kind = PaymentNumber["kind"];
type NewNumber = { number: string; kind: Kind } | null;

const digitsOf = (text: string) =>
  text
    .replace(/[০-৯]/g, (digit) => String("০১২৩৪৫৬৭৮৯".indexOf(digit)))
    .replace(/[\s-]/g, "")
    .replace(/^\+?88(?=01)/, "");

// G-25 "পেমেন্ট নম্বর" (শুধু Super Admin)। এটা টাকার নম্বর, তাই অন্য ট্যাবের মতো খসড়া নেই: পুরোনো আর নতুন পাশাপাশি দেখিয়ে
// একবার জিজ্ঞেস, তারপর সাথে সাথে চালু।
export function NumbersTab({ first }: { first: PaymentNumber[] }) {
  const t = useTranslations("SiteAdmin.numbers");
  const tp = useTranslations("PaymentAdmin");
  const [numbers, setNumbers] = useState(first);
  const [changing, setChanging] = useState<PaymentProvider | null>(null);
  const current = (provider: PaymentProvider) => numbers.find((number) => number.provider === provider) ?? null;
  return (
    <StaffCard title={t("title")} hint={t("hint")}>
      {numbers.length === 0 && (
        <p role="status" className="rounded-[10px] border-[1.5px] border-foreground px-3.5 py-3 text-[15px] font-semibold">
          {t("allEmpty")}
        </p>
      )}
      <ul className="flex flex-col">
        {providers.map((provider) => {
          const number = current(provider);
          return (
            <li key={provider} className="flex flex-wrap items-center justify-between gap-3 border-t py-3 first:border-t-0">
              <div className="min-w-0">
                <h3 className="text-base font-bold">{tp(`providers.${provider}`)}</h3>
                <p className="text-[15px] text-muted-foreground">
                  {number ? (
                    <>
                      <span className="font-semibold text-foreground">{number.number}</span> · {t(`kinds.${number.kind}`)}
                    </>
                  ) : (
                    t("none")
                  )}
                </p>
              </div>
              <button
                type="button"
                aria-label={`${tp(`providers.${provider}`)}: ${t(number ? "change" : "add")}`}
                onClick={() => setChanging(provider)}
                className={outlineButton}
              >
                {t(number ? "change" : "add")}
              </button>
            </li>
          );
        })}
      </ul>
      {changing && (
        <ChangeNumber
          key={changing}
          provider={changing}
          current={current(changing)}
          onChanged={(next) => {
            setNumbers(next);
            showQbToast(t("saved", { provider: tp(`providers.${changing}`) }));
          }}
          onClose={() => setChanging(null)}
        />
      )}
    </StaffCard>
  );
}

function ChangeNumber({
  provider,
  current,
  onChanged,
  onClose,
}: {
  provider: PaymentProvider;
  current: PaymentNumber | null;
  onChanged: (numbers: PaymentNumber[]) => void;
  onClose: () => void;
}) {
  const t = useTranslations("SiteAdmin.numbers");
  const tp = useTranslations("PaymentAdmin");
  const ta = useTranslations("Admin");
  const [text, setText] = useState(current?.number ?? "");
  const [kind, setKind] = useState<Kind>(current?.kind ?? "sendMoney");
  const [error, setError] = useState<string | null>(null);
  /** ঘর পূরণ শেষ, এখন শেষবার মেলানো */
  const [asked, setAsked] = useState<{ to: NewNumber } | null>(null);
  const [keys] = useState(() => new PressKeys());
  const name = tp(`providers.${provider}`);
  const shown = (number: NewNumber) => (number ? `${number.number} · ${t(`kinds.${number.kind}`)}` : t("nothing"));

  const goOn = () => {
    const number = digitsOf(text);
    const isValid = !number || (provider === "rocket" ? /^01[3-9]\d{8,9}$/ : /^01[3-9]\d{8}$/).test(number);
    if (!isValid) return setError(t(provider === "rocket" ? "badRocket" : "badNumber"));
    const to = number ? { number, kind } : null;
    if (to?.number === current?.number && (!to || to.kind === current?.kind)) return setError(t("same"));
    setAsked({ to });
  };
  const change = async (to: NewNumber): Promise<string | null> => {
    const body = { from: current?.id ?? null, to };
    const answer = await ask(
      api.PUT("/api/v1/staff/payment-numbers/{provider}", {
        params: { path: { provider }, header: { "Idempotency-Key": keys.for(body) } },
        body,
        signal: answerTime(),
      }),
    );
    if (answer.ok) {
      onChanged(answer.data.numbers);
      return null;
    }
    return answer.code === "VERSION_CONFLICT" ? t("conflict") : tp(`errors.${problemOf(answer)}`);
  };

  if (asked)
    return (
      <StaffConfirm
        title={t("askTitle", { provider: name })}
        confirmLabel={t("confirm")}
        cancelLabel={ta("cancel")}
        onConfirm={() => change(asked.to)}
        onClose={onClose}
      >
        <dl className="grid gap-3 sm:grid-cols-2">
          {(
            [
              [t("old"), current],
              [t("new"), asked.to],
            ] as const
          ).map(([label, number]) => (
            <div key={label} className="rounded-[10px] border px-3.5 py-3">
              <dt className="text-sm text-muted-foreground">{label}</dt>
              <dd className="text-base font-bold wrap-anywhere">{shown(number)}</dd>
            </div>
          ))}
        </dl>
        <p>{asked.to ? t("askText") : t("askTextNone", { provider: name })}</p>
      </StaffConfirm>
    );
  return (
    <Dialog.Root open onOpenChange={(open) => !open && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/50" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed top-1/2 left-1/2 z-50 w-[calc(100%-32px)] max-w-[480px] -translate-1/2 rounded-2xl border bg-card p-5 text-card-foreground outline-none md:p-6"
        >
          <form
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              goOn();
            }}
          >
            <Dialog.Title className="text-lg font-bold">{t("number", { provider: name })}</Dialog.Title>
            <StaffTextField
              label={t("number", { provider: name })}
              value={text}
              onChange={(value) => {
                setText(value);
                setError(null);
              }}
              inputMode="numeric"
              hint={current ? t("numberHint") : null}
              error={error}
            />
            <QbSelect
              label={t("kind")}
              value={kind}
              onChange={(value) => {
                setKind(value === "payment" ? "payment" : "sendMoney");
                setError(null);
              }}
              options={(["sendMoney", "payment"] as const).map((value) => ({ value, label: t(`kinds.${value}`) }))}
            />
            <div className="flex flex-wrap justify-end gap-2.5">
              <Dialog.Close className={outlineButton}>{ta("cancel")}</Dialog.Close>
              <button type="submit" className={filledButton}>
                {t("next")}
              </button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
