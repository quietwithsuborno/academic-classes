"use client";

import { Dialog } from "radix-ui";
import { LoaderCircleIcon, TimerOffIcon, WifiOffIcon } from "lucide-react";
import { filledButton, outlineButton } from "@/components/common/buttons";
import { cn } from "@/lib/utils";

// D-08 জমার দুটো box (XM-B10, B11): জমার আগে নিশ্চিত করা, আর জমা হওয়ার সময়ের (বা সময় শেষের) box — যেটা বন্ধ করা যায় না।

export type SubmitDialogLabels = {
  confirmTitle: string;
  statAnswered: string;
  statLeft: string;
  statFlagged: string;
  noChange: string;
  offlineSubmit: string;
  goBack: string;
  submit: string;
  timeUpTitle: string;
  sendingTitle: string;
  sendingText: string;
  waitingText: string;
};

const dialogClass =
  "fixed top-1/2 left-1/2 z-[70] flex w-[calc(100%-32px)] max-w-[460px] -translate-1/2 flex-col gap-3.5 rounded-2xl border bg-background p-5 outline-none data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95 motion-reduce:animate-none! md:p-6";

export function SubmitConfirmDialog({
  open,
  onOpenChange,
  onConfirm,
  online,
  stats,
  details,
  script,
  labels,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
  online: boolean;
  /** উত্তর দিয়েছ, বাকি, পরে দেখব (চালু ভাষার অঙ্কে); শুধু CQ হলে null */
  stats: { answered: string; left: string; flagged: string } | null;
  /** "বাকি: প্রশ্ন ৩, ১৪।", "এখনো ৬ মিনিট আছে।" — যা প্রযোজ্য */
  details: string[];
  /** CQ-র খাতা: "খাতা: ৩ পাতা" বা সতর্কতা (`warn`) */
  script: { text: string; warn: boolean }[];
  labels: SubmitDialogLabels;
}) {
  const tiles = stats && [
    [stats.answered, labels.statAnswered],
    [stats.left, labels.statLeft],
    [stats.flagged, labels.statFlagged],
  ];
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[70] bg-black/50" />
        <Dialog.Content className={dialogClass}>
          <Dialog.Title className="text-xl font-bold">{labels.confirmTitle}</Dialog.Title>
          {tiles && (
            <dl className="grid grid-cols-3 gap-2.5">
              {tiles.map(([value, label]) => (
                <div key={label} className="flex flex-col-reverse items-center rounded-lg bg-muted px-1.5 py-2.5 text-center">
                  <dt className="text-[13px] text-muted-foreground">{label}</dt>
                  <dd className="text-[22px] leading-tight font-bold">{value}</dd>
                </div>
              ))}
            </dl>
          )}
          <Dialog.Description className="flex flex-col text-[15px] text-muted-foreground">
            {details.map((line) => (
              <span key={line}>{line}</span>
            ))}
            {script.map((line) => (
              <span key={line.text} className={cn(line.warn && "font-semibold text-destructive")}>
                {line.text}
              </span>
            ))}
            <span className="font-medium text-foreground">{labels.noChange}</span>
          </Dialog.Description>
          {!online && (
            <p className="flex items-start gap-2 rounded-lg bg-foreground px-3.5 py-2.5 text-sm text-background">
              <WifiOffIcon aria-hidden="true" className="mt-0.5 size-[18px] shrink-0" />
              {labels.offlineSubmit}
            </p>
          )}
          <div className="mt-1 grid grid-cols-2 gap-2.5">
            <Dialog.Close className={outlineButton}>{labels.goBack}</Dialog.Close>
            <button type="button" onClick={onConfirm} className={filledButton}>
              {labels.submit}
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/** জমা হচ্ছে / সময় শেষ: বন্ধ করা যায় না, জমা হলে server নিজে পরের page দেখায় */
export function SubmittingDialog({
  open,
  timeUp,
  online,
  countText,
  labels,
}: {
  open: boolean;
  timeUp: boolean;
  online: boolean;
  /** "[২২]টি উত্তর জমা হবে।" */
  countText: string;
  labels: SubmitDialogLabels;
}) {
  const Icon = timeUp ? TimerOffIcon : LoaderCircleIcon;
  return (
    <Dialog.Root open={open}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[70] bg-black/50" />
        <Dialog.Content
          role="alertdialog"
          onEscapeKeyDown={(event) => event.preventDefault()}
          onInteractOutside={(event) => event.preventDefault()}
          className={cn(dialogClass, "items-center text-center")}
        >
          <span className="flex size-14 items-center justify-center rounded-full bg-accent text-primary">
            <Icon aria-hidden="true" className={cn("size-7", !timeUp && "animate-spin motion-reduce:animate-none")} />
          </span>
          <Dialog.Title className="text-xl font-bold">{timeUp ? labels.timeUpTitle : labels.sendingTitle}</Dialog.Title>
          <Dialog.Description className="flex flex-col text-[15px] text-muted-foreground">
            <span className={cn(!online && "font-medium text-foreground")}>{online ? labels.sendingText : labels.waitingText}</span>
            <span>{countText}</span>
          </Dialog.Description>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
