"use client";

import { useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import { ImageUpIcon, SendIcon } from "lucide-react";
import { filledButton, focusRing, outlineButton } from "@/components/common/buttons";
import { NibirFace } from "@/components/question-bank/nibir-face";
import { QbTick, qbInputClass } from "@/components/qb-papers/qb-paper-fields";
import { showQbToast } from "@/components/question-bank/qb-toast";
import { cn } from "@/lib/utils";
import { QbAiDialog } from "./qb-ai-dialog";
import { fillText } from "./qb-ai-text";

export type QbAiFigureLabels = {
  title: string;
  hint: string;
  reupload: string;
  source: string;
  result: string;
  clean: string;
  straighten: string;
  nibirTitle: string;
  chips: string[];
  nibirPh: string;
  nibirReply: string;
  alt: string;
  altHint: string;
  altDefault: string;
  altRequired: string;
  place: string;
  cancel: string;
  close: string;
  crop: string;
  corner: string;
  corners: string[];
  uploaded: string;
  sourceLabel: string;
  resultLabel: string;
  /** "প্রশ্ন {n}-এ চিত্র বসানো হলো।" */
  placed: string;
  /** "পাঠান" (নিবিড়ের লেখা) */
  send: string;
};

/** কাটার জায়গা, ছবির % হিসেবে */
type Crop = { left: number; top: number; right: number; bottom: number };
const START: Crop = { left: 8, top: 10, right: 92, bottom: 90 };
const MIN = 20;

// Q06-Figure "ছবি ঠিক করুন" (spec §৮.৩): আসল পাতার ছবি থেকে চিত্র কেটে নেওয়া।
// - বাঁয়ে আসল পাতা: চার কোণা ধরে টেনে (বা কোণে focus করে তীর চিহ্নে) কাটার জায়গা; টানার সময় শুধু CSS variable বদলায়।
// - ডানে "প্রশ্নে যেমন বসবে", তার নিচে দাগ/সোজা করার টিক আর নিবিড়কে বলা (chip বা লিখে)।
// - "ছবি না এলে শিক্ষার্থী যা দেখবে" (alt) না লিখলে বসানো যায় না।
// Mock: ছবি একটা আঁকা বর্তনী (SVG); backend এলে পাতার আসল ছবি, কাটা আর পরিষ্কার করা server-এ।
export function QbAiFigure({
  open,
  onClose,
  onPlace,
  questionText,
  labels: l,
}: {
  open: boolean;
  onClose: () => void;
  onPlace: () => void;
  questionText: string;
  labels: QbAiFigureLabels;
}) {
  const [crop, setCrop] = useState<Crop>(START);
  const [clean, setClean] = useState(true);
  const [straight, setStraight] = useState(true);
  const [said, setSaid] = useState("");
  const [talk, setTalk] = useState<{ me: string; nibir: string | null }[]>([]);
  const [alt, setAlt] = useState(l.altDefault);
  const [altError, setAltError] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const drag = useRef<{ corner: number; startX: number; startY: number; crop: Crop } | null>(null);

  const ask = (text: string) => {
    const message = text.trim();
    if (!message) return;
    setTalk((list) => [...list, { me: message, nibir: null }]);
    setSaid("");
    // Mock: একটু পরে নিবিড়ের উত্তর (callback-এ setState, effect-এ না)
    setTimeout(() => setTalk((list) => list.map((entry, index) => (index === list.length - 1 && !entry.nibir ? { ...entry, nibir: l.nibirReply } : entry))), 1000);
  };

  const moveCorner = (corner: number, dx: number, dy: number, from: Crop): Crop => {
    const next = { ...from };
    if (corner === 0 || corner === 2) next.left = Math.min(Math.max(0, from.left + dx), from.right - MIN);
    else next.right = Math.max(Math.min(100, from.right + dx), from.left + MIN);
    if (corner === 0 || corner === 1) next.top = Math.min(Math.max(0, from.top + dy), from.bottom - MIN);
    else next.bottom = Math.max(Math.min(100, from.bottom + dy), from.top + MIN);
    return next;
  };

  // টানার সময় শুধু CSS variable (প্রতি frame-এ setState না, D-39); ছাড়লে state
  const applyVars = (value: Crop) => {
    const box = boxRef.current;
    if (!box) return;
    box.style.setProperty("--l", `${value.left}%`);
    box.style.setProperty("--t", `${value.top}%`);
    box.style.setProperty("--r", `${100 - value.right}%`);
    box.style.setProperty("--b", `${100 - value.bottom}%`);
  };
  const pointerDown = (corner: number) => (event: PointerEvent<HTMLButtonElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { corner, startX: event.clientX, startY: event.clientY, crop };
  };
  const pointerMove = (event: PointerEvent<HTMLButtonElement>) => {
    const state = drag.current;
    const box = boxRef.current?.getBoundingClientRect();
    if (!state || !box) return;
    applyVars(moveCorner(state.corner, ((event.clientX - state.startX) / box.width) * 100, ((event.clientY - state.startY) / box.height) * 100, state.crop));
  };
  const pointerUp = (event: PointerEvent<HTMLButtonElement>) => {
    const state = drag.current;
    const box = boxRef.current?.getBoundingClientRect();
    drag.current = null;
    if (!state || !box) return;
    setCrop(moveCorner(state.corner, ((event.clientX - state.startX) / box.width) * 100, ((event.clientY - state.startY) / box.height) * 100, state.crop));
  };
  const keyMove = (corner: number) => (event: KeyboardEvent<HTMLButtonElement>) => {
    const step = event.shiftKey ? 10 : 2;
    const delta = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[event.key];
    if (!delta) return;
    event.preventDefault();
    const next = moveCorner(corner, delta[0], delta[1], crop);
    applyVars(next);
    setCrop(next);
  };

  const place = () => {
    if (!alt.trim()) {
      setAltError(true);
      document.getElementById("qb-ai-fig-alt")?.focus();
      return;
    }
    onPlace();
  };

  const style = { "--l": `${crop.left}%`, "--t": `${crop.top}%`, "--r": `${100 - crop.right}%`, "--b": `${100 - crop.bottom}%` } as CSSProperties;
  const corners = [
    "top-(--t) left-(--l) -translate-x-1/2 -translate-y-1/2 cursor-nwse-resize",
    "top-(--t) right-(--r) translate-x-1/2 -translate-y-1/2 cursor-nesw-resize",
    "bottom-(--b) left-(--l) -translate-x-1/2 translate-y-1/2 cursor-nesw-resize",
    "bottom-(--b) right-(--r) translate-x-1/2 translate-y-1/2 cursor-nwse-resize",
  ];

  return (
    <QbAiDialog open={open} onClose={onClose} title={l.title} description={l.hint} closeLabel={l.close} wide>
      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" className={outlineButton} onClick={() => fileRef.current?.click()}>
          <ImageUpIcon aria-hidden="true" className="size-[18px]" />
          {l.reupload}
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          hidden
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) showQbToast(fillText(l.uploaded, { name: file.name }));
            event.target.value = "";
          }}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <section aria-label={l.source} className="flex flex-col gap-2">
          <h3 className="text-sm font-semibold text-muted-foreground">{l.source}</h3>
          <div className="rounded-[10px] border bg-background p-3 text-sm leading-relaxed">
            <p className="mb-2">{questionText}</p>
            <div ref={boxRef} style={style} className="relative touch-none select-none">
              <Circuit label={l.sourceLabel} className="w-full" />
              {/* কাটার বাইরে আবছা, ভেতরে দাগ */}
              <span aria-hidden="true" className="pointer-events-none absolute inset-0 bg-foreground/25 [clip-path:polygon(0_0,100%_0,100%_100%,0_100%,0_var(--t),var(--l)_var(--t),var(--l)_calc(100%-var(--b)),calc(100%-var(--r))_calc(100%-var(--b)),calc(100%-var(--r))_var(--t),0_var(--t))]" />
              <span
                role="img"
                aria-label={l.crop}
                className="pointer-events-none absolute top-(--t) right-(--r) bottom-(--b) left-(--l) border-2 border-dashed border-primary"
              />
              {corners.map((position, index) => (
                <button
                  key={index}
                  type="button"
                  aria-label={fillText(l.corner, { corner: l.corners[index] })}
                  onPointerDown={pointerDown(index)}
                  onPointerMove={pointerMove}
                  onPointerUp={pointerUp}
                  onKeyDown={keyMove(index)}
                  className={cn("absolute flex size-11 items-center justify-center", position, focusRing)}
                >
                  <span aria-hidden="true" className="size-4 rounded-full border-2 border-primary bg-background" />
                </button>
              ))}
            </div>
          </div>
        </section>

        <section aria-label={l.result} className="flex flex-col gap-2">
          <h3 className="text-sm font-semibold text-muted-foreground">{l.result}</h3>
          <div className="flex items-center justify-center overflow-hidden rounded-[10px] border bg-background p-3">
            {/* কাটা অংশটুকু বড় করে: viewBox বদলে (ছবির মাপ 300 × 180) */}
            <Circuit
              label={l.resultLabel}
              className={cn("w-full max-w-[360px]", !clean && "opacity-80")}
              viewBox={`${(crop.left / 100) * 300} ${(crop.top / 100) * 180} ${((crop.right - crop.left) / 100) * 300} ${((crop.bottom - crop.top) / 100) * 180}`}
              marks={!clean}
              tilt={!straight}
            />
          </div>
          <QbTick checked={clean} onChange={setClean}>
            {l.clean}
          </QbTick>
          <QbTick checked={straight} onChange={setStraight}>
            {l.straighten}
          </QbTick>

          <div role="group" aria-label={l.nibirTitle} className="flex flex-col gap-2 rounded-[10px] border bg-muted/40 p-3">
            <p className="flex items-center gap-2 text-[15px] font-bold">
              <NibirFace className="size-7" />
              {l.nibirTitle}
            </p>
            <div className="flex flex-wrap gap-2">
              {l.chips.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => ask(chip)}
                  className={cn("min-h-11 rounded-full border bg-background px-3.5 text-sm hover:border-primary", focusRing)}
                >
                  {chip}
                </button>
              ))}
            </div>
            {talk.length > 0 && (
              <ol aria-live="polite" className="flex flex-col gap-1.5 text-sm">
                {talk.map((entry, index) => (
                  <li key={index} className="flex flex-col gap-1.5">
                    <span className="self-end rounded-[10px] bg-primary px-3 py-1.5 text-primary-foreground">{entry.me}</span>
                    {entry.nibir && <span className="self-start rounded-[10px] bg-background px-3 py-1.5">{entry.nibir}</span>}
                  </li>
                ))}
              </ol>
            )}
            <form
              onSubmit={(event) => {
                event.preventDefault();
                ask(said);
              }}
              className="flex items-center gap-2"
            >
              <input
                value={said}
                onChange={(event) => setSaid(event.target.value)}
                aria-label={l.nibirTitle}
                placeholder={l.nibirPh}
                className={cn(qbInputClass, "flex-1")}
              />
              <button type="submit" disabled={!said.trim()} className={cn(filledButton, "shrink-0 px-3.5")} aria-label={l.send}>
                <SendIcon aria-hidden="true" className="size-[18px]" />
              </button>
            </form>
          </div>
        </section>
      </div>

      <label className="flex flex-col gap-1.5 text-sm font-semibold">
        <span>
          {l.alt} <span className="text-destructive">*</span>
        </span>
        <input
          id="qb-ai-fig-alt"
          value={alt}
          onChange={(event) => {
            setAlt(event.target.value);
            if (event.target.value.trim()) setAltError(false);
          }}
          required
          aria-invalid={altError || undefined}
          aria-describedby="qb-ai-fig-alt-hint"
          className={cn(qbInputClass, "font-normal", altError && "border-destructive")}
        />
        <span id="qb-ai-fig-alt-hint" className={cn("text-[13px] font-normal", altError ? "text-destructive" : "text-muted-foreground")}>
          {altError ? l.altRequired : l.altHint}
        </span>
      </label>

      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" className={outlineButton} onClick={onClose}>
          {l.cancel}
        </button>
        <button type="button" className={filledButton} onClick={place}>
          {l.place}
        </button>
      </div>
    </QbAiDialog>
  );
}

/** Mock বর্তনী: ব্যাটারি E, R₁ শ্রেণিতে, R₂ ও R₃ সমান্তরালে (রং লেখার রং থেকে, dark-এও চলে) */
function Circuit({
  label,
  className,
  viewBox = "0 0 300 180",
  marks = false,
  tilt = false,
}: {
  label: string;
  className?: string;
  viewBox?: string;
  marks?: boolean;
  tilt?: boolean;
}) {
  const resistor = (x: number, y: number, vertical = false) =>
    vertical ? (
      <path d={`M${x} ${y} l0 6 l-6 4 l12 6 l-12 6 l12 6 l-12 6 l6 4 l0 6`} />
    ) : (
      <path d={`M${x} ${y} l6 0 l4 -6 l6 12 l6 -12 l6 12 l6 -12 l4 6 l6 0`} />
    );
  return (
    <svg role="img" aria-label={label} viewBox={viewBox} preserveAspectRatio="xMidYMid meet" className={className}>
      <g transform={tilt ? "rotate(-2 150 90)" : undefined} className="fill-none stroke-foreground" strokeWidth="2" strokeLinejoin="round">
        <path d="M40 40 H100" />
        {resistor(100, 40)}
        <path d="M144 40 H200 V60" />
        <path d="M200 60 H170 V70 M200 60 H230 V70" />
        {resistor(170, 70, true)}
        {resistor(230, 70, true)}
        <path d="M170 114 V130 H230 V114 M200 130 V150 H40 V100" />
        <path d="M40 40 V80" />
        <path d="M28 80 H52 M33 88 H47" strokeWidth="3" />
        <path d="M40 88 V100" />
      </g>
      <g className="fill-foreground text-[13px]">
        <text x="14" y="88">E</text>
        <text x="112" y="28">R₁</text>
        <text x="148" y="96">R₂</text>
        <text x="244" y="96">R₃</text>
      </g>
      {marks && (
        <g className="fill-muted-foreground/40">
          <circle cx="80" cy="120" r="6" />
          <circle cx="260" cy="30" r="4" />
          <rect x="120" y="150" width="60" height="5" rx="2" />
        </g>
      )}
    </svg>
  );
}
