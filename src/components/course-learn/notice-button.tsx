"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { ClockIcon, LockIcon } from "lucide-react";
import { Dialog } from "radix-ui";
import { filledButton, outlineButton } from "@/components/common/buttons";
import { cn } from "@/lib/utils";

export type LectureNotice = {
  icon: "clock" | "lock";
  title: string;
  /** "পদার্থবিজ্ঞান · অধ্যায় ৩ · বল" */
  context: string;
  /** "লেকচার ৩ · ঘর্ষণ" */
  lecture: string;
  detail: string | null;
  /** "লেকচার ২ আবার দেখো" (CC-B06) */
  action: { href: string; label: string } | null;
  ok: string;
};

// যে লেকচার এখনো খোলা যায় না তাতে চাপলে কারণের বার্তা (CC-B03); বড় button-এর "পরের লেকচার এখনো প্রকাশ হয়নি"-ও এটাই।
export function NoticeButton({
  notice,
  className,
  children,
}: {
  notice: LectureNotice;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Dialog.Root>
      <Dialog.Trigger className={className}>{children}</Dialog.Trigger>
      <NoticeContent notice={notice} />
    </Dialog.Root>
  );
}

/** একই বার্তা button ছাড়া: ভিডিও শেষ হলে নিজে আসে (D-10) */
export function NoticeDialog({
  notice,
  open,
  onOpenChange,
}: {
  notice: LectureNotice;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <NoticeContent notice={notice} />
    </Dialog.Root>
  );
}

function NoticeContent({ notice }: { notice: LectureNotice }) {
  const Icon = notice.icon === "clock" ? ClockIcon : LockIcon;
  return (
    <Dialog.Portal>
      <Dialog.Overlay className="fixed inset-0 z-[70] bg-black/50" />
      <Dialog.Content
        aria-describedby={undefined}
        className="fixed top-1/2 left-1/2 z-[70] flex max-h-[calc(100dvh-48px)] w-[calc(100%-32px)] max-w-[480px] -translate-1/2 flex-col gap-3.5 overflow-y-auto rounded-2xl border bg-background p-5 outline-none data-[state=open]:animate-in data-[state=open]:fade-in-0 motion-reduce:animate-none! md:p-[26px]"
      >
        <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-accent text-accent-foreground">
          <Icon aria-hidden="true" className="size-6" />
        </span>
        <Dialog.Title className="text-xl font-bold lg:text-[22px]">{notice.title}</Dialog.Title>
        <div className="flex flex-col gap-1 rounded-[10px] bg-muted p-3.5">
          <p className="text-sm text-muted-foreground">{notice.context}</p>
          <p className="font-bold">{notice.lecture}</p>
          <p className="text-[15px]">{notice.detail}</p>
        </div>
        <div className="flex gap-2">
          {notice.action && (
            <Link href={notice.action.href} className={cn(outlineButton, "flex-1 px-2")}>
              {notice.action.label}
            </Link>
          )}
          <Dialog.Close className={cn(filledButton, "flex-1")}>{notice.ok}</Dialog.Close>
        </div>
      </Dialog.Content>
    </Dialog.Portal>
  );
}
