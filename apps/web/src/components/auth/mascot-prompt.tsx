"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Dialog } from "radix-ui";
import { XIcon } from "lucide-react";
import { filledButtonLg } from "@/components/common/buttons";
import { MascotPicker } from "@/components/common/mascot-picker";
import { finishMascotPrompt } from "@/lib/api/login-actions";
import { saveMascot } from "@/lib/save-mascot";
import type { Mascot } from "@/lib/types";
import { focusAccountButton } from "./auth-focus";
import { takeProfileDeferred } from "./profile-gate";

export type MascotPromptLabels = {
  pick: string;
  hint: string;
  later: string;
  names: Record<Mascot, string>;
  done: string;
  failed: string;
  close: string;
};

const OPEN_DELAY_MS = 300;

// Login-এর পরে শুধু চরিত্র বাছার popup (D-304), আসল API-র সাথে: নাম, নম্বর, শ্রেণি রাখার API এখনো নেই (D-302), তাই
// `ProfilePromptDialog`-এর বাকি ঘর আসে না। না বেছে বন্ধ করা যায়; তখন Dashboard-এ দুজনকেই দেখায়, পরের login-এ আবার আসে।
export function MascotPromptDialog({ labels }: { labels: MascotPromptLabels }) {
  const router = useRouter();
  const contentRef = useRef<HTMLDivElement | null>(null);
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState<Mascot | null>(null);
  const [failed, setFailed] = useState(false);
  const [isPending, start] = useTransition();

  useEffect(() => {
    const timer = window.setTimeout(() => setOpen(true), OPEN_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, []);

  const finish = (mascot: Mascot | null) =>
    start(async () => {
      setFailed(false);
      if (mascot && !(await saveMascot(mascot, true))) {
        setFailed(true);
        return;
      }
      setOpen(false);
      await finishMascotPrompt();
      router.refresh();
    });

  return (
    <Dialog.Root open={open} onOpenChange={(next) => !next && finish(null)}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[4px] data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0 motion-reduce:animate-none!" />
        <Dialog.Content
          ref={contentRef}
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            contentRef.current?.focus();
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            const { action, focus } = takeProfileDeferred();
            if (focus?.isConnected && focus.getClientRects().length > 0) focus.focus();
            else focusAccountButton();
            action?.();
          }}
          onInteractOutside={(event) => event.preventDefault()}
          className="fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-24px)] w-[calc(100%-20px)] max-w-[480px] -translate-1/2 flex-col gap-3.5 overflow-y-auto rounded-2xl bg-card p-[18px] text-card-foreground shadow-[0_20px_50px_rgb(0_0_0/0.35)] outline-none data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0 motion-reduce:animate-none! sm:p-[30px]"
        >
          <Dialog.Close
            aria-label={labels.close}
            className="absolute top-3 right-3 flex size-11 items-center justify-center rounded-full bg-muted transition-colors hover:bg-secondary hover:text-secondary-foreground"
          >
            <XIcon aria-hidden="true" className="size-[18px]" />
          </Dialog.Close>
          <Dialog.Title className="pr-12 text-[22px] leading-snug font-bold">{labels.pick}</Dialog.Title>
          <Dialog.Description className="text-[15px] text-muted-foreground">
            {labels.hint} {labels.later}
          </Dialog.Description>
          <MascotPicker value={value} onChoose={setValue} label={labels.pick} names={labels.names} />
          <p role="alert" className="text-sm font-semibold text-destructive empty:hidden">
            {failed && labels.failed}
          </p>
          <button type="button" disabled={!value || isPending} onClick={() => finish(value)} className={filledButtonLg}>
            {labels.done}
          </button>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
