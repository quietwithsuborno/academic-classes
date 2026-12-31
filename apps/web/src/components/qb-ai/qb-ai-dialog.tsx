"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";
import { Dialog } from "radix-ui";
import { XIcon } from "lucide-react";
import { focusRing } from "@/components/common/buttons";
import { cn } from "@/lib/utils";

/** খোলার সময় focus কোথায় ছিল। Render-এই পড়া, কারণ `autoFocus` ঘর radix-এর আগেই focus নিয়ে নেয়। */
function Opener({ onFound }: { onFound: (opener: Element | null) => void }) {
  const [opener] = useState(() => document.activeElement);
  useEffect(() => onFound(opener), [opener, onFound]);
  return null;
}

// Q-06-এর সব dialog-এর খোলস (আসল পাতা বড় করে, চিত্র ঠিক করা, সেভ শেষ, Excel নমুনা): একই overlay, কোণ ১৬px (D-226),
// উপরে শিরোনাম আর ×। খোলা/বন্ধ হালকা fade (motion কমানো থাকলে নেই)।
export function QbAiDialog({
  open,
  onClose,
  title,
  description,
  closeLabel,
  icon,
  wide = false,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: ReactNode;
  closeLabel: string;
  icon?: ReactNode;
  /** বড় dialog (চিত্র, নমুনা) */
  wide?: boolean;
  children: ReactNode;
}) {
  const opener = useRef<Element | null>(null);
  const [remember] = useState(() => (element: Element | null) => {
    opener.current = element;
  });
  return (
    <Dialog.Root open={open} onOpenChange={(next) => !next && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-[rgb(40_40_40/0.45)] data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0 motion-reduce:animate-none!" />
        <Dialog.Content
          onCloseAutoFocus={(event) => {
            if (!(opener.current instanceof HTMLElement) || !opener.current.isConnected) return;
            event.preventDefault();
            opener.current.focus();
          }}
          className={cn(
            "fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-32px)] w-[calc(100%-32px)] -translate-x-1/2 -translate-y-1/2 flex-col gap-4 overflow-y-auto clay-dialog bg-card p-5 text-card-foreground data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0 motion-reduce:animate-none! md:p-6",
            wide ? "max-w-[920px]" : "max-w-[560px]"
          )}
        >
          <Opener onFound={remember} />
          <div className="flex items-start gap-3">
            {icon}
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <Dialog.Title className="text-lg font-bold">{title}</Dialog.Title>
              {description ? (
                <Dialog.Description className="text-[15px] text-muted-foreground">{description}</Dialog.Description>
              ) : (
                <Dialog.Description className="sr-only">{title}</Dialog.Description>
              )}
            </div>
            <Dialog.Close aria-label={closeLabel} className={cn("flex size-11 shrink-0 items-center justify-center rounded-lg hover:bg-muted", focusRing)}>
              <XIcon aria-hidden="true" className="size-5" />
            </Dialog.Close>
          </div>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
