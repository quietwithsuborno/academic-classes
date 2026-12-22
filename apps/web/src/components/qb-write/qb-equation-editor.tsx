"use client";

import { useEffect, useState, useTransition, type ClipboardEvent, type MouseEvent } from "react";
import { Tabs } from "radix-ui";
import { ChevronLeftIcon, ChevronRightIcon, ImageIcon, Maximize2Icon, SendIcon, Trash2Icon } from "lucide-react";
import { filledButton, focusRing, outlineButton } from "@/components/common/buttons";
import { qbMathFromImage, qbMathFromText } from "@/lib/mock-data/question-bank-math-actions";
import {
  QB_MATH_BOXES,
  QB_MATH_SYMBOLS,
  QB_MATH_TEMPLATES,
  qbMathBox,
  qbMathInsert,
  qbMathIsBlank,
  qbMathLeaves,
  qbMathNormalize,
  qbMathMatrixAt,
  qbMathRemove,
  qbMathResize,
  qbMathSetText,
  qbMathTextAt,
  qbMathToMathML,
  type QbMathPath,
  type QbMathRow,
} from "@/lib/qb-math";
import { cn } from "@/lib/utils";

// Q-03 সমীকরণ বসানো (Q3-4, wireframe Q03-Inline-Eq ঘরের নিচে ছোট, Q03-Equation / Eq-Photo / Eq-Buttons বড় করে)।
// তিন উপায়ের tab: লিখে বলুন, ছবি থেকে, চিহ্নের তালিকা। সবার নিচে একই "দেখতে যেমন হবে" (MathML)।
// দেখার ভেতরে যেকোনো সংখ্যা/অক্ষরের ঘরে চাপলে সেটা নিচের ছোট লেখার ঘরে আসে, সেখানে বদলানো যায়
// (keyboard-এ আগের/পরের ঘর বোতাম)। চিহ্নের বোতাম নির্বাচিত ঘরের পরে বাক্স বসায় বা চিহ্ন যোগ করে।
// LaTeX বা অন্য কোনো লেখা-রূপ কোথাও দেখায় না (D-248)।

export type QbEqLabels = {
  title: string;
  close: string;
  ways: string;
  speak: string;
  photo: string;
  symbols: string;
  expand: string;
  speakLabel: string;
  speakHint: string;
  speakExamples: string[];
  speakSend: string;
  speakSending: string;
  unclear: string;
  photoPaste: string;
  photoHint: string;
  photoPick: string;
  photoYours: string;
  photoReading: string;
  photoRead: string;
  templates: string;
  templateNames: Record<string, string>;
  boxes: string;
  boxNames: Record<string, string>;
  preview: string;
  previewEmpty: string;
  clickHint: string;
  part: string;
  prev: string;
  next: string;
  remove: string;
  /** Matrix বড়/ছোট (কার্সর matrix-এর ভেতরে থাকলে দেখায়) */
  matrix: { size: string; addRow: string; addCol: string; dropRow: string; dropCol: string; digits: string };
  cancel: string;
  insert: string;
  update: string;
};

export function QbEquationEditor({
  initial,
  editing,
  big,
  labels: l,
  onInsert,
  onCancel,
  onExpand,
}: {
  initial: QbMathRow | null;
  /** আগে বসানো সমীকরণ বদলানো হচ্ছে কিনা (বোতামের লেখা) */
  editing: boolean;
  /** বড় (dialog) রূপ: তৈরি সূত্র দেখায়, "বড় করে খুলুন" নেই */
  big: boolean;
  labels: QbEqLabels;
  onInsert: (row: QbMathRow) => void;
  onCancel: () => void;
  onExpand?: (row: QbMathRow) => void;
}) {
  const [row, setRow] = useState<QbMathRow>(() => qbMathNormalize(initial ?? []));
  const [active, setActive] = useState<QbMathPath>(() => qbMathLeaves(qbMathNormalize(initial ?? [])).at(-1) ?? [0]);
  const [tab, setTab] = useState(initial ? "symbols" : "speak");
  const [spoken, setSpoken] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [photo, setPhoto] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  // ছবির object URL বদলালে/বন্ধ হলে মুক্ত করা
  useEffect(() => () => {
    if (photo) URL.revokeObjectURL(photo);
  }, [photo]);

  const leaves = qbMathLeaves(row);
  const activeKey = active.join(".");
  const at = leaves.findIndex((path) => path.join(".") === activeKey);
  const value = qbMathTextAt(row, active) ?? "";
  const focusPart = () => document.getElementById("qb-eq-part")?.focus();
  const matrix = qbMathMatrixAt(row, active);
  const digit = (value: number | undefined) => String(value ?? "").replace(/\d/g, (d) => l.matrix.digits[Number(d)] ?? d);
  const fillMatrix = (label: string) => label.replace("{r}", digit(matrix?.r)).replace("{c}", digit(matrix?.c));

  const use = (next: QbMathRow) => {
    const normal = qbMathNormalize(next);
    setRow(normal);
    setActive(qbMathLeaves(normal).at(-1) ?? [0]);
  };

  const pick = (event: MouseEvent<HTMLDivElement>) => {
    const target = (event.target as Element).closest("[data-path]");
    if (!target) return;
    setActive(target.getAttribute("data-path")!.split(".").map(Number));
    focusPart();
  };

  const addBox = (id: string) => {
    const item = QB_MATH_BOXES.find((entry) => entry.id === id);
    if (!item) return;
    if (!item.box) {
      setRow(qbMathSetText(row, active, value + (item.symbol ?? "")));
      return;
    }
    const result = qbMathInsert(row, active, qbMathBox(item.box));
    setRow(result.row);
    setActive(result.path);
    focusPart();
  };

  const addSymbol = (symbol: string) => {
    const spaced = /^[+\-−×÷=≠≤≥±→]$/.test(symbol) ? ` ${symbol} ` : symbol;
    setRow(qbMathSetText(row, active, value + spaced));
  };

  const speak = () => {
    setError(null);
    startTransition(async () => {
      const result = await qbMathFromText(spoken);
      if (result.ok) use(result.row);
      else setError(l.unclear);
    });
  };

  const readPhoto = (file: File | null | undefined) => {
    if (!file || !file.type.startsWith("image/")) return;
    setPhoto(URL.createObjectURL(file));
    setError(null);
    startTransition(async () => {
      const result = await qbMathFromImage();
      if (result.ok) use(result.row);
      else setError(l.unclear);
    });
  };

  const onPaste = (event: ClipboardEvent<HTMLDivElement>) => {
    const file = [...event.clipboardData.files].find((item) => item.type.startsWith("image/"));
    if (file) {
      event.preventDefault();
      readPhoto(file);
    }
  };

  const tabClass = cn(
    "min-h-11 rounded-lg px-3 text-sm font-semibold text-muted-foreground data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow-sm",
    focusRing
  );
  const chip = cn(
    "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg border bg-background px-3 text-[15px] hover:bg-accent",
    focusRing
  );

  return (
    <div className="flex flex-col gap-3">
      <Tabs.Root value={tab} onValueChange={setTab} className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Tabs.List aria-label={l.ways} className="inline-flex flex-wrap gap-1 rounded-[10px] bg-muted p-1">
            <Tabs.Trigger value="speak" className={tabClass}>
              {l.speak}
            </Tabs.Trigger>
            <Tabs.Trigger value="photo" className={tabClass}>
              {l.photo}
            </Tabs.Trigger>
            <Tabs.Trigger value="symbols" className={tabClass}>
              {l.symbols}
            </Tabs.Trigger>
          </Tabs.List>
          {onExpand && (
            <button type="button" onClick={() => onExpand(row)} className={cn(chip, "ms-auto border-0 bg-transparent text-primary")}>
              <Maximize2Icon aria-hidden="true" className="size-4" />
              {l.expand}
            </button>
          )}
        </div>

        <Tabs.Content value="speak" className="flex flex-col gap-2 outline-none">
          <label htmlFor="qb-eq-speak" className="text-sm font-semibold">
            {l.speakLabel}
          </label>
          <div className="flex gap-2">
            <input
              id="qb-eq-speak"
              value={spoken}
              onChange={(event) => setSpoken(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  if (spoken.trim()) speak();
                }
              }}
              placeholder={l.speakExamples[0]}
              className={cn("h-11 min-w-0 flex-1 rounded-[10px] border border-input bg-background px-3 text-[15px]", focusRing)}
            />
            <button type="button" onClick={speak} disabled={isPending || !spoken.trim()} className={filledButton}>
              <SendIcon aria-hidden="true" className="size-4" />
              {isPending ? l.speakSending : l.speakSend}
            </button>
          </div>
          {big && (
            <p className="text-sm text-muted-foreground">
              {l.speakHint} {l.speakExamples.slice(1).join(" · ")}
            </p>
          )}
        </Tabs.Content>

        <Tabs.Content value="photo" className="flex flex-col gap-2 outline-none">
          <div
            tabIndex={0}
            onPaste={onPaste}
            aria-label={l.photoPaste}
            className={cn("flex flex-wrap items-center gap-3 rounded-[10px] border-2 border-dashed bg-muted/40 p-4", focusRing)}
          >
            <ImageIcon aria-hidden="true" className="size-6 text-muted-foreground" />
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="font-semibold">{l.photoPaste}</span>
              <span className="text-sm text-muted-foreground">{l.photoHint}</span>
            </span>
            <label className={cn(outlineButton, "cursor-pointer has-focus-visible:outline-2 has-focus-visible:outline-primary")}>
              {l.photoPick}
              <input type="file" accept="image/*" className="sr-only" onChange={(event) => readPhoto(event.target.files?.[0])} />
            </label>
          </div>
          {photo && (
            <div className="flex flex-wrap items-center gap-3 text-sm">
              <span className="font-semibold text-muted-foreground">{l.photoYours}</span>
              {/* browser-এর নিজের ছবি (object URL, server-এ যায় না), তাই <img>/next/image না: পেছনের ছবি হিসেবে */}
              <span
                role="img"
                aria-label={l.photoYours}
                style={{ backgroundImage: `url(${photo})` }}
                className="h-20 w-40 rounded-md border bg-contain bg-center bg-no-repeat"
              />
              <span className="text-muted-foreground" aria-live="polite">
                {isPending ? l.photoReading : l.photoRead}
              </span>
            </div>
          )}
        </Tabs.Content>

        <Tabs.Content value="symbols" className="flex flex-col gap-3 outline-none">
          {big && (
            <div className="flex flex-col gap-2">
              <p className="text-sm font-semibold">{l.templates}</p>
              <ul className="flex flex-wrap gap-2">
                {QB_MATH_TEMPLATES.map((template) => (
                  <li key={template.id}>
                    <button type="button" onClick={() => use(template.row)} className={cn(chip, "flex-col py-2")}>
                      <span aria-hidden="true" className="qb-eq text-lg" dangerouslySetInnerHTML={{ __html: qbMathToMathML(template.row) }} />
                      <span className="text-xs text-muted-foreground">{l.templateNames[template.id]}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className="flex flex-col gap-2">
            {big && <p className="text-sm font-semibold">{l.boxes}</p>}
            <ul className="flex flex-wrap gap-1.5">
              {QB_MATH_BOXES.map((item) => (
                <li key={item.id}>
                  <button type="button" onClick={() => addBox(item.id)} aria-label={l.boxNames[item.id]} title={l.boxNames[item.id]} className={chip}>
                    <span aria-hidden="true" className="font-serif">
                      {item.face}
                    </span>
                    {big && <span className="text-xs text-muted-foreground">{l.boxNames[item.id]}</span>}
                  </button>
                </li>
              ))}
              {QB_MATH_SYMBOLS.map((symbol) => (
                <li key={symbol}>
                  <button type="button" onClick={() => addSymbol(symbol)} className={cn(chip, "min-w-11 px-2 font-serif")}>
                    {symbol}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </Tabs.Content>
      </Tabs.Root>

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}

      {/* দেখতে যেমন হবে: ঘরে চাপলে নির্বাচন */}
      <div className="flex flex-col gap-2 rounded-[10px] border bg-card p-3">
        <p className="text-sm font-semibold text-muted-foreground">{l.preview}</p>
        <div
          onClick={pick}
          role="presentation"
          className="qb-eq qb-eq-editing min-h-12 overflow-x-auto py-1 text-xl"
          dangerouslySetInnerHTML={{ __html: qbMathToMathML(row, { editing: true, active: activeKey }) }}
        />
        <p className="text-xs text-muted-foreground">{qbMathIsBlank(row) ? l.previewEmpty : l.clickHint}</p>
        <div className="flex flex-wrap items-end gap-2">
          <label className="flex min-w-40 flex-1 flex-col gap-1 text-xs font-semibold text-muted-foreground">
            {l.part}
            <input
              id="qb-eq-part"
              value={value}
              onChange={(event) => setRow(qbMathSetText(row, active, event.target.value))}
              className={cn("h-11 rounded-[10px] border border-input bg-background px-3 font-serif text-base text-foreground", focusRing)}
            />
          </label>
          <div className="flex gap-1">
            <button type="button" aria-label={l.prev} disabled={at <= 0} onClick={() => setActive(leaves[at - 1])} className={cn(chip, "min-w-11 px-0 disabled:opacity-40")}>
              <ChevronLeftIcon aria-hidden="true" className="size-5 rtl:rotate-180" />
            </button>
            <button
              type="button"
              aria-label={l.next}
              disabled={at >= leaves.length - 1}
              onClick={() => setActive(leaves[at + 1])}
              className={cn(chip, "min-w-11 px-0 disabled:opacity-40")}
            >
              <ChevronRightIcon aria-hidden="true" className="size-5 rtl:rotate-180" />
            </button>
            {matrix && (
              <div role="group" aria-label={fillMatrix(l.matrix.size)} className="flex flex-wrap items-center gap-1.5">
                <span className="text-sm text-muted-foreground">{fillMatrix(l.matrix.size)}</span>
                {(
                  [
                    [l.matrix.addRow, 1, 0, matrix.r >= 6],
                    [l.matrix.addCol, 0, 1, matrix.c >= 6],
                    [l.matrix.dropRow, -1, 0, matrix.r <= 1],
                    [l.matrix.dropCol, 0, -1, matrix.c <= 1],
                  ] as const
                ).map(([label, dr, dc, off]) => (
                  <button
                    key={label}
                    type="button"
                    disabled={off}
                    onClick={() => {
                      const result = qbMathResize(row, active, dr, dc);
                      if (!result) return;
                      setRow(result.row);
                      setActive(result.path);
                    }}
                    className={cn(chip, "px-3 text-sm disabled:opacity-40")}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
            <button
              type="button"
              aria-label={l.remove}
              onClick={() => {
                const result = qbMathRemove(row, active);
                setRow(result.row);
                setActive(result.path);
              }}
              className={cn(chip, "min-w-11 px-0")}
            >
              <Trash2Icon aria-hidden="true" className="size-[18px]" />
            </button>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" onClick={onCancel} className={outlineButton}>
          {l.cancel}
        </button>
        <button type="button" disabled={qbMathIsBlank(row)} onClick={() => onInsert(row)} className={filledButton}>
          {editing ? l.update : l.insert}
        </button>
      </div>
    </div>
  );
}
