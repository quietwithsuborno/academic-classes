"use client";

import { useRef, useState, useTransition, type KeyboardEvent, type PointerEvent } from "react";
import { flushSync } from "react-dom";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { GripVerticalIcon, ListOrderedIcon, SaveIcon } from "lucide-react";
import { disabledButton, filledButton, focusRing, outlineButton } from "@/components/common/buttons";
import { showQbToast } from "@/components/question-bank/qb-toast";
import { routes } from "@/config/site";
import { qbSaveTopicOrder } from "@/lib/mock-data/question-bank-list-actions";
import { cn } from "@/lib/utils";

// Q-02 টপিকের ভেতরে প্রশ্নের ক্রম (Q2-5, wireframe Q02-Order)। উপরে শ্রেণি → বিষয় → অধ্যায় → টপিক (টপিক বদলালে অন্য টপিকের তালিকা),
// নিচে ক্রমের তালিকা। সরানো দুইভাবে:
// - টেনে: ধরার বোতামে pointer (mouse, touch, pen; নতুন package না)। টানার সময় সারি শুধু `transform`-এ নড়ে (D-39), অন্য সারির
//   মাঝ পেরোলে তবে ক্রম বদলায় (প্রতি frame-এ setState না)।
// - Keyboard-এ: ধরার বোতামে focus রেখে ↑ / ↓; প্রতিবার screen reader-কে নতুন জায়গা বলা হয় (aria-live)।
// সেভ না করা পর্যন্ত কিছু বদলায় না; "বাতিল" তালিকায় ফেরে।

export type QbOrderItem = { id: string; text: string; type: string; difficulty: string };
type Option = { value: string; label: string; parent?: string };

export type QbOrderLabels = {
  title: string;
  /** "{topic} · {count}টি প্রশ্ন" আগে থেকে বানানো */
  summary: string;
  moving: string;
  unsaved: string;
  cancel: string;
  save: string;
  saving: string;
  saved: string;
  note: string;
  noteSmall: string;
  listLabel: string;
  handle: string;
  hint: string;
  movedTo: string;
  pickTopic: string;
  choose: string;
  fields: { class: string; subject: string; chapter: string; topic: string };
  errors: { invalid: string; permission: string; changed: string };
};

function fill(text: string, values: Record<string, string | number>) {
  return text.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key] ?? ""));
}

function move<T>(list: T[], from: number, to: number): T[] {
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

export function QbOrderBoard({
  topicId,
  place,
  options,
  items: initial,
  labels,
  numbers,
}: {
  topicId: string | null;
  /** এখনকার টপিকের [শ্রেণি, বিষয়, অধ্যায়] */
  place: [string, string, string] | null;
  options: { classes: Option[]; subjects: Option[]; chapters: Option[]; topics: Option[] };
  items: QbOrderItem[];
  labels: QbOrderLabels;
  /** ক্রমিক সংখ্যা (১, ২ …) locale অনুযায়ী, server-এ বানানো */
  numbers: string[];
}) {
  const router = useRouter();
  const [items, setItems] = useState(initial);
  const [moving, setMoving] = useState<{ id: string; from: number } | null>(null);
  const [said, setSaid] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const drag = useRef<{ id: string; grabY: number } | null>(null);
  const rows = useRef(new Map<string, HTMLLIElement>());

  const dirty = items.some((item, index) => item.id !== initial[index]?.id);
  // ফেরার পথ: "সব প্রশ্ন", এই টপিকের filter (শ্রেণি থেকে টপিক পর্যন্ত, যাতে filter-এর ঘরগুলো ভরা থাকে) আর "টপিকের ক্রমে"
  const back =
    topicId && place
      ? `${routes.qbQuestions}?${new URLSearchParams({ class: place[0], subject: place[1], chapter: place[2], topic: topicId, sort: "order" })}`
      : routes.qbQuestions;
  const num = (position: number) => numbers[position - 1] ?? String(position);
  const tell = (id: string, list: QbOrderItem[]) => {
    const position = list.findIndex((item) => item.id === id) + 1;
    setSaid(fill(labels.movedTo, { n: num(position) }));
  };

  // ---- টেনে সরানো ----
  const start = (event: PointerEvent<HTMLButtonElement>, id: string, index: number) => {
    if (event.button !== 0) return;
    const row = rows.current.get(id);
    if (!row) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { id, grabY: event.clientY - row.getBoundingClientRect().top };
    setMoving({ id, from: index + 1 });
  };

  const follow = (event: PointerEvent<HTMLButtonElement>) => {
    const current = drag.current;
    const row = current && rows.current.get(current.id);
    if (!current || !row) return;
    const top = event.clientY - current.grabY;
    const middle = top + row.offsetHeight / 2;
    // অন্য সারিগুলোর মাঝখান (ওগুলো নড়ে না, তাই আসল জায়গা) পেরোনো সংখ্যা = নতুন জায়গা
    let target = 0;
    for (const item of items) {
      if (item.id === current.id) continue;
      const box = rows.current.get(item.id)?.getBoundingClientRect();
      if (box && box.top + box.height / 2 < middle) target += 1;
    }
    const at = items.findIndex((item) => item.id === current.id);
    if (target !== at) flushSync(() => setItems(move(items, at, target)));
    row.style.transform = "";
    row.style.transform = `translateY(${top - row.getBoundingClientRect().top}px)`;
  };

  const end = () => {
    const current = drag.current;
    if (!current) return;
    const row = rows.current.get(current.id);
    if (row) row.style.transform = "";
    drag.current = null;
    setMoving(null);
    tell(current.id, items);
  };

  // ---- Keyboard ----
  const key = (event: KeyboardEvent<HTMLButtonElement>, id: string, index: number) => {
    const to = event.key === "ArrowUp" ? index - 1 : event.key === "ArrowDown" ? index + 1 : -1;
    if (to < 0 || to >= items.length) return;
    event.preventDefault();
    const handle = event.currentTarget;
    const next = move(items, index, to);
    flushSync(() => setItems(next));
    handle.focus(); // সারি DOM-এ সরলে কিছু browser focus ছেড়ে দেয়
    tell(id, next);
  };

  const save = () => {
    if (!topicId) return;
    setError(null);
    startTransition(async () => {
      const result = await qbSaveTopicOrder(
        topicId,
        items.map((item) => item.id)
      );
      if (!result.ok) {
        setError(labels.errors[result.reason]);
        return;
      }
      showQbToast(labels.saved);
      router.push(back);
    });
  };

  const status = moving ? fill(labels.moving, { n: num(moving.from) }) : dirty ? labels.unsaved : null;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex min-w-0 flex-col gap-0.5">
          <h1 className="text-[22px] font-bold lg:text-[30px]">{labels.title}</h1>
          {topicId && (
            <p className="text-[15px] text-muted-foreground">
              {labels.summary}
              {status && ` · ${status}`}
            </p>
          )}
        </div>
        <span className="flex-1" />
        <div className="flex flex-wrap gap-2">
          <Link href={back} className={outlineButton}>
            {labels.cancel}
          </Link>
          <button
            type="button"
            onClick={save}
            disabled={!dirty || isPending}
            className={dirty ? filledButton : disabledButton}
          >
            <SaveIcon aria-hidden="true" className="size-[18px]" />
            {isPending ? labels.saving : labels.save}
          </button>
        </div>
      </div>

      <QbOrderTopicPicker key={topicId ?? "none"} place={place} topicId={topicId} options={options} labels={labels} />

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}

      {topicId && (
        <>
          <div className="flex items-start gap-3.5 rounded-[10px] border bg-card px-4 py-4 md:px-[18px]">
            <ListOrderedIcon aria-hidden="true" className="mt-0.5 size-6 shrink-0 text-primary" />
            <div className="flex min-w-0 flex-col gap-1">
              <p>{labels.note}</p>
              <p className="text-sm text-muted-foreground">{labels.noteSmall}</p>
            </div>
          </div>

          <p id="qb-order-hint" className="sr-only">
            {labels.hint}
          </p>
          <ol aria-label={labels.listLabel} className="flex flex-col gap-2">
            {items.map((item, index) => {
              const active = moving?.id === item.id;
              return (
                <li
                  key={item.id}
                  ref={(element) => {
                    if (element) rows.current.set(item.id, element);
                    return () => {
                      rows.current.delete(item.id);
                    };
                  }}
                  className={cn(
                    "flex min-h-14 flex-wrap items-center gap-x-3 gap-y-1 rounded-[10px] border bg-card py-1.5 pr-3 pl-1.5",
                    active && "relative z-10 border-primary shadow-lg"
                  )}
                >
                  <button
                    type="button"
                    aria-label={fill(labels.handle, { n: num(index + 1), text: item.text })}
                    aria-describedby="qb-order-hint"
                    onPointerDown={(event) => start(event, item.id, index)}
                    onPointerMove={follow}
                    onPointerUp={end}
                    onPointerCancel={end}
                    onKeyDown={(event) => key(event, item.id, index)}
                    className={cn(
                      "flex h-11 w-10 shrink-0 touch-none items-center justify-center rounded-md text-muted-foreground hover:text-foreground",
                      active ? "cursor-grabbing" : "cursor-grab",
                      focusRing
                    )}
                  >
                    <GripVerticalIcon aria-hidden="true" className="size-5" />
                  </button>
                  <b className="w-7 flex-none tabular-nums">{num(index + 1)}</b>
                  <span className="min-w-0 flex-[1_1_180px] truncate text-[15px]">{item.text}</span>
                  {item.type && (
                    <span className="inline-flex items-center rounded-full bg-muted px-2 py-0.5 text-xs font-semibold whitespace-nowrap">
                      {item.type}
                    </span>
                  )}
                  {item.difficulty && <span className="w-14 flex-none text-sm text-muted-foreground">{item.difficulty}</span>}
                </li>
              );
            })}
          </ol>
          <p aria-live="polite" className="sr-only">
            {said}
          </p>
        </>
      )}
    </div>
  );
}

const field =
  "h-11 w-full min-w-0 rounded-[10px] border border-input bg-background px-2.5 text-[15px] font-normal text-foreground disabled:cursor-not-allowed disabled:opacity-60";

/** শ্রেণি → বিষয় → অধ্যায় → টপিক। টপিক বাছলে সেই টপিকের ক্রম খোলে (URL-এ `?topic=`) */
function QbOrderTopicPicker({
  place,
  topicId,
  options,
  labels,
}: {
  place: [string, string, string] | null;
  topicId: string | null;
  options: { classes: Option[]; subjects: Option[]; chapters: Option[]; topics: Option[] };
  labels: QbOrderLabels;
}) {
  const router = useRouter();
  const [classId, setClassId] = useState(place?.[0] ?? "");
  const [subjectId, setSubjectId] = useState(place?.[1] ?? "");
  const [chapterId, setChapterId] = useState(place?.[2] ?? "");

  const levels = [
    {
      key: "class" as const,
      value: classId,
      items: options.classes,
      set: (value: string) => {
        setClassId(value);
        setSubjectId("");
        setChapterId("");
      },
    },
    {
      key: "subject" as const,
      value: subjectId,
      items: options.subjects.filter((item) => item.parent === classId),
      set: (value: string) => {
        setSubjectId(value);
        setChapterId("");
      },
    },
    {
      key: "chapter" as const,
      value: chapterId,
      items: options.chapters.filter((item) => item.parent === subjectId),
      set: setChapterId,
    },
    {
      key: "topic" as const,
      value: topicId && chapterId === place?.[2] ? topicId : "",
      items: options.topics.filter((item) => item.parent === chapterId),
      set: (value: string) => {
        if (value) router.push(`${routes.qbOrder}?topic=${value}`);
      },
    },
  ];

  return (
    <div className="flex flex-col gap-2">
      <div className="grid grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-2 xl:grid-cols-4">
        {levels.map(({ key, value, items, set }) => (
          <label key={key} className="flex min-w-0 items-center gap-2.5 text-sm font-semibold text-muted-foreground">
            <span className="w-14 shrink-0 sm:w-auto">{labels.fields[key]}</span>
            <select value={value} disabled={items.length === 0} onChange={(event) => set(event.target.value)} className={field}>
              <option value="">{labels.choose}</option>
              {items.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
        ))}
      </div>
      {!topicId && <p className="text-[15px] text-muted-foreground">{labels.pickTopic}</p>}
    </div>
  );
}
