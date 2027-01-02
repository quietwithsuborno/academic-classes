"use client";

import { useEffect, useEffectEvent, useRef, useState, useTransition } from "react";
import { flushSync } from "react-dom";
import { useRouter } from "next/navigation";
import { CheckIcon, InfoIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { outlineButton } from "@/components/common/buttons";
import type { PaymentQuery } from "@/lib/api/staff";
import { fetchPayments } from "./payment-actions";
import { type Corrected, PaymentCorrection } from "./payment-correction";
import { Buyer, Facts, PaymentRows } from "./payment-list";
import type { PaymentRow } from "./payment-rows";

const CHECK_AGAIN_MS = 3_000;
/** এর পরেও না খুললে Worker-এ সমস্যা; তখন page নিজে আর চেষ্টা করে না */
const MOST_CHECKS = 20;

// G-27 পেমেন্ট হয়ে গেছে (AP-B16–B19), আর ভুল হলে খোলা সারিতেই ঠিক করা (PC-B01–B18)
export function PaymentsDone({ query, first, more: firstMore }: { query: PaymentQuery; first: PaymentRow[]; more: boolean }) {
  const t = useTranslations("PaymentAdmin");
  const router = useRouter();
  // প্রথম পাতা server থেকে নতুন হয়ে আসতে পারে ("কোর্স চালু হচ্ছে" চলে যায়), তাই শুধু পরেরগুলো এখানে থাকে
  const [later, setLater] = useState<PaymentRow[]>([]);
  const [laterMore, setLaterMore] = useState<boolean | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [news, setNews] = useState<Corrected | "changed" | null>(null);
  const newsRef = useRef<HTMLDivElement>(null);
  const [isPending, startTransition] = useTransition();
  const rows = [...first, ...later.filter(({ id }) => !first.some((row) => row.id === id))];
  const more = laterMore ?? firstMore;

  /** পরের পাতাগুলো নতুন করে; আনা না গেলে null */
  const fetchLater = async () => {
    const fresh: PaymentRow[] = [];
    let hasMore = true;
    while (hasMore && fresh.length < later.length) {
      const next = await fetchPayments(query, fresh.at(-1)?.id ?? first.at(-1)?.id ?? "").catch(() => null);
      if (!next) return null;
      fresh.push(...next.rows);
      hasMore = next.more;
    }
    return { rows: fresh, more: hasMore };
  };
  const look = useEffectEvent(async () => {
    router.refresh();
    if (!later.some(({ activating }) => activating)) return;
    const fresh = await fetchLater();
    // এর মাঝে "আরও দেখুন" চাপলে যা এসেছে তা থাকে
    if (fresh) setLater((current) => current.map((row) => fresh.rows.find(({ id }) => id === row.id) ?? row));
  });
  const isWaiting = rows.some(({ activating }) => activating);
  useEffect(() => {
    if (!isWaiting) return;
    let checks = 0;
    const timer = setInterval(() => {
      if (++checks > MOST_CHECKS) clearInterval(timer);
      else void look();
    }, CHECK_AGAIN_MS);
    return () => clearInterval(timer);
  }, [isWaiting]);

  const showMore = () =>
    startTransition(async () => {
      const last = rows.at(-1);
      const next = last && (await fetchPayments(query, last.id).catch(() => null));
      setFailed(!next);
      if (!next) return;
      setLater((current) => [...current, ...next.rows]);
      setLaterMore(next.more);
    });

  /** ঠিক হলো, বা এর মাঝে অন্য কেউ বদলেছেন: কী হলো তা উপরে, আর তালিকা নতুন করে */
  const finish = (what: Corrected | "changed") => {
    flushSync(() => {
      setNews(what);
      setOpenId(null);
    });
    newsRef.current?.focus();
    router.refresh();
    if (later.length === 0) return;
    startTransition(async () => {
      const fresh = await fetchLater();
      setFailed(!fresh);
      if (!fresh) return;
      setLater(fresh.rows);
      setLaterMore(fresh.more);
    });
  };

  return (
    <>
      <div ref={newsRef} role="status" tabIndex={-1} className="scroll-mt-28 outline-none empty:hidden">
        {news && (
          <p className="flex items-start gap-2.5 clay border bg-card px-4 py-3.5 text-[15px]">
            {news === "changed" ? (
              <InfoIcon aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
            ) : (
              <CheckIcon aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-success" />
            )}
            <span className="min-w-0">
              {news === "changed" ? (
                t("fix.changed")
              ) : (
                <>
                  <b>{news.title}</b> {news.more}
                </>
              )}
            </span>
          </p>
        )}
      </div>
      <PaymentRows
        label={t("doneList")}
        columns={[t("col.student"), t("col.course"), t("col.received"), t("col.via"), t("col.checkedAt")]}
        grid="[--columns:minmax(0,16fr)_minmax(0,25fr)_minmax(0,24fr)_minmax(0,9fr)_minmax(0,26fr)_24px]"
        openId={openId}
        onOpen={setOpenId}
        rows={rows.map((row) => ({
          id: row.id,
          cells: [
            <Buyer key="who" name={row.name} orderNumber={row.orderNumber} />,
            row.courses,
            <span key="received" className="flex flex-col items-start gap-1">
              <b>{row.received}</b>
              {row.mark && <span className="rounded-full border-[1.5px] border-muted-foreground px-2.5 py-0.5 text-[13px] font-semibold">{row.mark}</span>}
            </span>,
            row.provider,
            row.checkedAt,
          ],
          details: (
            <div className="flex flex-col gap-5">
              <div className="grid gap-6 @min-[760px]:grid-cols-2">
                {row.details.map((facts) => (
                  <Facts key={facts[0]?.[0]} facts={facts} />
                ))}
              </div>
              <PaymentCorrection
                key={`${row.canCorrect}-${row.fromOrder}`}
                row={row}
                onDone={finish}
                onChanged={() => finish("changed")}
              />
            </div>
          ),
        }))}
      />
      {failed && (
        <p role="alert" className="text-sm font-medium text-destructive">
          {t("moreFailed")}
        </p>
      )}
      {more && (
        <button type="button" disabled={isPending} onClick={showMore} className={outlineButton}>
          {t("more")}
        </button>
      )}
    </>
  );
}
