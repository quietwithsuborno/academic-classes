"use client";

import type { ReactNode } from "react";
import { Dialog } from "radix-ui";
import { XIcon } from "lucide-react";
import { focusRing } from "@/components/common/buttons";
import { cn } from "@/lib/utils";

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
  return (
    <Dialog.Root open={open} onOpenChange={(next) => !next && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-[rgb(40_40_40/0.45)] data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0 motion-reduce:animate-none!" />
        <Dialog.Content
          className={cn(
            "fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-32px)] w-[calc(100%-32px)] -translate-x-1/2 -translate-y-1/2 flex-col gap-4 overflow-y-auto rounded-2xl border bg-card p-5 text-card-foreground shadow-lg data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0 motion-reduce:animate-none! md:p-6",
            wide ? "max-w-[920px]" : "max-w-[560px]"
          )}
        >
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
