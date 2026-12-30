"use client";

import { useState, useTransition } from "react";
import { CheckIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { outlineButton } from "@/components/common/buttons";
import { EmptyNote } from "@/components/common/empty-state";
import { fetchAttempts } from "./payment-actions";
import { type Decision, PaymentCheckForm } from "./payment-check-form";
import { Buyer, PaymentRows } from "./payment-list";
import type { AttemptPage } from "./payment-rows";
import { PaymentTabs } from "./payment-tabs";

type News = { text: string; more?: string };

// G-26 যাচাই করতে হবে। একটা যাচাই হলে সেটা যায়, কী হলো তা উপরে লেখা আসে, আর পরেরটা নিজে খোলে (AP-B13)।
export function PaymentChecks({ first }: { first: AttemptPage }) {
  const t = useTranslations("PaymentAdmin");
  const [{ rows, more, waiting, numbers }, setPage] = useState(first);
  const [openId, setOpenId] = useState<string | null>(null);
  const [news, setNews] = useState<News | null>(null);
  const [failed, setFailed] = useState(false);
  const [isPending, startTransition] = useTransition();

  const showMore = () =>
    startTransition(async () => {
      const next = await fetchAttempts(rows.at(-1)?.id).catch(() => null);
      setFailed(!next);
      if (next) setPage((page) => ({ ...next, rows: [...page.rows, ...next.rows] }));
    });

  const nextOf = (id: string) => {
    const at = rows.findIndex((row) => row.id === id);
    return (rows[at + 1] ?? rows[at - 1])?.id ?? null;
  };
  /** চোখ আর keyboard দুটোই পরেরটায় */
  const goTo = (id: string | null) => {
    setOpenId(id);
    if (id) requestAnimationFrame(() => document.getElementById(`payment-${id}`)?.focus());
  };
  const remove = (id: string) => {
    goTo(nextOf(id));
    setPage((page) => ({ ...page, waiting: Math.max(0, page.waiting - 1), rows: page.rows.filter((row) => row.id !== id) }));
    // এখানকার সব শেষ, কিন্তু আরও আছে
    if (rows.length === 1 && more)
      startTransition(async () => {
        const next = await fetchAttempts().catch(() => null);
        setFailed(!next);
        if (next) setPage(next);
      });
  };

  const decided = (id: string, name: string, decision: Decision) => {
    setNews({ text: t(`result.${decision}`, { name }), more: decision === "settled" ? t("result.settledMore") : undefined });
    remove(id);
  };
  /** আরেকজন আগে চেপেছেন, নাকি অন্য কিছু বদলেছে: নতুন তালিকাই বলে */
  const changed = async (id: string) => {
    const now = await fetchAttempts().catch(() => null);
    const isStillThere = now?.rows.some((row) => row.id === id) ?? false;
    setNews({ text: t(isStillThere ? "result.changed" : "result.taken") });
    if (!isStillThere) goTo(nextOf(id));
    if (now) setPage(now);
    else remove(id);
  };

  return (
    <>
      <PaymentTabs current="toCheck" waiting={waiting} />
      <div role="status" className="empty:hidden">
        {news && (
          <p className="flex items-start gap-2.5 rounded-[10px] bg-muted px-3.5 py-3 text-[15px]">
            <CheckIcon aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
            <span>
              <b>{news.text}</b> {news.more}
            </span>
          </p>
        )}
      </div>
      {rows.length === 0 && !more ? (
        <EmptyNote>{t("emptyCheck")}</EmptyNote>
      ) : (
        <PaymentRows
          label={t("toCheck")}
          columns={[t("col.student"), t("col.course"), t("col.price"), t("col.given"), t("col.sentAt")]}
          grid="[--columns:minmax(0,17fr)_minmax(0,27fr)_minmax(0,10fr)_minmax(0,20fr)_minmax(0,26fr)_24px]"
          openId={openId}
          onOpen={setOpenId}
          rows={rows.map((row) => ({
            id: row.id,
            cells: [
              <Buyer key="who" name={row.name} orderNumber={row.orderNumber} />,
              row.courses.map(({ title }) => title).join(", "),
              <b key="price">{row.price}</b>,
              row.given,
              <span key="when">
                {row.sentAt}
                <br />
                <span className="text-sm text-muted-foreground">{row.ago}</span>
              </span>,
            ],
            details: (
              // নতুন তথ্য এলে ঘরগুলোও নতুন করে শুরু
              <PaymentCheckForm
                key={`${row.id}-${row.ownsAll}`}
                row={row}
                numbers={numbers}
                onDecided={(decision) => decided(row.id, row.name, decision)}
                onChanged={() => void changed(row.id)}
              />
            ),
          }))}
        />
      )}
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
