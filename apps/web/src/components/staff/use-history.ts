"use client";

import { useState, useTransition } from "react";
import type { HistoryRow } from "@/components/member-admin/history-rows";

export type HistoryPart = { rows: HistoryRow[]; more: boolean };

/** প্রথম ভাগ server থেকে, পুরোনোগুলো বোতাম চাপলে। `load`: `before`-এর আগেরগুলো, না দিলে প্রথম ভাগ; না এলে null। */
export function useHistory(first: HistoryPart, load: (before?: string) => Promise<HistoryPart | null>) {
  const [list, setList] = useState(first);
  const [failed, setFailed] = useState(false);
  const [isPending, startTransition] = useTransition();
  const showOlder = () =>
    startTransition(async () => {
      const next = await load(list.rows.at(-1)?.id).catch(() => null);
      setFailed(!next);
      if (next) setList((now) => ({ rows: [...now.rows, ...next.rows], more: next.more }));
    });
  /** নতুন কিছু ঘটেছে: প্রথম ভাগ আবার। না এলে পুরোনোটাই থাকে। */
  const reload = async () => {
    const next = await load().catch(() => null);
    if (next) setList(next);
  };
  return { ...list, failed, isPending, showOlder, reload };
}
