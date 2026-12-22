"use client";

import { useRef, type ReactNode } from "react";
import { ChevronLeftIcon, XIcon } from "lucide-react";
import { Dialog } from "radix-ui";
import { cn } from "@/lib/utils";

const iconButton =
  "size-11 shrink-0 items-center justify-center rounded-lg hover:bg-accent focus-visible:outline-2 focus-visible:outline-primary";

// হোমওয়ার্ক page-এর popup-এর খোলস। `fullScreen`: lg-র নিচে পুরো screen (উপরে ফেরার তীর), lg-তে মাঝখানে ৬৪০px (HW-B04)।
// নিচের tab bar (z-60)-এর উপরে। বন্ধ হলে focus `returnFocusId`-এ, না দিলে যে button থেকে খুলেছিল সেখানে।
export function HomeworkDialog({
  open,
  onClose,
  title,
  closeLabel,
  backLabel,
  fullScreen = false,
  keepOnOutsideClick = false,
  returnFocusId,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  closeLabel: string;
  backLabel?: string;
  fullScreen?: boolean;
  keepOnOutsideClick?: boolean;
  returnFocusId?: string;
  children: ReactNode;
}) {
  const opener = useRef<Element | null>(null);
  return (
    <Dialog.Root open={open} onOpenChange={(next) => !next && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[70] bg-black/50" />
        <Dialog.Content
          aria-describedby={undefined}
          onOpenAutoFocus={() => {
            opener.current = document.activeElement;
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            const target = returnFocusId ? document.getElementById(returnFocusId) : opener.current;
            if (target instanceof HTMLElement) target.focus();
          }}
          onInteractOutside={(event) => {
            if (keepOnOutsideClick) event.preventDefault();
          }}
          className={cn(
            "fixed z-[70] flex flex-col overflow-hidden bg-background outline-none data-[state=open]:animate-in data-[state=open]:fade-in-0 motion-reduce:animate-none!",
            fullScreen
              ? "inset-0 lg:inset-auto lg:top-1/2 lg:left-1/2 lg:max-h-[calc(100dvh-48px)] lg:w-[640px] lg:-translate-1/2 lg:rounded-2xl lg:border"
              : "top-1/2 left-1/2 max-h-[calc(100dvh-48px)] w-[calc(100%-32px)] max-w-[520px] -translate-1/2 rounded-2xl border"
          )}
        >
          <div
            className={cn(
              "flex items-center gap-1",
              fullScreen ? "border-b px-1.5 py-2 lg:border-b-0 lg:px-6 lg:pt-5 lg:pb-1" : "py-3 pr-3 pl-5"
            )}
          >
            {fullScreen && (
              <Dialog.Close aria-label={backLabel} className={cn(iconButton, "flex lg:hidden")}>
                <ChevronLeftIcon aria-hidden="true" className="size-6" />
              </Dialog.Close>
            )}
            <Dialog.Title className={cn("min-w-0 flex-1 font-bold", fullScreen ? "text-lg lg:text-[22px]" : "text-lg")}>
              {title}
            </Dialog.Title>
            <Dialog.Close aria-label={closeLabel} className={cn(iconButton, fullScreen ? "hidden lg:flex" : "flex")}>
              <XIcon aria-hidden="true" className="size-5" />
            </Dialog.Close>
          </div>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
