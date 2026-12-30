"use client";

import { useState, useTransition, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { ShoppingCartIcon, Trash2Icon, Undo2Icon } from "lucide-react";
import { cn } from "@/lib/utils";
import { CourseThumb, MobileBar, focusRing, purchaseCard, textLink } from "./purchase-parts";
import { filledButtonLg } from "@/components/common/buttons";
import { type CourseRef, useBuying } from "./use-buying";

export type CartLineView = CourseRef & {
  title: string;
  href: string;
  meta: string;
  /** সাইট থেকে সরানো কোর্সের ছবি নেই */
  imageUrl: string | null;
  priceText: string | null;
  /** "দাম বদলেছে, আগে ছিল ৳১,৫০০" (PU-B04) */
  changedText: string | null;
  available: boolean;
  removeLabel: string;
  removedText: string;
};

// C-01 কার্ট (PU-B02–B04): "সরাও" চাপলে সাথে সাথে সরে, উপরে "ফিরিয়ে আনো"। সব সরালে ফাঁকা কার্ট — এটাও এই
// component দেখায়, যাতে শেষটা সরানোর পরেও "ফিরিয়ে আনো" থাকে।
export function CartList({
  lines,
  summary,
  checkoutHref,
  canCheckout,
  closedText,
  howToBuy,
  labels,
}: {
  lines: CartLineView[];
  summary: { countText: string; totalText: string };
  checkoutHref: string;
  canCheckout: boolean;
  /** এখন কেনা বন্ধ থাকলে */
  closedText: string | null;
  /** "কীভাবে কিনবে? ভিডিও দেখো" (server-এ বানানো VideoButton) */
  howToBuy: ReactNode;
  labels: {
    remove: string;
    undo: string;
    unavailable: string;
    unavailableNote: string;
    summary: string;
    total: string;
    checkout: string;
    more: string;
    moreHref: string;
    emptyTitle: string;
    emptyText: string;
    browse: string;
  };
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [removed, setRemoved] = useState<CartLineView | null>(null);
  // Server থেকে নতুন তালিকা আসার আগেই লুকানো (চাপার সাথে সাথে সরে)
  const [hidden, setHidden] = useState<string[]>([]);
  const buying = useBuying();
  const problemText = useTranslations("Purchase.problems");
  const [failed, setFailed] = useState(false);
  const show = (line: CartLineView) => setHidden((list) => list.filter((slug) => slug !== line.slug));

  const remove = (line: CartLineView) => {
    setHidden((list) => [...list, line.slug]);
    setRemoved(line);
    startTransition(async () => {
      const { ok } = await buying.removeFromCart(line);
      setFailed(!ok);
      if (!ok) {
        show(line);
        setRemoved(null);
      }
      router.refresh();
    });
  };

  const undo = () => {
    if (!removed) return;
    const line = removed;
    setRemoved(null);
    startTransition(async () => {
      const { ok } = await buying.addToCart(line);
      setFailed(!ok);
      if (ok) show(line);
      else setRemoved(line);
      router.refresh();
    });
  };

  const visible = lines.filter((line) => !hidden.includes(line.slug));
  const hasUnavailable = visible.some((line) => !line.available);

  const failedNote = failed && (
    <p role="alert" className="mb-3 text-sm font-semibold text-destructive">
      {problemText("failed")}
    </p>
  );
  const undoBar = removed && (
    <p
      role="status"
      className="mb-3 flex min-h-12 items-center justify-between gap-3 rounded-[10px] bg-secondary px-4 py-2 text-sm text-secondary-foreground"
    >
      <span>{removed.removedText}</span>
      <button
        type="button"
        onClick={undo}
        disabled={isPending}
        className={cn("inline-flex min-h-11 shrink-0 items-center gap-1.5 font-bold underline underline-offset-4", focusRing)}
      >
        <Undo2Icon aria-hidden="true" className="size-4" />
        {labels.undo}
      </button>
    </p>
  );

  if (visible.length === 0) {
    return (
      <>
        {failedNote}
        {undoBar}
        <div className={cn(purchaseCard, "flex flex-col items-center gap-2 px-6 py-14 text-center")}>
          <ShoppingCartIcon aria-hidden="true" className="size-9 text-muted-foreground" />
          <h2 className="text-xl font-bold">{labels.emptyTitle}</h2>
          <p className="text-muted-foreground">{labels.emptyText}</p>
          <Link href={labels.moreHref} className={cn(filledButtonLg, "mt-3")}>
            {labels.browse}
          </Link>
        </div>
      </>
    );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_380px] lg:items-start lg:gap-8">
      <div>
        {failedNote}
        {undoBar}
        <ul aria-busy={isPending} className={cn(purchaseCard, "divide-y px-4 md:px-5")}>
          {visible.map((line, index) => (
            <li key={line.slug} className="flex gap-3 py-4 md:gap-4">
              {line.imageUrl && (
                <CourseThumb
                  src={line.imageUrl}
                  eager={index === 0}
                  className={cn("h-16 w-24 md:h-24 md:w-40", !line.available && "opacity-50")}
                />
              )}
              {/* Phone: নাম, দাম, "সরাও" নিচে নিচে (wireframe 02); md থেকে দাম ডানে (wireframe 01) */}
              <div className="grid min-w-0 flex-1 content-start gap-x-4 gap-y-1 md:grid-cols-[1fr_auto]">
                <div className="min-w-0">
                  <Link href={line.href} className={cn("text-base font-bold hover:text-primary md:text-lg", focusRing)}>
                    {line.title}
                  </Link>
                  <p className="text-[13px] text-muted-foreground md:text-sm">{line.meta}</p>
                  {line.changedText && <p className="mt-1 text-[13px] font-semibold text-primary">{line.changedText}</p>}
                  {!line.available && <p className="mt-1 text-[13px] font-semibold text-destructive">{labels.unavailable}</p>}
                </div>
                <p className={cn("text-base font-bold md:pt-1 md:text-lg", !line.available && "text-muted-foreground line-through")}>
                  {line.priceText}
                </p>
                <button
                  type="button"
                  onClick={() => remove(line)}
                  aria-label={line.removeLabel}
                  className={cn(
                    "-ml-2 inline-flex min-h-11 items-center gap-1.5 justify-self-start rounded-md px-2 text-sm font-semibold underline underline-offset-4 hover:text-primary md:col-start-1",
                    focusRing
                  )}
                >
                  <Trash2Icon aria-hidden="true" className="size-4" />
                  {labels.remove}
                </button>
              </div>
            </li>
          ))}
        </ul>
        {hasUnavailable && <p className="mt-2 text-sm text-muted-foreground">{labels.unavailableNote}</p>}
        <Link href={labels.moreHref} className={cn(textLink, "mt-4 inline-flex min-h-11 items-center text-sm")}>
          + {labels.more}
        </Link>
      </div>

      <aside className={cn(purchaseCard, "hidden p-5 lg:sticky lg:top-24 lg:block")}>
        <h2 className="text-lg font-bold">{labels.summary}</h2>
        <p className="mt-3 flex justify-between text-[15px] text-muted-foreground">
          <span>{summary.countText}</span>
          <span>{summary.totalText}</span>
        </p>
        <p className="mt-3 flex items-center justify-between border-t pt-4 text-xl font-bold">
          <span>{labels.total}</span>
          <span>{summary.totalText}</span>
        </p>
        {closedText && <p className="mt-4 text-sm font-semibold">{closedText}</p>}
        <CheckoutLink href={checkoutHref} enabled={canCheckout && !isPending} label={labels.checkout} className="mt-4 w-full" />
        <div className="mt-3">{howToBuy}</div>
      </aside>

      <div className="flex flex-col gap-3 lg:hidden">
        {closedText && <p className="rounded-[10px] bg-muted px-4 py-3 text-sm font-semibold">{closedText}</p>}
        {howToBuy}
      </div>
      <MobileBar>
        <p className="min-w-0 flex-1 leading-tight">
          <span className="block text-xs text-muted-foreground">
            {labels.total} · {summary.countText}
          </span>
          <span className="text-lg font-bold">{summary.totalText}</span>
        </p>
        <CheckoutLink href={checkoutHref} enabled={canCheckout && !isPending} label={labels.checkout} />
      </MobileBar>
    </div>
  );
}

function CheckoutLink({ href, enabled, label, className }: { href: string; enabled: boolean; label: string; className?: string }) {
  if (!enabled) {
    return (
      <button type="button" disabled className={cn(filledButtonLg, className)}>
        {label}
      </button>
    );
  }
  return (
    <Link href={href} className={cn(filledButtonLg, className)}>
      {label}
    </Link>
  );
}

