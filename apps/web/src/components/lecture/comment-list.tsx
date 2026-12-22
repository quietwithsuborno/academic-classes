"use client";

import { useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { outlineButton } from "@/components/common/buttons";
import { cn } from "@/lib/utils";

/** প্রথমে কয়েকটা মন্তব্য, "আরো মন্তব্য দেখো" চাপলে আরো। Backend এলে এখানেই পরের পাতা আনা। */
export function CommentList({ items, step, moreLabel }: { items: { id: string; node: ReactNode }[]; step: number; moreLabel: string }) {
  const [extra, setExtra] = useState(0);
  const listRef = useRef<HTMLUListElement>(null);
  const shown = step + extra;

  return (
    <>
      <ul ref={listRef} className="flex flex-col gap-2">
        {items.slice(0, shown).map((item) => (
          <li key={item.id} tabIndex={-1} className="outline-none">
            {item.node}
          </li>
        ))}
      </ul>
      {items.length > shown && (
        <button
          type="button"
          onClick={() => {
            flushSync(() => setExtra(extra + step));
            // Button নিচে সরে বা মুছে যায়, তাই focus নতুন প্রথম মন্তব্যে
            (listRef.current?.children[shown] as HTMLElement | undefined)?.focus({ preventScroll: true });
          }}
          className={cn(outlineButton, "self-center rounded-full px-5")}
        >
          {moreLabel}
        </button>
      )}
    </>
  );
}
