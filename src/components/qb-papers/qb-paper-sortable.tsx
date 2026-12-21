"use client";

import { useRef, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { GripVerticalIcon } from "lucide-react";
import { focusRing } from "@/components/common/buttons";
import { cn } from "@/lib/utils";

// প্রশ্নপত্রের অংশের তালিকা, হাতল টেনে ক্রম বদল (spec §৯, wireframe Q07-Paper)।
// - টানার সময় সারিটা শুধু `transform` দিয়ে সরে (DOM-এ সরাসরি, setState না; D-39), নামানোর জায়গায় দাগ
//   (`data-drop`)। ছাড়লে একবার `onMove`।
// - Keyboard: হাতলে ↑/↓ চাপলে এক ঘর সরে, focus হাতলেই থাকে (`flushSync` তারপর focus)।
// - হাতলে `touch-action: none`, তাই ফোনে টানলে পাতা স্ক্রল হয় না।
export function QbPaperSortable({
  ids,
  onMove,
  handleLabel,
  render,
  className,
  rowClassName = "items-start gap-1 rounded-[10px] border bg-background py-2 pr-2 pl-1",
}: {
  ids: string[];
  onMove: (from: number, to: number) => void;
  /** "৩ নম্বর প্রশ্ন সরান" (index ধরে) */
  handleLabel: (index: number) => string;
  render: (id: string, index: number) => ReactNode;
  /** তালিকার ফাঁক বা দাগ (Q-08-এর টেবিলের সারিতে `divide-y`) */
  className?: string;
  /** সারির রূপ (কোণ, border, ফাঁক); দাগ আর টানার ছায়া সবসময় থাকে */
  rowClassName?: string;
}) {
  const list = useRef<HTMLOListElement>(null);
  const drag = useRef<{ from: number; startY: number; mids: number[]; row: HTMLElement; to: number } | null>(null);

  const rows = () => Array.from(list.current?.querySelectorAll<HTMLElement>(":scope > li") ?? []);
  const clearDrop = () => rows().forEach((row) => row.removeAttribute("data-drop"));

  const moveByKey = (index: number, to: number) => {
    if (to < 0 || to >= ids.length) return;
    flushSync(() => onMove(index, to));
    rows()[to]?.querySelector<HTMLElement>("[data-sort-handle]")?.focus();
  };

  return (
    <ol ref={list} className={cn("flex flex-col", className ?? "gap-2")}>
      {ids.map((id, index) => (
        <li
          key={id}
          className={cn(
            rowClassName,
            "relative flex data-[drop=after]:after:absolute data-[drop=after]:after:inset-x-2 data-[drop=after]:after:-bottom-1.5 data-[drop=after]:after:h-0.5 data-[drop=after]:after:rounded-full data-[drop=after]:after:bg-primary data-[drop=before]:before:absolute data-[drop=before]:before:inset-x-2 data-[drop=before]:before:-top-1.5 data-[drop=before]:before:h-0.5 data-[drop=before]:before:rounded-full data-[drop=before]:before:bg-primary data-dragging:z-10 data-dragging:bg-background data-dragging:shadow-lg"
          )}
        >
          <button
            type="button"
            data-sort-handle=""
            aria-label={handleLabel(index)}
            onKeyDown={(event) => {
              if (event.key === "ArrowUp") moveByKey(index, index - 1);
              else if (event.key === "ArrowDown") moveByKey(index, index + 1);
              else return;
              event.preventDefault();
            }}
            onPointerDown={(event) => {
              const row = event.currentTarget.closest("li");
              if (!row || event.button !== 0) return;
              event.currentTarget.setPointerCapture(event.pointerId);
              const mids = rows().map((item) => {
                const rect = item.getBoundingClientRect();
                return rect.top + rect.height / 2;
              });
              drag.current = { from: index, startY: event.clientY, mids, row, to: index };
              row.setAttribute("data-dragging", "");
            }}
            onPointerMove={(event) => {
              const current = drag.current;
              if (!current) return;
              const dy = event.clientY - current.startY;
              current.row.style.transform = `translateY(${dy}px)`;
              const center = current.mids[current.from] + dy;
              let to = current.mids.findIndex((mid, i) => i !== current.from && center < mid);
              if (to === -1) to = current.mids.length - 1;
              else if (to > current.from) to -= 1;
              if (to === current.to) return;
              current.to = to;
              clearDrop();
              if (to !== current.from) rows()[to]?.setAttribute("data-drop", to > current.from ? "after" : "before");
            }}
            onPointerUp={() => {
              const current = drag.current;
              drag.current = null;
              if (!current) return;
              current.row.style.transform = "";
              current.row.removeAttribute("data-dragging");
              clearDrop();
              if (current.to !== current.from) onMove(current.from, current.to);
            }}
            onPointerCancel={() => {
              const current = drag.current;
              drag.current = null;
              if (!current) return;
              current.row.style.transform = "";
              current.row.removeAttribute("data-dragging");
              clearDrop();
            }}
            className={cn("flex h-11 w-8 shrink-0 cursor-grab touch-none items-center justify-center rounded-md text-muted-foreground hover:bg-muted active:cursor-grabbing", focusRing)}
          >
            <GripVerticalIcon aria-hidden="true" className="size-5" />
          </button>
          {render(id, index)}
        </li>
      ))}
    </ol>
  );
}
