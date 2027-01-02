"use client";

import { useEffect, useState, useTransition } from "react";
import { InfoIcon, TriangleAlertIcon } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { filledButton, outlineButton } from "@/components/common/buttons";
import { qbInputClass, QbSelect } from "@/components/qb-papers/qb-paper-fields";
import { StaffConfirm } from "@/components/staff/staff-confirm";
import { StaffTextField } from "@/components/staff/staff-field";
import { defaultLocale, isLocale } from "@/i18n/config";
import { api } from "@/lib/api/client";
import { type Answered, answerTime, ask, type StaffErrorCode } from "@/lib/api/staff-call";
import { formatPrice } from "@/lib/format";
import { doubtsOf, isAhead, outcomeOf, type PaymentOutcome, readMoment, readTaka } from "@/lib/payment-check";
import { PressKeys } from "@/lib/press-keys";
import { formatRecentMoment } from "@/lib/schedule-format";
import { cn } from "@/lib/utils";
import { Facts } from "./payment-list";
import type { AttemptRow, NumberOption } from "./payment-rows";
import { RejectDialog } from "./reject-dialog";

export type Decision = PaymentOutcome | "rejected";

/** কেন হলো না; `problem` null হলে তালিকাই বদলেছে */
export function problemOf(answer: Answered<unknown> & { ok: false }): "offline" | "loggedOut" | "forbidden" | "failed" {
  if (!answer.reached) return "offline";
  const codes: Partial<Record<StaffErrorCode, "loggedOut" | "forbidden">> = {
    UNAUTHENTICATED: "loggedOut",
    SESSION_REVOKED: "loggedOut",
    FORBIDDEN: "forbidden",
  };
  return (answer.code && codes[answer.code]) || "failed";
}

type IdUse = { id: string; usedBy: string | null };

/** লেখা থামলে দেখা হয় ID-টা আগে ব্যবহার হয়েছে কি না। উত্তর না এলে কিছু বলা হয় না; API নিজেও আটকায়। */
function useIdUse(provider: NumberOption["provider"] | undefined, id: string): IdUse | null {
  const [use, setUse] = useState<(IdUse & { provider: string }) | null>(null);
  useEffect(() => {
    if (!provider || !id) return;
    let stopped = false;
    const timer = setTimeout(() => {
      void ask(api.GET("/api/v1/staff/transaction-ids", { params: { query: { provider, id } }, signal: answerTime() })).then((answer) => {
        if (answer.ok && !stopped) setUse({ provider, id, usedBy: answer.data.usedBy });
      });
    }, 400);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [provider, id]);
  return use && use.id === id && use.provider === provider ? use : null;
}

/** G-26-এর খোলা সারি (AP-B04–B12): বাঁয়ে শিক্ষার্থীর দেওয়া তথ্য, ডানে provider-এর app-এ যা দেখা যাচ্ছে */
export function PaymentCheckForm({
  row,
  numbers,
  onDecided,
  onChanged,
}: {
  row: AttemptRow;
  numbers: NumberOption[];
  onDecided: (decision: Decision) => void;
  /** আরেকজন আগে যাচাই করেছেন, বা শিক্ষার্থীর কোর্স এর মাঝে বদলেছে */
  onChanged: () => void;
}) {
  const t = useTranslations("PaymentAdmin");
  const rawLocale = useLocale();
  const locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const price = (taka: number) => formatPrice(taka, locale);

  const [amount, setAmount] = useState(() => row.price.replace("৳ ", ""));
  const [transactionId, setTransactionId] = useState(row.transactionId);
  const [numberId, setNumberId] = useState(row.numberId);
  const [date, setDate] = useState(row.sentOn);
  const [time, setTime] = useState("");
  const [takenId, setTakenId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState(false);
  const [doubting, setDoubting] = useState(false);
  const [keys] = useState(() => new PressKeys());
  const [isPending, startTransition] = useTransition();

  const id = transactionId.trim();
  const number = numbers.find(({ value }) => value === numberId);
  const use = useIdUse(number?.provider, id);
  const taka = readTaka(amount);
  const receivedAt = readMoment(date, time);
  const isUsed = Boolean(use?.usedBy) || (id !== "" && takenId === id);
  const outcome = taka === null ? null : outcomeOf(taka, row);
  const [isFuture, setIsFuture] = useState(false);

  const facts = (
    <div className="flex min-w-0 flex-[1_1_280px] flex-col gap-4 text-[15px]">
      <ul className="flex flex-col gap-3">
        {row.courses.map((course) => (
          <li key={course.id} className="flex flex-wrap justify-between gap-x-3">
            <span>{course.title}</span>
            <span>{course.price}</span>
            {course.warning && (
              <span className="mt-1 flex w-full items-start gap-2 text-sm font-semibold">
                <TriangleAlertIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
                <span className="min-w-0">{course.warning}</span>
              </span>
            )}
          </li>
        ))}
      </ul>
      <p className="flex flex-wrap items-center justify-between gap-3 border-t pt-3">
        <b>{t("col.price")}</b>
        <span className="text-2xl leading-tight font-bold">{row.price}</span>
      </p>
      <Facts
        facts={[
          [t(row.isOwn ? "check.youGave" : "check.gave"), row.gave],
          [t(row.isOwn ? "check.youSentTo" : "check.sentTo"), row.sentTo],
        ]}
      />
    </div>
  );
  if (row.isOwn)
    return (
      <div className="flex flex-wrap gap-x-8 gap-y-6">
        {facts}
        <div className="min-w-0 flex-[999_1_460px]">
          <Note strong>{t("check.own")}</Note>
        </div>
      </div>
    );

  const settle = (answer: Answered<unknown>, decision: Decision): string | null => {
    if (answer.ok) {
      onDecided(decision);
      return null;
    }
    if (answer.code === "STATE_CHANGED" || answer.code === "NOT_FOUND") {
      onChanged();
      return null;
    }
    if (answer.code === "TRANSACTION_ID_TAKEN") {
      setTakenId(id);
      return null;
    }
    return t(`errors.${problemOf(answer)}`);
  };

  const doubts = taka !== null && receivedAt ? doubtsOf({ taka, receivedAt }, row) : null;
  const send = async () => {
    if (taka === null || !outcome || !receivedAt) return null;
    const body = { numberId, amountTaka: taka, transactionId: id, receivedAt, outcome };
    const answer = await ask(
      api.POST("/api/v1/staff/payment-attempts/{id}/confirm", {
        params: { path: { id: row.id }, header: { "Idempotency-Key": keys.for(body) } },
        body,
        signal: answerTime(),
      }),
    );
    return settle(answer, outcome);
  };
  const confirm = () => {
    if (!receivedAt || !doubts) return;
    if (isAhead(receivedAt)) return setIsFuture(true);
    setError(null);
    if (doubts.isBefore || doubts.extraTaka > 0) return setDoubting(true);
    startTransition(async () => setError(await send()));
  };
  const reject = async (reason: string) => {
    const body = { reason };
    const answer = await ask(
      api.POST("/api/v1/staff/payment-attempts/{id}/reject", {
        params: { path: { id: row.id }, header: { "Idempotency-Key": keys.for(body) } },
        body,
        signal: answerTime(),
      }),
    );
    return settle(answer, "rejected");
  };

  const label =
    outcome === "underpaid"
      ? t("check.confirmLess")
      : outcome === "alreadyOwned"
        ? t("check.confirmOwned")
        : taka === null
          ? t("check.confirmEmpty")
          : t("check.confirm", { taka: price(taka) });

  return (
    <div className="flex flex-wrap gap-x-8 gap-y-6">
      {facts}
      <form
        className="flex min-w-0 flex-[999_1_460px] flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          confirm();
        }}
      >
        <h2 className="text-[19px] leading-snug font-bold">{t("check.heading")}</h2>
        <div className="grid items-start gap-3.5 md:grid-cols-2">
          <StaffTextField
            label={t("check.amount")}
            value={amount}
            onChange={setAmount}
            inputMode="numeric"
            error={amount.trim() && taka === null ? t("check.amountError") : null}
          />
          <StaffTextField
            label={t("check.transactionId")}
            value={transactionId}
            onChange={setTransactionId}
            error={isUsed ? (use?.usedBy ? t("check.idUsed", { order: use.usedBy }) : t("check.idUsedSomewhere")) : null}
            hint={!id ? t("check.idMissing") : use ? t("check.idNew") : null}
          />
          <QbSelect
            label={t("check.receivingNumber")}
            value={numberId}
            onChange={setNumberId}
            options={[...(numberId ? [] : [{ value: "", label: t("check.choose") }]), ...numbers]}
          />
          <fieldset className="flex min-w-0 flex-col gap-1.5 text-sm font-semibold">
            <legend className="mb-1.5">{t("check.receivedAt")}</legend>
            <span className="flex gap-2">
              <input
                type="date"
                value={date}
                aria-label={t("check.date")}
                onChange={(event) => {
                  setDate(event.target.value);
                  setIsFuture(false);
                }}
                className={cn(qbInputClass, "flex-[3] font-normal")}
              />
              <input
                type="time"
                value={time}
                aria-label={t("check.time")}
                onChange={(event) => {
                  setTime(event.target.value);
                  setIsFuture(false);
                }}
                className={cn(qbInputClass, "flex-[2] font-normal")}
              />
            </span>
            {isFuture && <span className="font-medium text-destructive">{t("check.future")}</span>}
          </fieldset>
        </div>
        {taka !== null && outcome && (
          <Note strong={outcome !== "settled"}>
            {outcome === "underpaid" ? (
              <>
                <b>{t("check.tooLittle", { taka: price(row.totalTaka - taka) })}</b>{" "}
                {t("check.tooLittleMore", { came: price(taka), taka: price(row.totalTaka - taka) })}
              </>
            ) : outcome === "alreadyOwned" ? (
              <>
                <b>{t("check.owned")}</b> {t("check.ownedMore")}
              </>
            ) : taka > row.totalTaka ? (
              <b>{t("check.tooMuch", { taka: price(taka - row.totalTaka) })}</b>
            ) : (
              <>
                <b>{t("check.opens")}</b> {t("check.opensMore")}
              </>
            )}
          </Note>
        )}
        {error && (
          <p role="alert" className="text-[15px] font-medium text-destructive">
            {error}
          </p>
        )}
        <div className="flex flex-wrap justify-between gap-3">
          <button type="button" disabled={isPending} onClick={() => setRejecting(true)} className={outlineButton}>
            {t("check.notFound")}
          </button>
          <button
            type="submit"
            disabled={isPending || taka === null || !id || !number || !receivedAt || isUsed}
            className={cn(filledButton, "py-2 whitespace-normal")}
          >
            {label}
          </button>
        </div>
      </form>
      {doubting && taka !== null && receivedAt && doubts && (
        <StaffConfirm
          title={t("doubt.title")}
          confirmLabel={t(outcome === "settled" ? "doubt.open" : "doubt.tell")}
          cancelLabel={t("doubt.fix")}
          onConfirm={send}
          onClose={() => setDoubting(false)}
        >
          {doubts.isBefore && (
            <p>
              {t("doubt.before", {
                ordered: formatRecentMoment(row.orderedAt, locale),
                came: formatRecentMoment(receivedAt, locale),
              })}
            </p>
          )}
          {doubts.extraTaka > 0 && (
            <p>{t("doubt.extra", { price: row.price, came: price(taka), taka: price(doubts.extraTaka) })}</p>
          )}
        </StaffConfirm>
      )}
      {rejecting && <RejectDialog row={row} onReject={reject} onClose={() => setRejecting(false)} />}
    </div>
  );
}

/** চাপার আগে যা হবে, বা যা করা যায় না */
export function Note({ strong = false, children }: { strong?: boolean; children: React.ReactNode }) {
  return (
    <div className={cn("flex items-start gap-2.5 rounded-lg px-3.5 py-3 text-[15px]", strong ? "border-[1.5px] border-foreground bg-card" : "bg-muted")}>
      <InfoIcon aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
      <p className="min-w-0">{children}</p>
    </div>
  );
}
