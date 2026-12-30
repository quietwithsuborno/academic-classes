"use client";

import { createContext, type KeyboardEvent, type PointerEvent, type ReactNode, useContext, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { GripVerticalIcon } from "lucide-react";
import { focusRing } from "@/components/common/buttons";
import { cn } from "@/lib/utils";

// ক্রম বদলানো: বাঁয়ের হাতল ধরে টানা (mouse আর আঙুল), বা হাতলে focus রেখে ↑ ↓। নতুন package ছাড়া।
//
// টানার সময় তালিকা নড়ে না, শুধু কোথায় বসবে সেখানে একটা রেখা; ছাড়লে বসে। এতে টানা জিনিসটা DOM-এ নিজের জায়গায় থাকে,
// নইলে আঙুল দিয়ে টানার মাঝে browser টানাটাই বাতিল করত।

/** `list`-এর `index` নম্বর জায়গা, জিনিসটা নিজে বাদে গুনে */
export type SortPlace = { list: string; index: number };
type Over = { list: string; key: string | null; after: boolean };
type Sort = {
  dragged: string | null;
  over: Over | null;
  onDrag: (key: string, x: number, y: number) => void;
  onDrop: (key: string) => void;
  onCancel: () => void;
  onStep: (key: string, step: -1 | 1) => void;
};
/** `kind` ধরে, যাতে অধ্যায়ের ভেতরে লেকচারও আলাদা করে সরানো যায় */
const SortContext = createContext<Record<string, Sort>>({});
function useSort(kind: string) {
  const sort = useContext(SortContext)[kind];
  if (!sort) throw new Error("useSort: outside of a SortGroup");
  return sort;
}

const EDGE = 90;

/** এর ভেতরের একই `kind`-এর তালিকাগুলোর মধ্যে জিনিস সরানো যায় */
export function SortGroup({
  kind,
  onMove,
  onStep,
  children,
}: {
  kind: string;
  onMove: (key: string, place: SortPlace) => void;
  /** কীবোর্ডে এক ঘর। নতুন জায়গাটা screen reader-কে বলার লেখা; সরানো না গেলে null */
  onStep: (key: string, step: -1 | 1) => string | null;
  children: ReactNode;
}) {
  const [dragged, setDragged] = useState<string | null>(null);
  const [over, setOver] = useState<Over | null>(null);
  const [said, setSaid] = useState("");
  const group = useRef<HTMLDivElement>(null);
  const outer = useContext(SortContext);

  const itemsOf = (list: string) =>
    [...(group.current?.querySelectorAll<HTMLElement>(`[data-sort-item="${kind}"]`) ?? [])].filter((item) => item.dataset.sortList === list);

  const sort: Sort = {
    dragged,
    over,
    onDrag: (key, x, y) => {
      setDragged(key);
      // Screen-এর কিনারায় গেলে page নিজে চলে
      if (y < EDGE) window.scrollBy(0, -16);
      else if (y > window.innerHeight - EDGE) window.scrollBy(0, 16);
      const element = document.elementFromPoint(x, y);
      const item = element?.closest<HTMLElement>(`[data-sort-item="${kind}"]`);
      const area = element?.closest<HTMLElement>(`[data-sort-area="${kind}"]`);
      if (item && group.current?.contains(item)) {
        const { sortList = "", sortKey = null } = item.dataset;
        // একই তালিকায় যার উপরে, তার জায়গাটাই নেয়: লম্বা অধ্যায়ের মাঝখান পর্যন্ত টানতে হয় না। অন্য তালিকায় কাছের দিকটা।
        const keys = itemsOf(sortList).map((one) => one.dataset.sortKey);
        const [from, to] = [keys.indexOf(key), keys.indexOf(sortKey ?? "")];
        const { top, height } = item.getBoundingClientRect();
        setOver({ list: sortList, key: sortKey, after: from >= 0 ? to > from : y > top + height / 2 });
      } else if (area && group.current?.contains(area)) {
        setOver({ list: area.dataset.sortList ?? "", key: null, after: true });
      }
    },
    onDrop: (key) => {
      setDragged(null);
      setOver(null);
      if (!over || over.key === key) return;
      const keys = itemsOf(over.list)
        .map((item) => item.dataset.sortKey)
        .filter((one) => one !== key);
      const index = over.key === null ? keys.length : keys.indexOf(over.key) + (over.after ? 1 : 0);
      onMove(key, { list: over.list, index });
    },
    onCancel: () => {
      setDragged(null);
      setOver(null);
    },
    onStep: (key, step) => {
      let text: string | null = null;
      flushSync(() => {
        text = onStep(key, step);
        if (text) setSaid(text);
      });
      // অন্য তালিকায় গেলে হাতলটা নতুন করে তৈরি হয়, তাই focus আবার দেওয়া
      const handle = document.getElementById(handleId(kind, key));
      handle?.focus({ preventScroll: true });
      handle?.scrollIntoView({ block: "nearest" });
    },
  };

  return (
    <SortContext value={{ ...outer, [kind]: sort }}>
      <div ref={group} className="contents">
        {children}
        <p role="status" className="sr-only">
          {said}
        </p>
      </div>
    </SortContext>
  );
}

const handleId = (kind: string, key: string) => `sort-${kind}-${key}`;

/** তালিকার একটা জিনিসের বাইরের element-এ বসে: `<li {...sortItem(…)}>` */
export const sortItem = (kind: string, list: string, key: string) => ({
  "data-sort-item": kind,
  "data-sort-list": list,
  "data-sort-key": key,
});
/** পুরো তালিকার জায়গা; ফাঁকা তালিকাতেও যাতে ছাড়া যায় */
export const sortArea = (kind: string, list: string) => ({ "data-sort-area": kind, "data-sort-list": list });

/** কোথায় বসবে তার রেখা, আর টানা জিনিসটা হালকা */
export function useSortClass(kind: string, key: string) {
  const { dragged, over } = useSort(kind);
  const isTarget = over?.key === key && dragged !== key;
  return cn(
    dragged === key && "opacity-50",
    isTarget && (over.after ? "shadow-[0_3px_0_var(--primary)]" : "shadow-[0_-3px_0_var(--primary)]"),
  );
}

export function SortHandle({ kind, itemKey, label }: { kind: string; itemKey: string; label: string }) {
  const { dragged, onDrag, onDrop, onCancel, onStep } = useSort(kind);
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Escape" && dragged) onCancel();
    if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
    event.preventDefault();
    onStep(itemKey, event.key === "ArrowUp" ? -1 : 1);
  };
  const isDragging = dragged === itemKey;
  const down = (event: PointerEvent<HTMLButtonElement>) => {
    if (event.button === 0) event.currentTarget.setPointerCapture(event.pointerId);
  };
  return (
    <button
      type="button"
      id={handleId(kind, itemKey)}
      aria-label={label}
      onKeyDown={onKeyDown}
      onPointerDown={down}
      onPointerMove={(event) => {
        if (event.currentTarget.hasPointerCapture(event.pointerId)) onDrag(itemKey, event.clientX, event.clientY);
      }}
      onPointerUp={() => isDragging && onDrop(itemKey)}
      onPointerCancel={onCancel}
      className={cn(
        "grid h-11 w-8 shrink-0 touch-none place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground md:w-10",
        isDragging ? "cursor-grabbing" : "cursor-grab",
        focusRing,
      )}
    >
      <GripVerticalIcon aria-hidden="true" className="size-5" />
    </button>
  );
}
