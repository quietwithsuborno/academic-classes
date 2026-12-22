"use client";

import { useEffect, useRef, useState, type ClipboardEvent, type KeyboardEvent, type PointerEvent } from "react";
import { Dialog } from "radix-ui";
import { CheckIcon, ClipboardPasteIcon, ImageIcon, XIcon } from "lucide-react";
import { filledButton, focusRing, outlineButton } from "@/components/common/buttons";
import { qbWriteSettings } from "@/config/site";
import { QB_FIGURE_ALT_MAX, type QbFigure } from "@/lib/qb-figure";
import {
  QB_CROP_FULL,
  qbCanvasBlob,
  qbDrawCanvas,
  qbLoadImage,
  qbMoveCrop,
  qbRenderFigure,
  type QbCrop,
  type QbCropHandle,
} from "@/lib/qb-image";
import { cn } from "@/lib/utils";

// Q-03 "ছবি বা গ্রাফ বসান" dialog (Q3-5, wireframe Q03-Graph, spec §২.৫)।
// - উপরে কোথা থেকে আনবেন: স্ক্রিনশট পেস্ট (Ctrl + V), বইয়ের পাতা থেকে কেটে নিন, কম্পিউটার থেকে (`aria-pressed`)।
//   Dialog-এর যেকোনো জায়গায় Ctrl + V দিলেও ছবি আসে; ঘরে সরাসরি ছবি পেস্ট/টেনে আনলে এই dialog সেই ছবি নিয়ে খোলে।
// - ছবি এলে বাঁয়ে আসল ছবি আর কাটার ঘর (চার কোণ টেনে, ঘরের ভেতর টেনে সরানো; কোণ keyboard-এর তীর দিয়েও),
//   ডানে "প্রশ্নে যেমন বসবে" (কাটা + পরিষ্কার), নিচে টিক দুটো আর "ছবি না এলে শিক্ষার্থী যা দেখবে"।
// - গ্রাফ বইয়ে যেমন, হুবহু তেমন (D-247, D-251): ছবিই বসে, নতুন করে আঁকা হয় না।
// - টানার সময় প্রতি নড়াচড়ায় state বদলায় না (D-39): ঘরের মাপ CSS variable-এ সরাসরি, ছাড়লে একবার state।
// - Mock: ছবি browser-এর বাইরে যায় না (`blob:` ঠিকানা, পাতা বন্ধ হলে হারায়)। Backend এলে "প্রশ্নে বসান"-এ upload,
//   সাথে "সোজা করুন" টিক; ফেরত ঠিকানা ঘরে বসে (`src/lib/qb-figure.ts`)।

export type QbFigLabels = {
  button: string;
  title: string;
  editTitle: string;
  close: string;
  sources: string;
  paste: string;
  book: string;
  computer: string;
  pasteZone: string;
  pasteHint: string;
  bookPick: string;
  bookHint: string;
  computerPick: string;
  computerHint: string;
  sourceBook: string;
  sourceOther: string;
  corners: string[];
  moveFrame: string;
  another: string;
  result: string;
  clean: string;
  straighten: string;
  alt: string;
  altPlaceholder: string;
  note: string;
  cancel: string;
  insert: string;
  update: string;
  notImage: string;
  noImage: string;
  lost: string;
};

export type QbFigMode = "paste" | "book" | "computer";

/** Dialog খোলার সময়ের অবস্থা (`key` বদলালে ভেতরটা নতুন করে শুরু) */
export type QbFigOpen = {
  key: number;
  mode: QbFigMode;
  source: HTMLCanvasElement | null;
  alt: string;
  /** আগে বসানো ছবি বদলানো হচ্ছে */
  editing: boolean;
  error: string | null;
};

const CORNERS: { handle: Exclude<QbCropHandle, "move">; x: "0%" | "100%"; y: "0%" | "100%"; cursor: string }[] = [
  { handle: "nw", x: "0%", y: "0%", cursor: "cursor-nwse-resize" },
  { handle: "ne", x: "100%", y: "0%", cursor: "cursor-nesw-resize" },
  { handle: "sw", x: "0%", y: "100%", cursor: "cursor-nesw-resize" },
  { handle: "se", x: "100%", y: "100%", cursor: "cursor-nwse-resize" },
];

const cropVars = (crop: QbCrop) =>
  ({
    "--cx": `${crop.x * 100}%`,
    "--cy": `${crop.y * 100}%`,
    "--cw": `${crop.w * 100}%`,
    "--ch": `${crop.h * 100}%`,
  }) as React.CSSProperties;

export function QbFigureDialog({
  state,
  labels,
  onInsert,
  onClose,
  returnFocus,
}: {
  state: QbFigOpen | null;
  labels: QbFigLabels;
  onInsert: (figure: QbFigure) => void;
  onClose: () => void;
  /** বন্ধ হওয়ার পর লেখার ঘরে কার্সর ফেরত (খোলা থাকা অবস্থায় focus trap সেটা আটকে রাখে) */
  returnFocus: () => void;
}) {
  return (
    <Dialog.Root open={state !== null} onOpenChange={(open) => !open && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-[rgb(40_40_40/0.45)] data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0 motion-reduce:animate-none!" />
        <Dialog.Content
          aria-describedby={undefined}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            returnFocus();
          }}
          // শুরুতে পেস্টের ঘরে (Ctrl + V সাথে সাথে চলে); ছবি আগেই থাকলে "ছবি না এলে" লেখার ঘরে
          onOpenAutoFocus={(event) => {
            const start = document.getElementById("qb-fig-paste") ?? document.getElementById("qb-fig-alt");
            if (!start) return;
            event.preventDefault();
            start.focus();
          }}
          className="fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-32px)] w-[calc(100%-32px)] max-w-[900px] -translate-x-1/2 -translate-y-1/2 flex-col gap-4 overflow-y-auto rounded-2xl border bg-card p-5 text-card-foreground shadow-lg data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0 motion-reduce:animate-none! md:p-6"
        >
          <div className="flex items-center justify-between gap-3">
            <Dialog.Title className="text-lg font-bold">{state?.editing ? labels.editTitle : labels.title}</Dialog.Title>
            <Dialog.Close
              aria-label={labels.close}
              className={cn("inline-flex size-11 shrink-0 items-center justify-center rounded-[10px] border hover:bg-accent", focusRing)}
            >
              <XIcon aria-hidden="true" className="size-5" />
            </Dialog.Close>
          </div>
          {state && <FigurePanel key={state.key} initial={state} labels={labels} onInsert={onInsert} onCancel={onClose} />}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function FigurePanel({
  initial,
  labels: l,
  onInsert,
  onCancel,
}: {
  initial: QbFigOpen;
  labels: QbFigLabels;
  onInsert: (figure: QbFigure) => void;
  onCancel: () => void;
}) {
  const s = qbWriteSettings;
  const [mode, setMode] = useState<QbFigMode>(initial.mode);
  const [source, setSource] = useState<HTMLCanvasElement | null>(initial.source);
  const [crop, setCrop] = useState<QbCrop>(QB_CROP_FULL);
  const [clean, setClean] = useState(true);
  const [straighten, setStraighten] = useState(true);
  const [alt, setAlt] = useState(initial.alt);
  const [error, setError] = useState<string | null>(initial.error);
  const [busy, setBusy] = useState(false);

  const sourceCanvas = useRef<HTMLCanvasElement>(null);
  const resultCanvas = useRef<HTMLCanvasElement>(null);
  const frameBox = useRef<HTMLDivElement>(null);
  /** টানা চলছে: কোথা থেকে শুরু, আর এখনকার মাপ (ছাড়লে state-এ) */
  const drag = useRef<{ handle: QbCropHandle; x: number; y: number; width: number; height: number; from: QbCrop; live: QbCrop } | null>(null);

  // মূল ছবি বাঁয়ের canvas-এ, আর কাটা/পরিষ্কার অংশ ডানের canvas-এ (শুধু আঁকা, state বদলায় না)
  useEffect(() => {
    if (source && sourceCanvas.current) qbDrawCanvas(source, sourceCanvas.current);
  }, [source]);
  useEffect(() => {
    // টিক বন্ধ (admin) হলে পরিষ্কার চালু ধরে
    if (source && resultCanvas.current) qbRenderFigure(source, crop, s.showFigureCleanup ? clean : true, resultCanvas.current);
  }, [source, crop, clean, s.showFigureCleanup]);

  const take = async (file: File | null | undefined, from: QbFigMode) => {
    if (!file) return;
    setError(null);
    const canvas = await qbLoadImage(file, s.figureMaxSide);
    if (!canvas) {
      setError(l.notImage);
      return;
    }
    setMode(from);
    setCrop(QB_CROP_FULL);
    setSource(canvas);
  };

  const onPaste = (event: ClipboardEvent<HTMLDivElement>) => {
    // dialog-এর লেখার ঘরে (ছবি না এলে …) সাধারণ লেখা পেস্ট যেমন চলে তেমন
    const file = [...event.clipboardData.files].find((item) => item.type.startsWith("image/"));
    if (file) {
      event.preventDefault();
      void take(file, source ? mode : "paste");
    } else if (!(event.target instanceof HTMLInputElement)) {
      setError(l.noImage);
    }
  };

  const chooseMode = (next: QbFigMode) => {
    setMode(next);
    setSource(null);
    setError(null);
  };

  // ---------- কাটার ঘর টানা ----------
  const applyLive = (value: QbCrop) => {
    const box = frameBox.current;
    if (!box) return;
    for (const [key, css] of Object.entries(cropVars(value))) box.style.setProperty(key, css as string);
  };

  // ঘরের উপর একই handler: কোণের বোতাম থেকে এলে সেই কোণ (`data-handle`), নইলে পুরো ঘর সরানো
  const startDrag = (event: PointerEvent<HTMLElement>) => {
    const box = frameBox.current?.getBoundingClientRect();
    if (!box || event.button !== 0) return;
    const handle = ((event.target as Element).closest("[data-handle]")?.getAttribute("data-handle") ?? "move") as QbCropHandle;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { handle, x: event.clientX, y: event.clientY, width: box.width, height: box.height, from: crop, live: crop };
  };
  const moveDrag = (event: PointerEvent<HTMLElement>) => {
    const current = drag.current;
    if (!current) return;
    current.live = qbMoveCrop(current.from, current.handle, (event.clientX - current.x) / current.width, (event.clientY - current.y) / current.height);
    applyLive(current.live);
  };
  const endDrag = () => {
    const current = drag.current;
    if (!current) return;
    drag.current = null;
    setCrop(current.live);
  };
  const nudge = (handle: QbCropHandle, event: KeyboardEvent<HTMLElement>) => {
    const step = event.shiftKey ? 0.1 : 0.02;
    const move = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[event.key];
    if (!move) return;
    event.preventDefault();
    setCrop(qbMoveCrop(crop, handle, move[0], move[1]));
  };

  const insert = async () => {
    const canvas = resultCanvas.current;
    if (!source || !canvas) return;
    setBusy(true);
    const blob = await qbCanvasBlob(canvas);
    setBusy(false);
    if (!blob) {
      setError(l.notImage);
      return;
    }
    // "সোজা করুন" (straighten) backend এলে upload-এর সাথে যাবে; mock-এ কিছু হয় না (`qb-image.ts` দেখো)
    onInsert({ src: URL.createObjectURL(blob), alt: alt.trim() });
  };

  const modeButton = (value: QbFigMode, text: string) => (
    <button
      type="button"
      aria-pressed={mode === value}
      onClick={() => chooseMode(value)}
      className={cn(
        "min-h-11 rounded-[10px] border-[1.5px] px-4 text-[15px] font-medium whitespace-nowrap hover:bg-accent aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:font-bold aria-pressed:text-primary-foreground",
        focusRing
      )}
    >
      {text}
    </button>
  );

  const picker = (text: string, hint: string, capture?: boolean) => (
    <div className="flex flex-wrap items-center gap-3 rounded-[10px] border-2 border-dashed bg-muted/40 p-5">
      <ImageIcon aria-hidden="true" className="size-7 text-muted-foreground" />
      <p className="min-w-0 flex-1 text-sm text-muted-foreground">{hint}</p>
      <label className={cn(filledButton, "cursor-pointer has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-primary")}>
        {text}
        <input
          type="file"
          accept="image/*"
          capture={capture ? "environment" : undefined}
          className="sr-only"
          onChange={(event) => {
            void take(event.target.files?.[0], mode);
            event.target.value = "";
          }}
        />
      </label>
    </div>
  );

  return (
    <div onPaste={onPaste} className="flex flex-col gap-4">
      <div role="group" aria-label={l.sources} className="flex flex-wrap gap-2">
        {modeButton("paste", l.paste)}
        {modeButton("book", l.book)}
        {modeButton("computer", l.computer)}
      </div>

      {!source &&
        (mode === "paste" ? (
          <div
            id="qb-fig-paste"
            tabIndex={0}
            aria-label={l.pasteZone}
            className={cn("flex flex-wrap items-center gap-3 rounded-[10px] border-2 border-dashed bg-muted/40 p-5", focusRing)}
          >
            <ClipboardPasteIcon aria-hidden="true" className="size-7 text-muted-foreground" />
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="font-semibold">{l.pasteZone}</span>
              <span className="text-sm text-muted-foreground">{l.pasteHint}</span>
            </span>
          </div>
        ) : mode === "book" ? (
          picker(l.bookPick, l.bookHint, true)
        ) : (
          picker(l.computerPick, l.computerHint)
        ))}

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}

      {source && (
        <div className="grid gap-5 md:grid-cols-2">
          <div className="flex min-w-0 flex-col gap-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <p className="flex-1 text-sm font-semibold text-muted-foreground">{mode === "book" ? l.sourceBook : l.sourceOther}</p>
              <button type="button" onClick={() => chooseMode(mode)} className={cn(outlineButton, "min-h-10 px-3 text-sm")}>
                {l.another}
              </button>
            </div>
            <div className="flex justify-center rounded-[10px] border bg-muted p-4">
              {/* ছবির ঠিক উপরে কাটার ঘর: মাপ CSS variable (--cx …) থেকে, ঘরের বাইরেটা ছায়া */}
              <div ref={frameBox} style={cropVars(crop)} className="relative w-fit max-w-full">
                <canvas ref={sourceCanvas} aria-hidden="true" className="block h-auto max-h-[min(50dvh,420px)] w-auto max-w-full" />
                <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
                  <div className="absolute top-(--cy) left-(--cx) h-(--ch) w-(--cw) shadow-[0_0_0_9999px_rgb(0_0_0/0.45)]" />
                </div>
                <div
                  onPointerDown={startDrag}
                  onPointerMove={moveDrag}
                  onPointerUp={endDrag}
                  onPointerCancel={endDrag}
                  title={l.moveFrame}
                  className="absolute top-(--cy) left-(--cx) h-(--ch) w-(--cw) cursor-move touch-none border-2 border-primary"
                >
                  {CORNERS.map((corner, index) => (
                    <button
                      key={corner.handle}
                      type="button"
                      aria-label={l.corners[index]}
                      data-handle={corner.handle}
                      onKeyDown={(event) => nudge(corner.handle, event)}
                      style={{ left: corner.x, top: corner.y }}
                      className={cn("absolute flex size-11 -translate-x-1/2 -translate-y-1/2 touch-none items-center justify-center rounded-md", corner.cursor, focusRing)}
                    >
                      <span aria-hidden="true" className="size-4 rounded-[3px] border-2 border-primary bg-background" />
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div className="flex min-w-0 flex-col gap-1.5">
            <p className="text-sm font-semibold text-muted-foreground">{l.result}</p>
            <div className="flex justify-center rounded-[10px] border p-4">
              <canvas
                ref={resultCanvas}
                role="img"
                aria-label={alt.trim() || l.result}
                className="block h-auto max-h-[min(40dvh,320px)] w-auto max-w-full"
              />
            </div>
            {s.showFigureCleanup && (
              <div className="flex flex-col">
                <label className="inline-flex min-h-11 items-center gap-2.5 text-[15px]">
                  <input type="checkbox" checked={clean} onChange={(event) => setClean(event.target.checked)} className={cn("size-5 accent-primary", focusRing)} />
                  {l.clean}
                </label>
                <label className="inline-flex min-h-11 items-center gap-2.5 text-[15px]">
                  <input
                    type="checkbox"
                    checked={straighten}
                    onChange={(event) => setStraighten(event.target.checked)}
                    className={cn("size-5 accent-primary", focusRing)}
                  />
                  {l.straighten}
                </label>
              </div>
            )}
          </div>
        </div>
      )}

      <div className="flex min-w-0 flex-col gap-1">
        <label htmlFor="qb-fig-alt" className="text-sm font-semibold text-muted-foreground">
          {l.alt}
        </label>
        <input
          id="qb-fig-alt"
          value={alt}
          maxLength={QB_FIGURE_ALT_MAX}
          onChange={(event) => setAlt(event.target.value)}
          placeholder={l.altPlaceholder}
          className={cn("h-11 w-full min-w-0 rounded-[10px] border border-input bg-background px-3 text-[15px]", focusRing)}
        />
        {s.showFigureNote && <p className="text-sm text-muted-foreground">{l.note}</p>}
      </div>

      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" onClick={onCancel} className={outlineButton}>
          {l.cancel}
        </button>
        <button type="button" disabled={!source || busy} onClick={() => void insert()} className={filledButton}>
          <CheckIcon aria-hidden="true" className="size-[18px]" />
          {initial.editing ? l.update : l.insert}
        </button>
      </div>
    </div>
  );
}
