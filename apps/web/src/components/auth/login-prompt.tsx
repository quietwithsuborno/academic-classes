"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Dialog } from "radix-ui";
import { XIcon } from "lucide-react";
import { filledButtonLg } from "@/components/common/buttons";
import { MascotPicker } from "@/components/common/mascot-picker";
import { finishLoginPrompt } from "@/lib/api/login-actions";
import { saveGrade } from "@/lib/save-grade";
import { saveMascot } from "@/lib/save-mascot";
import type { Mascot } from "@/lib/types";
import { focusAccountButton } from "./auth-focus";
import { takeProfileDeferred } from "./profile-gate";
import { ChoiceField } from "./profile-prompt";

export type MascotPromptLabels = {
  pick: string;
  hint: string;
  later: string;
  names: Record<Mascot, string>;
  done: string;
  failed: string;
  close: string;
};

/** `title`: চরিত্র আর শ্রেণি দুটোই চাইলে শিরোনাম; একটা চাইলে সেটার নিজের লেখাই শিরোনাম */
type LoginPromptLabels = MascotPromptLabels & { title: string; pickGrade: string };

const OPEN_DELAY_MS = 300;

// Login-এর পরে চরিত্র (D-304) আর শ্রেণি (D-321) বাছার popup, আসল API-র সাথে; যেটা আগেই দেওয়া সেটা আসে না। নাম, নম্বর
// রাখার API এখনো নেই (D-302), তাই `ProfilePromptDialog`-এর বাকি ঘর নেই। না বেছে বা একটা বেছে বন্ধ করা যায়; বাকিটা
// পরের login-এ আবার আসে।
export function LoginPromptDialog({
  asksMascot,
  grades,
  labels,
}: {
  asksMascot: boolean;
  /** বাছার শ্রেণি, `slug`-এ id; ফাঁকা হলে শ্রেণি চাওয়া হয় না */
  grades: { slug: string; name: string }[];
  labels: LoginPromptLabels;
}) {
  const router = useRouter();
  const contentRef = useRef<HTMLDivElement | null>(null);
  const [open, setOpen] = useState(false);
  const [mascot, setMascot] = useState<Mascot | null>(null);
  const [grade, setGrade] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [isPending, start] = useTransition();

  useEffect(() => {
    const timer = window.setTimeout(() => setOpen(true), OPEN_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, []);

  const asksGrade = grades.length > 0;
  const asksBoth = asksMascot && asksGrade;

  const finish = (save: boolean) =>
    start(async () => {
      setFailed(false);
      // একটা সেভ না হলে popup থাকে; আবার চাপলে দুটোই আবার যায়, তাতে ক্ষতি নেই
      if (save) {
        const saved = await Promise.all([!mascot || saveMascot(mascot, true), !grade || saveGrade(grade)]);
        if (!saved.every(Boolean)) {
          setFailed(true);
          return;
        }
      }
      setOpen(false);
      await finishLoginPrompt();
      router.refresh();
    });

  return (
    <Dialog.Root open={open} onOpenChange={(next) => !next && finish(false)}>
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
          className="fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-24px)] w-[calc(100%-20px)] max-w-[480px] -translate-1/2 flex-col gap-3.5 overflow-y-auto clay-dialog bg-card p-[18px] text-card-foreground outline-none data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0 motion-reduce:animate-none! sm:p-[30px]"
        >
          <Dialog.Close
            aria-label={labels.close}
            className="absolute top-3 right-3 flex size-11 items-center justify-center rounded-full bg-muted transition-colors hover:bg-secondary hover:text-secondary-foreground"
          >
            <XIcon aria-hidden="true" className="size-[18px]" />
          </Dialog.Close>
          <Dialog.Title className="pr-12 text-[22px] leading-snug font-bold">
            {asksBoth ? labels.title : asksGrade ? labels.pickGrade : labels.pick}
          </Dialog.Title>
          <Dialog.Description className="text-[15px] text-muted-foreground">
            {asksMascot && !asksGrade && labels.hint} {labels.later}
          </Dialog.Description>
          {asksMascot && (
            <div className="flex flex-col gap-1.5">
              {asksBoth && (
                <p className="text-sm font-semibold">
                  {labels.pick} <span className="block font-normal text-muted-foreground">{labels.hint}</span>
                </p>
              )}
              <MascotPicker value={mascot} onChoose={setMascot} label={labels.pick} names={labels.names} />
            </div>
          )}
          {asksGrade && <ChoiceField label={labels.pickGrade} hideLabel={!asksBoth} options={grades} selected={grade} onChoose={setGrade} />}
          <p role="alert" className="text-sm font-semibold text-destructive empty:hidden">
            {failed && labels.failed}
          </p>
          <button type="button" disabled={(!mascot && !grade) || isPending} onClick={() => finish(true)} className={filledButtonLg}>
            {labels.done}
          </button>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
