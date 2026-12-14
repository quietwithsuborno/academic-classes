"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import Image from "next/image";
import { Dialog } from "radix-ui";
import { CircleAlertIcon, XIcon } from "lucide-react";
import { filledButton, outlineButton } from "@/components/common/buttons";
import { cn } from "@/lib/utils";
import { setMockAvatar, useMockAvatar } from "./mock-avatar";

export type PhotoDialogLabels = {
  title: string;
  close: string;
  small: string;
  large: string;
  zoom: string;
  move: string;
  choose: string;
  chooseFirst: string;
  google: string;
  rule: string;
  cancel: string;
  save: string;
  errors: { type: string; size: string; read: string; save: string };
};

/** গোল কাটার মাপ (preview-তে, CSS px) আর সেভ হওয়া ছবির মাপ */
const CIRCLE = 200;
const OUTPUT = 192;
const MAX_ZOOM = 3;
const STEP = 12;
const TYPES = ["image/jpeg", "image/png"];

type Source =
  | { kind: "image"; src: string; objectUrl: boolean }
  | { kind: "google" }
  | { kind: "none" };

type Size = { width: number; height: number };
type Offset = { x: number; y: number };

/** ছবি গোলটা পুরো ঢেকে রাখে, তাই কতটা সরানো যায় তার সীমা */
function clamp(offset: Offset, size: Size | null, zoom: number): Offset {
  if (!size) return { x: 0, y: 0 };
  const base = Math.max(CIRCLE / size.width, CIRCLE / size.height) * zoom;
  const maxX = Math.max(0, (size.width * base - CIRCLE) / 2);
  const maxY = Math.max(0, (size.height * base - CIRCLE) / 2);
  return { x: Math.min(maxX, Math.max(-maxX, offset.x)), y: Math.min(maxY, Math.max(-maxY, offset.y)) };
}

// "ছবি বদলাও" popup (PF-B07, wireframe 11/12): গোল জায়গায় ছবি, টেনে বা তীর চিহ্নে সরানো, নিচের দাগে ছোট-বড়।
// "অন্য ছবি বাছো" (JPG/PNG, সর্বোচ্চ ৫ MB), "Google-এর ছবি দাও" (আগের ছবিতে ফেরা; mock-এ Google-এর ছবি নেই, তাই
// নামের অক্ষর)। "সেভ করো"-তে গোল অংশটা ১৯২px-এ কেটে রাখা হয় (mock-এ এই browser-এ, `mock-avatar.ts`)।
// টানার সময় প্রতি নড়াচড়ায় setState না, সরাসরি transform (D-39); ছেড়ে দিলে একবার।
export function PhotoDialog({
  userId,
  name,
  labels,
  maxBytes,
  onClose,
}: {
  userId: string;
  name: string;
  labels: PhotoDialogLabels;
  maxBytes: number;
  onClose: () => void;
}) {
  const current = useMockAvatar(userId);
  const [source, setSource] = useState<Source>(() =>
    current ? { kind: "image", src: current, objectUrl: false } : { kind: "none" }
  );
  const [size, setSize] = useState<Size | null>(null);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState<Offset>({ x: 0, y: 0 });
  const [changed, setChanged] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const imageRef = useRef<HTMLImageElement | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const drag = useRef<{ startX: number; startY: number; from: Offset; now: Offset } | null>(null);

  // বাছা file-এর অস্থায়ী URL বন্ধ হলে ছেড়ে দেওয়া
  useEffect(() => {
    if (source.kind !== "image" || !source.objectUrl) return;
    const url = source.src;
    return () => URL.revokeObjectURL(url);
  }, [source]);

  const scale = size ? Math.max(CIRCLE / size.width, CIRCLE / size.height) * zoom : 1;
  const transform = (value: Offset) => `translate(-50%, -50%) translate(${value.x}px, ${value.y}px)`;

  const chooseFile = (file: File | undefined) => {
    if (!file) return;
    if (!TYPES.includes(file.type)) return setError(labels.errors.type);
    if (file.size > maxBytes) return setError(labels.errors.size);
    setError(null);
    setSize(null);
    setZoom(1);
    setOffset({ x: 0, y: 0 });
    setChanged(true);
    setSource({ kind: "image", src: URL.createObjectURL(file), objectUrl: true });
  };

  const move = (next: Offset) => {
    setOffset(clamp(next, size, zoom));
    setChanged(true);
  };

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (source.kind !== "image" || !size) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { startX: event.clientX, startY: event.clientY, from: offset, now: offset };
  };
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const state = drag.current;
    if (!state || !imageRef.current) return;
    state.now = clamp(
      { x: state.from.x + event.clientX - state.startX, y: state.from.y + event.clientY - state.startY },
      size,
      zoom
    );
    imageRef.current.style.transform = transform(state.now);
  };
  const onPointerUp = () => {
    const state = drag.current;
    drag.current = null;
    if (state) move(state.now);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const delta: Record<string, Offset> = {
      ArrowLeft: { x: -STEP, y: 0 },
      ArrowRight: { x: STEP, y: 0 },
      ArrowUp: { x: 0, y: -STEP },
      ArrowDown: { x: 0, y: STEP },
    };
    const step = delta[event.key];
    if (!step) return;
    event.preventDefault();
    move({ x: offset.x + step.x, y: offset.y + step.y });
  };

  const save = () => {
    if (source.kind === "google") {
      if (!setMockAvatar(userId, null)) return setError(labels.errors.save);
      return onClose();
    }
    const image = imageRef.current;
    if (source.kind !== "image" || !image || !size) return onClose();
    const canvas = document.createElement("canvas");
    canvas.width = OUTPUT;
    canvas.height = OUTPUT;
    const context = canvas.getContext("2d");
    if (!context) return setError(labels.errors.save);
    const k = OUTPUT / CIRCLE;
    const width = size.width * scale * k;
    const height = size.height * scale * k;
    context.drawImage(image, (OUTPUT - width) / 2 + offset.x * k, (OUTPUT - height) / 2 + offset.y * k, width, height);
    if (!setMockAvatar(userId, canvas.toDataURL("image/jpeg", 0.85))) return setError(labels.errors.save);
    onClose();
  };

  const hasImage = source.kind === "image";

  return (
    <Dialog.Root open onOpenChange={(open) => !open && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[70] bg-black/50 data-[state=open]:animate-in data-[state=open]:fade-in-0 motion-reduce:animate-none!" />
        <Dialog.Content
          aria-describedby="photo-rule"
          className="fixed top-1/2 left-1/2 z-[70] flex max-h-[calc(100dvh-24px)] w-[calc(100%-20px)] max-w-[460px] -translate-1/2 flex-col gap-4 overflow-y-auto rounded-2xl border bg-background p-5 outline-none data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95 motion-reduce:animate-none! md:p-6"
        >
          <div className="flex items-center justify-between gap-3">
            <Dialog.Title className="text-xl font-bold">{labels.title}</Dialog.Title>
            <Dialog.Close
              aria-label={labels.close}
              className="flex size-11 items-center justify-center rounded-lg border transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <XIcon aria-hidden="true" className="size-5" />
            </Dialog.Close>
          </div>

          <div className="flex h-[260px] items-center justify-center overflow-hidden rounded-xl bg-muted">
            <div
              tabIndex={hasImage ? 0 : -1}
              role={hasImage ? "group" : undefined}
              aria-label={hasImage ? labels.move : undefined}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerUp}
              onKeyDown={hasImage ? onKeyDown : undefined}
              style={{ width: CIRCLE, height: CIRCLE }}
              className={cn(
                "relative shrink-0 touch-none overflow-hidden rounded-full border-[3px] border-background bg-secondary shadow-[0_0_0_2px_var(--color-primary)] select-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary",
                hasImage && size && "cursor-grab active:cursor-grabbing"
              )}
            >
              {hasImage ? (
                // src blob/data URL, তাই optimization ছাড়া (`unoptimized`); আসল মাপ onLoad থেকে (কাটার হিসাব)
                <Image
                  ref={imageRef}
                  src={source.src}
                  alt=""
                  unoptimized
                  width={size?.width ?? CIRCLE}
                  height={size?.height ?? CIRCLE}
                  draggable={false}
                  onLoad={(event) =>
                    setSize({ width: event.currentTarget.naturalWidth, height: event.currentTarget.naturalHeight })
                  }
                  onError={() => {
                    setSource({ kind: "none" });
                    setError(labels.errors.read);
                  }}
                  style={{
                    width: size ? size.width * scale : "100%",
                    height: size ? size.height * scale : "100%",
                    transform: transform(offset),
                  }}
                  className="absolute top-1/2 left-1/2 max-w-none"
                />
              ) : (
                <span
                  aria-hidden="true"
                  className="grid size-full place-items-center text-6xl font-semibold text-secondary-foreground"
                >
                  {name.charAt(0)}
                </span>
              )}
            </div>
          </div>

          <label className="flex items-center gap-3 text-sm text-muted-foreground">
            <span>{labels.small}</span>
            <input
              type="range"
              min={1}
              max={MAX_ZOOM}
              step={0.01}
              value={zoom}
              disabled={!hasImage || !size}
              aria-label={labels.zoom}
              onChange={(event) => {
                const next = Number(event.target.value);
                setZoom(next);
                setOffset((value) => clamp(value, size, next));
                setChanged(true);
              }}
              className="h-11 flex-1 cursor-pointer accent-primary disabled:cursor-not-allowed disabled:opacity-50"
            />
            <span>{labels.large}</span>
          </label>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="min-h-11 rounded-md px-1 text-[15px] font-semibold text-primary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-primary"
            >
              {hasImage || current ? labels.choose : labels.chooseFirst}
            </button>
            <button
              type="button"
              onClick={() => {
                setError(null);
                setSource({ kind: "google" });
                setChanged(true);
              }}
              disabled={source.kind === "google" || (!current && !hasImage)}
              className="min-h-11 rounded-md px-1 text-[15px] font-semibold text-primary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-primary disabled:text-muted-foreground disabled:no-underline"
            >
              {labels.google}
            </button>
            <input
              ref={fileRef}
              type="file"
              accept={TYPES.join(",")}
              tabIndex={-1}
              aria-hidden="true"
              className="sr-only"
              onChange={(event) => {
                chooseFile(event.target.files?.[0]);
                event.target.value = "";
              }}
            />
          </div>

          <p id="photo-rule" className="text-[13px] text-muted-foreground">
            {labels.rule}
          </p>
          {error && (
            <p role="alert" className="flex items-center gap-2 text-sm font-semibold text-destructive">
              <CircleAlertIcon aria-hidden="true" className="size-4 shrink-0" />
              {error}
            </p>
          )}

          <div className="flex gap-3">
            <Dialog.Close className={cn(outlineButton, "flex-1")}>{labels.cancel}</Dialog.Close>
            <button type="button" onClick={save} disabled={!changed} className={cn(filledButton, "flex-1")}>
              {labels.save}
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
