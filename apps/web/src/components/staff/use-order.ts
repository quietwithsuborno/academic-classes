"use client";

import { useState } from "react";
import { same } from "@/lib/course-editor/text";

/**
 * তালিকার ক্রম টেনে বদলানো, সাথে সাথে জমা (`SortGroup`-এর সাথে)। জমা হওয়ার আগেই page-এ নতুন ক্রম দেখা যায়; পরপর বদলালে
 * একটার পরে একটা যায়, যাতে শেষেরটাই থাকে।
 */
export function useOrder<Item extends { id: string }>(
  items: Item[],
  /** শেষে `items` নতুন করে আনা পর্যন্ত; না হলে false */
  save: (ids: string[]) => Promise<boolean>,
) {
  const [order, setOrder] = useState<string[] | null>(null);
  const [hasFailed, setHasFailed] = useState(false);
  const [queue, setQueue] = useState<Promise<unknown>>(() => Promise.resolve());
  const sorted = order
    ? [...order.flatMap((id) => items.find((item) => item.id === id) ?? []), ...items.filter(({ id }) => !order.includes(id))]
    : items;

  const move = (id: string, to: number) => {
    const from = sorted.findIndex((item) => item.id === id);
    if (from < 0) return;
    const before = sorted.map((item) => item.id);
    const ids = before.toSpliced(from, 1).toSpliced(to, 0, id);
    if (same(ids, before)) return;
    setOrder(ids);
    setHasFailed(false);
    setQueue(
      queue.then(async () => {
        const isSaved = await save(ids);
        setOrder((now) => (now === ids ? null : now));
        if (!isSaved) setHasFailed(true);
      }),
    );
  };
  /** কীবোর্ডে এক ঘর; নতুন জায়গা (১ থেকে), সরানো না গেলে null */
  const step = (id: string, by: -1 | 1) => {
    const to = sorted.findIndex((item) => item.id === id) + by;
    if (to < 0 || to >= sorted.length) return null;
    move(id, to);
    return to + 1;
  };
  return { sorted, move, step, hasFailed };
}
