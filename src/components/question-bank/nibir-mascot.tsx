"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { flushSync } from "react-dom";
import { SendIcon, XIcon } from "lucide-react";
import { filledButton, focusRing } from "@/components/common/buttons";
import { cn } from "@/lib/utils";
import { NibirFace } from "./nibir-face";
import {
  closeNibir,
  getNibir,
  getNibirPosition,
  getServerNibir,
  getServerNibirPosition,
  placeNibir,
  saveNibirPosition,
  sendToNibir,
  startPicking,
  stopPicking,
  subscribeNibir,
  subscribeNibirPosition,
  type NibirPosition,
} from "./nibir-store";
import { showQbToast } from "./qb-toast";

export type NibirMascotLabels = {
  name: string;
  /** "নিবিড়: টেনে যেকোনো জায়গায় রাখুন। চেপে যেখানে সমস্যা সেখানে বসান।" */
  button: string;
  pickHint: string;
  cancel: string;
  noTarget: string;
  panelTitle: string;
  close: string;
  inputLabel: string;
  placeholder: string;
  send: string;
  thinking: string;
  empty: string;
  /** Mock উত্তর */
  reply: string;
};

const DEFAULT_POSITION: NibirPosition = { edge: "right", x: 20, bottom: 20 };
const DRAG_START = 6;

// ভাসমান নিবিড় (spec ২.৪, QB-6): প্রতিটা প্রশ্নব্যাংক page-এ ডানে-নিচে।
// - টেনে সরানো যায়, ছাড়লে জায়গা মনে থাকে। কোনো ঘরের (`NibirTarget`) উপরে ছাড়লে সেখানে বসে আর কথা বলার box খোলে।
// - চাপলে (বা Enter) ঘর বাছার মোড: সব ঘরে "এখানে বসান" button, প্রথমটায় focus; Esc বা "বাতিল" দিয়ে বের হওয়া।
// - টানার সময় জায়গা বদলায় সরাসরি DOM-এর transform-এ (প্রতি frame-এ setState না, D-39); ছাড়লে একবার store-এ।
export function NibirMascot({ labels }: { labels: NibirMascotLabels }) {
  const nibir = useSyncExternalStore(subscribeNibir, getNibir, getServerNibir);
  const saved = useSyncExternalStore(subscribeNibirPosition, getNibirPosition, getServerNibirPosition);
  const position = saved ?? DEFAULT_POSITION;
  const buttonRef = useRef<HTMLButtonElement>(null);
  const drag = useRef<{ x: number; y: number; moved: boolean; over: HTMLElement | null } | null>(null);
  const suppressClick = useRef(false);

  // ঘর বাছার মোডে Esc
  useEffect(() => {
    if (!nibir.picking) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        stopPicking();
        buttonRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [nibir.picking]);

  const setOver = (next: HTMLElement | null) => {
    const current = drag.current;
    if (!current || current.over === next) return;
    current.over?.removeAttribute("data-nibir-over");
    next?.setAttribute("data-nibir-over", "");
    current.over = next;
  };

  const targetAt = (x: number, y: number) =>
    document
      .elementsFromPoint(x, y)
      .find((element) => !buttonRef.current?.contains(element))
      ?.closest<HTMLElement>("[data-nibir-target]") ?? null;

  const onPointerDown = (event: React.PointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { x: event.clientX, y: event.clientY, moved: false, over: null };
  };

  const onPointerMove = (event: React.PointerEvent<HTMLButtonElement>) => {
    const current = drag.current;
    if (!current) return;
    const dx = event.clientX - current.x;
    const dy = event.clientY - current.y;
    if (!current.moved && Math.hypot(dx, dy) < DRAG_START) return;
    current.moved = true;
    event.currentTarget.style.transform = `translate(${dx}px, ${dy}px)`;
    setOver(targetAt(event.clientX, event.clientY));
  };

  const endDrag = (event: React.PointerEvent<HTMLButtonElement>) => {
    const current = drag.current;
    drag.current = null;
    if (!current?.moved) return;
    suppressClick.current = true;
    const element = event.currentTarget;
    const target = current.over;
    current.over?.removeAttribute("data-nibir-over");
    if (target?.dataset.nibirTarget) {
      // ঘরে বসল: ভাসমান নিবিড় নিজের জায়গায় ফেরে, ঘরের কোণে নম্বরসহ মুখ
      element.style.transform = "";
      // ঘর নিজে কথার box দেখালে (`data-nibir-inline`, Q-07-এর প্রিভিউ) ভাসমান panel না
      placeNibir(target.dataset.nibirTarget, target.dataset.nibirLabel ?? "", undefined, target.dataset.nibirInline !== undefined);
      return;
    }
    const rect = element.getBoundingClientRect();
    const left = rect.left;
    const right = window.innerWidth - rect.right;
    const bottom = Math.round(Math.max(8, window.innerHeight - rect.bottom));
    element.style.transform = "";
    saveNibirPosition(
      left < right ? { edge: "left", x: Math.round(Math.max(8, left)), bottom } : { edge: "right", x: Math.round(Math.max(8, right)), bottom }
    );
  };

  const onClick = () => {
    if (suppressClick.current) {
      suppressClick.current = false;
      return;
    }
    if (nibir.picking) {
      stopPicking();
      return;
    }
    flushSync(startPicking);
    const first = document.querySelector<HTMLElement>("[data-nibir-place]");
    if (first) first.focus();
    else {
      stopPicking();
      showQbToast(labels.noTarget);
    }
  };

  const activePin = nibir.pins.find((pin) => pin.targetId === nibir.activeTargetId) ?? null;

  return (
    <>
      {nibir.picking && (
        <div className="fixed inset-x-0 top-[72px] z-40 flex justify-center px-4">
          <p
            role="status"
            className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-[10px] bg-foreground py-2 pr-2 pl-4 text-[15px] font-semibold text-background shadow-lg"
          >
            {labels.pickHint}
            <button
              type="button"
              onClick={() => {
                stopPicking();
                buttonRef.current?.focus();
              }}
              className={cn("min-h-9 rounded-lg bg-background/15 px-3 text-sm hover:bg-background/25", focusRing)}
            >
              {labels.cancel}
            </button>
          </p>
        </div>
      )}

      <button
        ref={buttonRef}
        type="button"
        aria-label={labels.button}
        aria-pressed={nibir.picking}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onClick={onClick}
        // clamp: অন্য (ছোট) screen-এ রাখা মাপ বড় হলেও নিবিড় screen-এর ভেতরে থাকে
        style={{
          [position.edge]: `clamp(8px, ${position.x}px, calc(100vw - 88px))`,
          bottom: `clamp(8px, ${position.bottom}px, calc(100dvh - 110px))`,
        }}
        className={cn(
          "fixed z-40 flex cursor-grab touch-none flex-col items-center gap-0.5 rounded-2xl p-1 drop-shadow-[0_6px_10px_rgba(0,0,0,0.22)] select-none active:cursor-grabbing",
          focusRing
        )}
      >
        <span className="flex animate-nibir-bob motion-reduce:animate-none">
          <NibirFace className="size-[52px] lg:size-[62px]" />
        </span>
        <span
          className={cn(
            "rounded-[10px] px-2.5 py-px text-[13px] font-bold",
            nibir.picking ? "bg-primary text-primary-foreground" : "bg-foreground text-background"
          )}
        >
          {labels.name}
        </span>
      </button>

      {/* ঘরের নিজের কথার box থাকলে (Q-03 হাতে লিখুন) ভাসমান panel না */}
      {activePin && !activePin.inline && <NibirPanel key={activePin.targetId} pin={activePin} labels={labels} />}
    </>
  );
}

function NibirPanel({ pin, labels }: { pin: ReturnType<typeof getNibir>["pins"][number]; labels: NibirMascotLabels }) {
  const [text, setText] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const titleId = `nibir-title-${pin.n}`;

  // খুললেই লেখার ঘরে focus (DOM-এর কাজ, setState না)
  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const close = () => {
    closeNibir();
    document.querySelector<HTMLElement>(`[data-nibir-target="${CSS.escape(pin.targetId)}"]`)?.scrollIntoView({ block: "nearest" });
  };

  return (
    <section
      role="dialog"
      aria-labelledby={titleId}
      onKeyDown={(event) => {
        if (event.key === "Escape") close();
      }}
      className="fixed right-3 bottom-[100px] z-40 flex max-h-[min(460px,calc(100dvh-180px))] w-[min(380px,calc(100vw-24px))] flex-col rounded-2xl border bg-card shadow-xl animate-in fade-in-0 slide-in-from-bottom-2 motion-reduce:animate-none lg:right-6"
    >
      <header className="flex items-center gap-2 border-b py-2 pr-2 pl-3">
        <NibirFace className="size-7" />
        <h2 id={titleId} className="min-w-0 flex-1 truncate font-bold">
          {labels.panelTitle} <span className="font-normal text-muted-foreground">· {pin.label}</span>
        </h2>
        <span className="rounded-full bg-foreground px-2 text-[13px] font-bold text-background">{pin.n}</span>
        <button
          type="button"
          onClick={close}
          aria-label={labels.close}
          className={cn("flex size-11 items-center justify-center rounded-lg hover:bg-muted", focusRing)}
        >
          <XIcon aria-hidden="true" className="size-5" />
        </button>
      </header>

      <ol aria-live="polite" className="flex min-h-24 flex-1 flex-col gap-2 overflow-y-auto p-3 text-[15px]">
        {pin.messages.length === 0 && <li className="text-sm text-muted-foreground">{labels.empty}</li>}
        {pin.messages.map((message) => (
          <li
            key={message.id}
            className={cn(
              "max-w-[85%] rounded-[10px] px-3 py-2",
              message.from === "me" ? "self-end bg-primary text-primary-foreground" : "self-start bg-muted"
            )}
          >
            {message.text}
          </li>
        ))}
        {pin.thinking && <li className="self-start text-sm text-muted-foreground">{labels.thinking}</li>}
      </ol>

      <form
        onSubmit={(event) => {
          event.preventDefault();
          sendToNibir(pin.targetId, text, labels.reply);
          setText("");
        }}
        className="flex items-center gap-2 border-t p-2.5"
      >
        <input
          ref={inputRef}
          value={text}
          onChange={(event) => setText(event.target.value)}
          aria-label={labels.inputLabel}
          placeholder={labels.placeholder}
          className="min-h-11 min-w-0 flex-1 rounded-[10px] border border-input bg-background px-3 text-[15px] outline-none focus-visible:border-primary focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary"
        />
        <button type="submit" disabled={pin.thinking || text.trim() === ""} className={cn(filledButton, "px-3.5")}>
          <SendIcon aria-hidden="true" className="size-[18px]" />
          <span className="sr-only sm:not-sr-only">{labels.send}</span>
        </button>
      </form>
    </section>
  );
}
