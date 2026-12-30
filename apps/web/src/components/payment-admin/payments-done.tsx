"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { outlineButton } from "@/components/common/buttons";
import type { PaymentQuery } from "@/lib/api/staff";
import { fetchPayments } from "./payment-actions";
import { Buyer, Facts, PaymentRows } from "./payment-list";
import type { PaymentRow } from "./payment-rows";

const CHECK_AGAIN_MS = 3_000;
/** এর পরেও না খুললে Worker-এ সমস্যা; তখন page নিজে আর চেষ্টা করে না */
const MOST_CHECKS = 20;

// G-27 পেমেন্ট হয়ে গেছে: শুধু দেখার (AP-B16–B19)
export function PaymentsDone({ query, first, more: firstMore }: { query: PaymentQuery; first: PaymentRow[]; more: boolean }) {
  const t = useTranslations("PaymentAdmin");
  const router = useRouter();
  // প্রথম পাতা server থেকে নতুন হয়ে আসতে পারে ("কোর্স চালু হচ্ছে" চলে যায়), তাই শুধু পরেরগুলো এখানে থাকে
  const [later, setLater] = useState<PaymentRow[]>([]);
  const [laterMore, setLaterMore] = useState<boolean | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [isPending, startTransition] = useTransition();
  const rows = [...first, ...later.filter(({ id }) => !first.some((row) => row.id === id))];
  const more = laterMore ?? firstMore;

  const isWaiting = first.some(({ activating }) => activating);
  useEffect(() => {
    if (!isWaiting) return;
    let checks = 0;
    const timer = setInterval(() => {
      if (++checks > MOST_CHECKS) clearInterval(timer);
      else router.refresh();
    }, CHECK_AGAIN_MS);
    return () => clearInterval(timer);
  }, [isWaiting, router]);

  const showMore = () =>
    startTransition(async () => {
      const last = rows.at(-1);
      const next = last && (await fetchPayments(query, last.id).catch(() => null));
      setFailed(!next);
      if (!next) return;
      setLater((current) => [...current, ...next.rows]);
      setLaterMore(next.more);
    });

  return (
    <>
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
            <div className="grid gap-6 @min-[760px]:grid-cols-2">
              {row.details.map((facts) => (
                <Facts key={facts[0]?.[0]} facts={facts} />
              ))}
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
