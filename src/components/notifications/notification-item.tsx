"use client";

import { useTransition, type MouseEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CalendarIcon,
  ChartColumnIcon,
  ClockIcon,
  CreditCardIcon,
  FileTextIcon,
  MegaphoneIcon,
  PencilLineIcon,
  RadioIcon,
  SquarePlayIcon,
} from "lucide-react";
import { mockMarkNotificationRead } from "@/lib/mock-data/notifications-actions";
import type { NotificationKind } from "@/lib/types";
import { cn } from "@/lib/utils";
import { filledButton } from "@/components/common/buttons";
import type { NotificationRow } from "./notification-rows";

const icons: Record<NotificationKind, typeof RadioIcon> = {
  "live-class": RadioIcon,
  result: ChartColumnIcon,
  notice: MegaphoneIcon,
  "homework-graded": PencilLineIcon,
  "homework-due": ClockIcon,
  "routine-change": CalendarIcon,
  payment: CreditCardIcon,
  recording: SquarePlayIcon,
  "new-exam": FileTextIcon,
};

export function NotificationIcon({ kind, className }: { kind: NotificationKind; className?: string }) {
  const Icon = icons[kind];
  return (
    <span className={cn("flex size-10 shrink-0 items-center justify-center rounded-full bg-muted", className)}>
      <Icon aria-hidden="true" className="size-[18px]" />
    </span>
  );
}

/**
 * চাপলে আগে "পড়া হয়েছে" (mock cookie), তারপর সেই page-এ। Ctrl/⌘-click বা নতুন tab-এ খুললে শুধু চিহ্ন দেয়,
 * browser নিজের মতো খোলে।
 */
export function useOpenNotification(onOpen?: () => void) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const open = (event: MouseEvent<HTMLAnchorElement>, row: Pick<NotificationRow, "id" | "href" | "unread">) => {
    onOpen?.();
    if (!row.unread) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) {
      void mockMarkNotificationRead(row.id);
      return;
    }
    event.preventDefault();
    startTransition(async () => {
      await mockMarkNotificationRead(row.id);
      router.push(row.href);
    });
  };
  return { open, isPending };
}

export type NotificationItemLabels = { unread: string; urgent: string; joinClass: string };

/**
 * তালিকার এক সারি (wireframe 15/16): বাঁয়ে গোল icon, শিরোনাম (না পড়া হলে গাঢ়), নিচে বিস্তারিত;
 * desktop-এ ডানে সময় আর বিন্দু, mobile-এ সময় নিচে। পুরো সারি একটা link (stretched); "ক্লাসে ঢোকো" আলাদা link।
 */
export function NotificationItem({ row, labels }: { row: NotificationRow; labels: NotificationItemLabels }) {
  const { open, isPending } = useOpenNotification();
  return (
    <li
      aria-busy={isPending || undefined}
      className={cn(
        "relative flex items-start gap-3 border-t px-3.5 py-3 transition-colors first:border-t-0 hover:bg-accent md:items-center md:px-4 lg:gap-3.5",
        row.unread && "bg-muted/70"
      )}
    >
      <NotificationIcon kind={row.kind} />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5 md:flex-row md:items-center md:gap-4">
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <Link
            href={row.href}
            onClick={(event) => open(event, row)}
            className="text-[15px] leading-snug outline-none after:absolute after:inset-0 focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-primary"
          >
            <span className={cn(row.unread ? "font-bold" : "font-medium")}>{row.title}</span>
            {row.unread && <span className="sr-only"> ({labels.unread})</span>}
          </Link>
          {(row.detail || row.urgent) && (
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-muted-foreground">
              {row.urgent && (
                <span className="rounded-full bg-primary px-2 text-xs leading-5 font-semibold text-primary-foreground">
                  {labels.urgent}
                </span>
              )}
              {row.detail}
            </p>
          )}
          <p className="text-xs text-muted-foreground md:hidden">{row.time}</p>
          {row.joinHref && (
            <Link
              href={row.joinHref}
              className={cn(filledButton, "relative z-10 mt-1.5 w-fit text-sm md:hidden")}
            >
              {labels.joinClass}
            </Link>
          )}
        </div>
        {row.joinHref && (
          <Link
            href={row.joinHref}
            className={cn(filledButton, "relative z-10 hidden shrink-0 text-sm md:flex")}
          >
            {labels.joinClass}
          </Link>
        )}
        <p className="hidden shrink-0 text-[13px] text-muted-foreground md:block">{row.time}</p>
      </div>
      <span
        aria-hidden="true"
        className={cn("mt-2 size-2 shrink-0 rounded-full md:mt-0", row.unread ? "bg-primary" : "bg-transparent")}
      />
    </li>
  );
}
