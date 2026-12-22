"use client";

import { useState, useTransition } from "react";
import { CheckIcon, LoaderCircleIcon } from "lucide-react";
import { LoadMoreButton } from "@/components/portal/load-more-button";
import { mockMarkAllNotificationsRead } from "@/lib/mock-data/notifications-actions";
import { NotificationItem, type NotificationItemLabels } from "./notification-item";
import type { NotificationGroup, NotificationRow } from "./notification-rows";

export type NotificationListLabels = NotificationItemLabels & {
  title: string;
  markAll: string;
  loadMore: string;
  /** "নতুন (৩)" আগে থেকেই সংখ্যা বসানো */
  groups: Record<NotificationGroup, string>;
};

const GROUP_ORDER: NotificationGroup[] = ["new", "today", "yesterday", "older"];

/**
 * D-13 (spec 11 Dec): না-পড়া সবসময় উপরে "নতুন (৩)"-এ; পড়াগুলো দিন ধরে আজ / গতকাল / আগের। Filter নেই।
 * "সব পড়া হয়েছে" চাপলে সব পড়া, ঘণ্টার সংখ্যা ০ (server action cookie বদলালে page নিজে আবার আসে)।
 * "আরো দেখো": প্রথমে `pageSize`টা পড়া, চাপলে আরো (না-পড়া সবসময় সবগুলো)।
 */
export function NotificationList({
  rows,
  labels,
  pageSize,
}: {
  rows: NotificationRow[];
  labels: NotificationListLabels;
  pageSize: number;
}) {
  const [shownRead, setShownRead] = useState(pageSize);
  const [isPending, startTransition] = useTransition();

  const unread = rows.filter((row) => row.unread);
  const read = rows.filter((row) => !row.unread);
  const visible = [...unread, ...read.slice(0, shownRead)];
  const groups = GROUP_ORDER.map((group) => ({ group, rows: visible.filter((row) => row.group === group) })).filter(
    (entry) => entry.rows.length > 0
  );

  return (
    <div className="flex flex-col gap-4 lg:gap-5">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <h1 className="text-[22px] font-bold lg:text-[30px]">{labels.title}</h1>
        {unread.length > 0 && (
          <button
            type="button"
            disabled={isPending}
            onClick={() => startTransition(() => mockMarkAllNotificationsRead())}
            className="flex min-h-11 items-center gap-1.5 text-sm font-semibold underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60"
          >
            {isPending ? (
              <LoaderCircleIcon aria-hidden="true" className="size-4 animate-spin motion-reduce:animate-none" />
            ) : (
              <CheckIcon aria-hidden="true" className="size-4" />
            )}
            {labels.markAll}
          </button>
        )}
      </div>

      {groups.map(({ group, rows: groupRows }) => (
        <section key={group} aria-labelledby={`ntf-group-${group}`} className="flex flex-col gap-2">
          <h2 id={`ntf-group-${group}`} className="text-[15px] font-semibold text-muted-foreground">
            {labels.groups[group]}
          </h2>
          <ul className="overflow-hidden rounded-[10px] border bg-card">
            {groupRows.map((row) => (
              <NotificationItem key={row.id} row={row} labels={labels} />
            ))}
          </ul>
        </section>
      ))}

      {read.length > shownRead && (
        <LoadMoreButton label={labels.loadMore} onClick={() => setShownRead((count) => count + pageSize)} />
      )}
    </div>
  );
}
