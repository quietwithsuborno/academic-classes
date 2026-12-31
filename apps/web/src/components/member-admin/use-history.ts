"use client";

import { useState, useTransition } from "react";
import type { HistoryQuery } from "@/lib/api/staff-types";
import { historyPart } from "./history-actions";
import type { HistoryRow } from "./history-rows";

/** প্রথম ভাগ server থেকে, পুরোনোগুলো বোতাম চাপলে */
export function useHistory(query: NonNullable<HistoryQuery>, first: { rows: HistoryRow[]; more: boolean }) {
  const [list, setList] = useState(first);
  const [failed, setFailed] = useState(false);
  const [isPending, startTransition] = useTransition();
  const showOlder = () =>
    startTransition(async () => {
      const next = await historyPart({ ...query, before: list.rows.at(-1)?.id }).catch(() => null);
      setFailed(!next);
      if (next) setList((now) => ({ rows: [...now.rows, ...next.rows], more: next.more }));
    });
  /** নতুন কিছু ঘটেছে: প্রথম ভাগ আবার। না এলে পুরোনোটাই থাকে। */
  const reload = async () => {
    const next = await historyPart(query).catch(() => null);
    if (next) setList(next);
  };
  return { ...list, failed, isPending, showOlder, reload };
}
