"use client";

import { useSyncExternalStore } from "react";
import { getQbPicked, getServerQbPicked, subscribeQbPicked, toggleQbPicked, type QbPicked } from "./qb-selection-store";

// সারির বাঁয়ের checkbox (Q2-3)। খোলার button-এর বাইরে, পুরো বাঁ পাশ জুড়ে চাপার জায়গা (≥৪৪px)।
// পড়ার নাম প্রশ্নের লেখাই (`aria-labelledby` → সারির শিরোনাম), সামনে "বাছুন"।
export function QbPickBox({ id, info, label }: { id: string; info: QbPicked; label: string }) {
  const picked = useSyncExternalStore(subscribeQbPicked, getQbPicked, getServerQbPicked);
  return (
    <label className="flex w-11 shrink-0 cursor-pointer items-start justify-center pt-[19px] pl-2 hover:bg-muted/60 has-[input:focus-visible]:bg-muted/60">
      <span id={`${id}-pick`} className="sr-only">
        {label}
      </span>
      <input
        type="checkbox"
        checked={picked.has(id)}
        onChange={(event) => toggleQbPicked(id, info, event.target.checked)}
        aria-labelledby={`${id}-pick ${id}-title`}
        className="size-[18px] cursor-pointer accent-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      />
    </label>
  );
}
