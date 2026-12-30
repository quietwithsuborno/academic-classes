"use client";

import { useId, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { BellIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { filledButton } from "@/components/common/buttons";
import { NotificationIcon, useOpenNotification } from "./notification-item";
import type { NotificationRow } from "./notification-rows";
import { useMarkRead } from "./use-mark-read";

export type NotificationBellLabels = {
  /** "নোটিফিকেশন, ৩টি নতুন" */
  bell: string;
  title: string;
  markAll: string;
  all: string;
  empty: string;
  unread: string;
  urgent: string;
  joinClass: string;
};

/**
 * উপরের বারের ঘণ্টা (D-13, wireframe 17): লাল সংখ্যা = না-পড়া। চাপলে সবসময় পুরো তালিকার page।
 * Desktop-এ (lg) mouse রাখলে বা keyboard-এ focus এলে ছোট তালিকা: না-পড়া আগে, তারপর শেষের কয়টা পড়া,
 * নিচে "সব নোটিফিকেশন →"। Mobile/tablet-এ ছোট তালিকা নেই (tap = page), তাই CSS-এ শুধু `lg:`-এ দেখায়।
 */
export function NotificationBell({
  href,
  countText,
  rows,
  labels,
}: {
  href: string;
  countText: string | null;
  rows: NotificationRow[];
  labels: NotificationBellLabels;
}) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const [isPending, startTransition] = useTransition();
  const markRead = useMarkRead();
  const close = () => setOpen(false);
  const { open: openRow } = useOpenNotification(close);
  const hasUnread = rows.some((row) => row.unread);

  return (
    <div
      ref={rootRef}
      className="relative"
      onPointerEnter={(event) => event.pointerType === "mouse" && setOpen(true)}
      onPointerLeave={(event) => event.pointerType === "mouse" && close()}
      onFocus={() => setOpen(true)}
      onBlur={(event) => {
        if (!rootRef.current?.contains(event.relatedTarget as Node | null)) close();
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape" && open) {
          close();
          rootRef.current?.querySelector<HTMLAnchorElement>("a")?.focus();
        }
      }}
    >
      <Link
        href={href}
        aria-label={labels.bell}
        onClick={close}
        className="group relative flex size-11 shrink-0 items-center justify-center rounded-full bg-accent transition-colors hover:bg-secondary hover:text-secondary-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      >
        <BellIcon aria-hidden="true" className="size-[22px] origin-top motion-safe:group-hover:animate-ring" />
        {countText && (
          <span
            aria-hidden="true"
            className="absolute -top-1.5 -right-1.5 motion-safe:animate-pop flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-xs font-bold text-primary-foreground"
          >
            {countText}
          </span>
        )}
      </Link>

      {/* ঘণ্টা আর তালিকার মাঝের ফাঁকে mouse গেলেও খোলা থাকে (pt-2) */}
      <div
        id={panelId}
        className={cn(
          "absolute top-full right-0 z-50 hidden w-[420px] pt-2",
          open && "lg:block motion-safe:animate-in motion-safe:fade-in-0 motion-safe:zoom-in-95"
        )}
      >
        <section aria-label={labels.title} className="overflow-hidden rounded-xl border bg-popover text-popover-foreground shadow-lg">
          <div className="flex items-center justify-between gap-3 border-b px-4 py-2">
            <h2 className="text-base font-bold">{labels.title}</h2>
            {hasUnread && (
              <button
                type="button"
                disabled={isPending}
                onClick={() => startTransition(() => markRead())}
                className="flex min-h-11 items-center text-sm font-semibold underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60"
              >
                {labels.markAll}
              </button>
            )}
          </div>
          {rows.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-muted-foreground">{labels.empty}</p>
          ) : (
            <ul className="max-h-[min(460px,calc(100vh-160px))] overflow-y-auto">
              {rows.map((row) => (
                <li
                  key={row.id}
                  className={cn("relative flex items-start gap-3 border-t px-4 py-3 first:border-t-0 hover:bg-accent", row.unread && "bg-muted/70")}
                >
                  <NotificationIcon kind={row.kind} className="size-9" />
                  <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <Link
                      href={row.href}
                      onClick={(event) => openRow(event, row)}
                      className="text-sm leading-snug outline-none after:absolute after:inset-0 focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-primary"
                    >
                      <span className={cn(row.unread ? "font-bold" : "font-medium")}>{row.title}</span>
                      {row.unread && <span className="sr-only"> ({labels.unread})</span>}
                    </Link>
                    {(row.detail || row.urgent) && (
                      <p className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                        {row.urgent && (
                          <span className="rounded-full bg-primary px-2 text-[11px] leading-5 font-semibold text-primary-foreground">
                            {labels.urgent}
                          </span>
                        )}
                        <span className="truncate">{row.detail}</span>
                      </p>
                    )}
                    <p className="text-xs text-muted-foreground">{row.shortTime}</p>
                    {row.joinHref && (
                      <Link
                        href={row.joinHref}
                        onClick={close}
                        className={cn(filledButton, "relative z-10 mt-1.5 text-sm")}
                      >
                        {labels.joinClass}
                      </Link>
                    )}
                  </div>
                  <span
                    aria-hidden="true"
                    className={cn("mt-1.5 size-2 shrink-0 rounded-full", row.unread ? "bg-primary" : "bg-transparent")}
                  />
                </li>
              ))}
            </ul>
          )}
          <Link
            href={href}
            onClick={close}
            className="flex min-h-12 items-center justify-center border-t text-sm font-bold transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
          >
            {labels.all} <span aria-hidden="true">&nbsp;→</span>
          </Link>
        </section>
      </div>
    </div>
  );
}
