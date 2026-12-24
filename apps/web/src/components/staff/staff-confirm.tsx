"use client";

import { type ReactNode, useState, useTransition } from "react";
import { AlertDialog } from "radix-ui";
import { filledButton, outlineButton } from "@/components/common/buttons";

// Staff-এর বড় কাজের আগের প্রশ্ন (প্রকাশ, আর্কাইভ, বাদ দেওয়া)। কাজ শেষ না হওয়া পর্যন্ত খোলা থাকে; না হলে কেন হলো না
// তা এখানেই দেখায়।
export function StaffConfirm({
  title,
  children,
  confirmLabel,
  cancelLabel,
  onConfirm,
  onClose,
}: {
  title: string;
  children?: ReactNode;
  confirmLabel: string;
  cancelLabel: string;
  /** কাজ হলে null, না হলে কারণ */
  onConfirm: () => Promise<string | null>;
  onClose: () => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const confirm = () =>
    startTransition(async () => {
      const problem = await onConfirm();
      setError(problem);
      if (!problem) onClose();
    });

  return (
    <AlertDialog.Root open onOpenChange={(open) => !open && !isPending && onClose()}>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="fixed inset-0 z-50 bg-black/50" />
        <AlertDialog.Content className="fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-32px)] w-[calc(100%-32px)] max-w-[480px] -translate-1/2 flex-col gap-3.5 overflow-y-auto rounded-2xl border bg-card p-5 text-card-foreground outline-none md:p-6">
          <AlertDialog.Title className="text-lg font-bold">{title}</AlertDialog.Title>
          <AlertDialog.Description asChild>
            <div className="flex flex-col gap-2 text-[15px] empty:hidden">{children}</div>
          </AlertDialog.Description>
          {error && (
            <p role="alert" className="text-[15px] font-medium text-destructive">
              {error}
            </p>
          )}
          <div className="flex flex-wrap justify-end gap-2.5">
            <AlertDialog.Cancel disabled={isPending} className={outlineButton}>
              {cancelLabel}
            </AlertDialog.Cancel>
            <button type="button" disabled={isPending} onClick={confirm} className={filledButton}>
              {confirmLabel}
            </button>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
