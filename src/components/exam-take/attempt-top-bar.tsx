"use client";

import { type ReactNode, useState } from "react";
import Link from "next/link";
import { Dialog } from "radix-ui";
import { CameraIcon, CheckIcon, CloudOffIcon, TimerIcon, WifiOffIcon, XIcon } from "lucide-react";
import { FocusHeader, focusHeaderBackClass } from "@/components/common/focus-header";
import { filledButton, outlineButton } from "@/components/common/buttons";
import { focusRing } from "@/components/purchase/purchase-parts";
import type { Locale } from "@/i18n/config";
import { formatTimer } from "@/lib/format";
import { cn } from "@/lib/utils";

// D-08 পরীক্ষা চলার সময়ের উপরের অংশ (XM-B01, B07, B08, B09):
// × (বের হওয়ার আগে নিশ্চিত করা), নাম, সেভের অবস্থা, timer, জমা দাও; internet না থাকলে নিচে গাঢ় বার;
// CQ থাকলে শেষ [১০] মিনিটে একবার "খাতার ছবি তোলা শুরু করো"। সময় আর internet-এর অবস্থা parent থেকে (জমাও সেখানে, XM-4)।

export type AttemptTopBarLabels = {
  title: string;
  subtitle: string;
  saved: string;
  savePending: string;
  /** timer-এর পাশে screen reader-এর জন্য: "বাকি সময়" */
  timeLeft: string;
  /** শেষ ৫ মিনিটে একবার ঘোষণা */
  fiveMinutes: string;
  offline: string;
  submit: string;
  cqWarning: string;
  dismiss: string;
  exit: string;
  exitTitle: string;
  exitText: string;
  stay: string;
  leave: string;
};

/** শেষ কত সেকেন্ডে timer গাঢ় (XM-B07) */
const URGENT_SECONDS = 5 * 60;

export function AttemptTopBar({
  secondsLeft,
  online,
  locale,
  exitHref,
  hasCq,
  cqWarningSeconds,
  showSaveStatus,
  labels,
  submitButton,
}: {
  /** বাকি সেকেন্ড (server-এর ঘড়িতে, `useServerNow`); প্র্যাকটিসে timer নেই → null */
  secondsLeft: number | null;
  online: boolean;
  locale: Locale;
  exitHref: string;
  hasCq: boolean;
  cqWarningSeconds: number;
  showSaveStatus: boolean;
  labels: AttemptTopBarLabels;
  /** mobile-এ নিচের বারে থাকে, তাই desktop-এ এখানে */
  submitButton?: ReactNode;
}) {
  const [exitOpen, setExitOpen] = useState(false);
  const [cqWarningClosed, setCqWarningClosed] = useState(false);

  const left = secondsLeft ?? Infinity;
  const urgent = left <= URGENT_SECONDS;
  const showCqWarning = hasCq && !cqWarningClosed && left > 0 && left <= cqWarningSeconds;
  // প্র্যাকটিস: সময় চলে না, তাই বের হওয়ার আগে জিজ্ঞেস করার দরকার নেই (উত্তর device-এ থাকে)
  const practice = secondsLeft === null;

  const saveStatus = online ? (
    <span className="flex items-center gap-1">
      <CheckIcon aria-hidden="true" className="size-3.5 md:size-4" />
      {labels.saved}
    </span>
  ) : (
    <b className="flex items-center gap-1 text-foreground">
      <CloudOffIcon aria-hidden="true" className="size-3.5 md:size-4" />
      {labels.savePending}
    </b>
  );

  return (
    <>
      <FocusHeader
        icon="exit"
        title={labels.title}
        subtitle={
          <>
            <span className={cn(showSaveStatus && "hidden md:inline")}>{labels.subtitle}</span>
            {showSaveStatus && <span className="md:hidden">{saveStatus}</span>}
          </>
        }
        backHref={exitHref}
        backLabel={labels.exit}
        backButton={
          practice ? undefined : (
            <button type="button" onClick={() => setExitOpen(true)} aria-label={labels.exit} className={focusHeaderBackClass}>
              <XIcon aria-hidden="true" className="size-[22px]" />
            </button>
          )
        }
      >
        {showSaveStatus && <span className="hidden shrink-0 text-sm text-muted-foreground lg:flex">{saveStatus}</span>}
        {!practice && (
          <span
            role="timer"
            aria-label={labels.timeLeft}
            className={cn(
              "flex h-11 shrink-0 items-center gap-1.5 rounded-lg border-[1.5px] px-2.5 text-[17px] font-bold tabular-nums transition-colors motion-reduce:transition-none md:gap-2 md:px-3.5 md:text-xl",
              urgent ? "border-primary bg-primary text-primary-foreground" : "border-foreground"
            )}
          >
            <TimerIcon aria-hidden="true" className="size-[18px] md:size-5" />
            {formatTimer(left, locale)}
          </span>
        )}
        {submitButton}
      </FocusHeader>
      {/* শেষ ৫ মিনিট screen reader-কে একবার জানানো */}
      <p aria-live="polite" className="sr-only">
        {urgent && left > 0 ? labels.fiveMinutes : ""}
      </p>

      {!online && (
        <div
          role="status"
          className="sticky top-[60px] z-20 flex items-center gap-2.5 bg-foreground px-4 py-2 text-sm text-background md:top-16 md:justify-center md:text-[15px]"
        >
          <WifiOffIcon aria-hidden="true" className="size-5 shrink-0" />
          <span>{labels.offline}</span>
        </div>
      )}

      {showCqWarning && (
        <div
          role="alert"
          className="sticky top-[60px] z-20 flex items-center gap-2.5 border-b border-primary/30 bg-accent py-1.5 pr-1.5 pl-4 text-sm md:top-16 md:justify-center md:text-[15px]"
        >
          <CameraIcon aria-hidden="true" className="size-5 shrink-0 text-primary" />
          <span className="flex-1 md:flex-none">{labels.cqWarning}</span>
          <button
            type="button"
            onClick={() => setCqWarningClosed(true)}
            aria-label={labels.dismiss}
            className={cn("flex size-11 shrink-0 items-center justify-center rounded-lg", focusRing)}
          >
            <XIcon aria-hidden="true" className="size-4" />
          </button>
        </div>
      )}

      <Dialog.Root open={exitOpen} onOpenChange={setExitOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-[70] bg-black/50" />
          <Dialog.Content className="fixed top-1/2 left-1/2 z-[70] flex w-[calc(100%-32px)] max-w-[440px] -translate-1/2 flex-col gap-3 rounded-2xl border bg-background p-5 outline-none data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95 motion-reduce:animate-none! md:p-6">
            <Dialog.Title className="text-lg font-bold">{labels.exitTitle}</Dialog.Title>
            <Dialog.Description className="text-[15px] text-muted-foreground">{labels.exitText}</Dialog.Description>
            <div className="mt-2 flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
              <Link href={exitHref} className={outlineButton}>
                {labels.leave}
              </Link>
              <Dialog.Close className={filledButton}>{labels.stay}</Dialog.Close>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  );
}
