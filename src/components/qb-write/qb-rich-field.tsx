"use client";

import { useEffect, useRef, useState, type ClipboardEvent, type DragEvent, type KeyboardEvent, type MouseEvent } from "react";
import { Dialog } from "radix-ui";
import { ImageIcon, TableIcon, XIcon } from "lucide-react";
import { focusRing, outlineButton } from "@/components/common/buttons";
import { qbWriteSettings } from "@/config/site";
import { qbFigureDecode, qbFigureEncode, type QbFigure } from "@/lib/qb-figure";
import { qbLoadImage } from "@/lib/qb-image";
import { qbMathDecode, qbMathEncode, qbMathToMathML, type QbMathRow } from "@/lib/qb-math";
import { cn } from "@/lib/utils";
import { QbEquationEditor, type QbEqLabels } from "./qb-equation-editor";
import { QbFigureDialog, type QbFigLabels, type QbFigMode, type QbFigOpen } from "./qb-figure-dialog";

// Q-03 প্রতিটা ঘরের editor (Q3-3, spec §২.৫, wireframe Q03-MCQ-এর "অপশন খ")।
// - ঘরে focus এলে মাথায় ছোট toolbar: ফন্ট, মোটা, বাঁকা, নিচে দাগ, উপরে ছোট, নিচে ছোট, টেবিল;
//   ডানে "কার্সর যেখানে, সেখানেই বসবে"। নিবিড় (Q3-6) পরের ধাপে এই সারিতেই।
// - সমীকরণ (Q3-4, wireframe Q03-Inline-Eq): "√x সমীকরণ" চাপলে ঘরের ঠিক নিচে ছোট panel (`QbEquationEditor`),
//   "বড় করে খুলুন" চাপলে dialog। বসে কার্সরের জায়গায়, `<span data-eq contenteditable=false>` হিসেবে (ভেতরে MathML);
//   বসানো সমীকরণে চাপলে আবার panel খোলে, বদলে "বদলান"। Server ভেতরের MathML বাদ দিয়ে শুধু গঠন রাখে, তাই ঘরে
//   লেখা বসানোর পর খালি `data-eq` span-গুলো আবার MathML দিয়ে ভরা হয় (`fillEquations`)।
// - ছবি বা গ্রাফ (Q3-5, wireframe Q03-Graph): toolbar-এর বোতাম, বা ঘরে সরাসরি ছবি পেস্ট/টেনে আনা → dialog
//   (`QbFigureDialog`: কাটা, পরিষ্কার, "ছবি না এলে" লেখা)। বসে কার্সরের জায়গায় `<span data-fig contenteditable=false>`
//   হিসেবে (ভেতরে `<img>` আর "ছবি না এলে" লেখা — ছবি আসা পর্যন্ত বা না এলে লেখাটা দেখায়)। চাপলে আবার dialog।
//   Server ভেতরের `<img>` বাদ দেয়, তাই সমীকরণের মতোই ঘরে বসানোর পর আবার ভরা হয় (`fillEmbeds`)।
// - contenteditable; লেখা `onChange`-এ HTML হয়ে যায়, server `sanitizeQbRich` দিয়ে পরিষ্কার করে।
// - Toolbar ঘরের ভেতরে (focus-within), তাই toolbar-এ গেলেও খোলা থাকে। বোতাম mouse-এ চাপলে ঘরের focus আর
//   কার্সর যায় না (`onMouseDown` preventDefault); keyboard দিয়ে গেলে শেষ কার্সর মনে রাখা থাকে, কাজের আগে ফেরত।
// - Mouse/keyboard দিয়ে বাছা লেখায় B/I/U ইত্যাদি `document.execCommand` দিয়ে (পুরোনো API, কিন্তু সব browser-এ
//   চলে, undo-ও কাজ করে; নতুন package লাগে না)। ফন্ট নিজে span দিয়ে মোড়ানো (execCommand-এর `<font>` না)।
// - Paste আর টেনে আনা: শুধু লেখা (বাইরের রং/ফন্ট/HTML আসে না); ছবি হলে ছবির dialog।

export type QbRichLabels = {
  font: string;
  bold: string;
  italic: string;
  underline: string;
  sup: string;
  sub: string;
  table: string;
  tableRows: string;
  tableCols: string;
  tableInsert: string;
  tableCancel: string;
  hint: string;
  /** ০–৯ (locale-এর অঙ্ক) */
  digits: string;
  equation: string;
  eq: QbEqLabels;
  figure: QbFigLabels;
};

/** ঘরের ভেতরে সমীকরণের span: গঠন থেকে MathML, চাপা যায় কিন্তু ভেতরে লেখা যায় না */
function equationNode(row: QbMathRow) {
  const span = document.createElement("span");
  span.dataset.eq = qbMathEncode(row);
  span.contentEditable = "false";
  span.className = "qb-eq";
  span.innerHTML = qbMathToMathML(row);
  return span;
}

/**
 * ঘরের ভেতরে ছবি: ছবি আসা পর্যন্ত (বা না এলে) "ছবি না এলে শিক্ষার্থী যা দেখবে" লেখা, এলে শুধু ছবি
 * (`data-state` loading → ok / broken, CSS `globals.css`-এর `.qb-fig`)। `fallback`: লেখা খালি থাকলে যা দেখায়।
 */
function figureNode(figure: QbFigure, fallback: string) {
  const span = document.createElement("span");
  span.dataset.fig = qbFigureEncode(figure);
  span.dataset.state = "loading";
  span.contentEditable = "false";
  span.className = "qb-fig";
  span.setAttribute("role", "img");
  span.setAttribute("aria-label", figure.alt || fallback);
  // DOM-এ বানানো (JSX না), browser-এর নিজের ছবি; screen reader পড়ে বাইরের span-এর aria-label
  const image = document.createElement("img");
  image.alt = "";
  image.decoding = "async";
  image.addEventListener("load", () => (span.dataset.state = "ok"));
  image.addEventListener("error", () => (span.dataset.state = "broken"));
  image.src = figure.src;
  const text = document.createElement("span");
  text.className = "qb-fig-alt";
  text.textContent = figure.alt || fallback;
  span.append(image, text);
  return span;
}

/** server থেকে আসা খালি `data-eq` / `data-fig` span ভরা (ভুল গঠন হলে বাদ) */
function fillEmbeds(element: HTMLElement, fallback: string) {
  element.querySelectorAll<HTMLElement>("span[data-eq]").forEach((span) => {
    if (span.querySelector("math")) return;
    const row = qbMathDecode(span.dataset.eq ?? "");
    if (row) span.replaceWith(equationNode(row));
    else span.remove();
  });
  element.querySelectorAll<HTMLElement>("span[data-fig]").forEach((span) => {
    if (span.querySelector("img")) return;
    const figure = qbFigureDecode(span.dataset.fig ?? "");
    if (figure) span.replaceWith(figureNode(figure, fallback));
    else span.remove();
  });
}

type Mark = "bold" | "italic" | "underline" | "superscript" | "subscript";
const MARKS: { mark: Mark; key: "bold" | "italic" | "underline" | "sup" | "sub"; face: React.ReactNode }[] = [
  { mark: "bold", key: "bold", face: <b>B</b> },
  { mark: "italic", key: "italic", face: <i>I</i> },
  { mark: "underline", key: "underline", face: <u>U</u> },
  { mark: "superscript", key: "sup", face: <>x²</> },
  { mark: "subscript", key: "sub", face: <>x₂</> },
];
const SIZES = [1, 2, 3, 4, 5, 6];

const tool = cn(
  "inline-flex h-10 min-w-10 shrink-0 items-center justify-center gap-1.5 rounded-lg px-2 text-[15px] hover:bg-background aria-pressed:bg-primary aria-pressed:text-primary-foreground",
  focusRing
);

export function QbRichField({
  id,
  value,
  onChange,
  labelledBy,
  label,
  invalid,
  required,
  multiline = true,
  rows = 2,
  labels,
}: {
  id: string;
  value: string;
  onChange: (html: string) => void;
  /** লেখা label-এর id (না থাকলে `label`) */
  labelledBy?: string;
  label?: string;
  invalid?: boolean;
  required?: boolean;
  /** এক লাইনের ঘর (অপশন, বাক্য): Enter নতুন লাইন বানায় না */
  multiline?: boolean;
  rows?: number;
  labels: QbRichLabels;
}) {
  const editor = useRef<HTMLDivElement>(null);
  const saved = useRef<Range | null>(null);
  const [active, setActive] = useState<{ marks: Mark[]; font: string }>({ marks: [], font: "" });
  const [tableOpen, setTableOpen] = useState(false);
  const [size, setSize] = useState({ rows: 2, cols: 2 });
  /** সমীকরণ panel: কোথায় (ঘরের নিচে / dialog) আর কী নিয়ে খোলা; `key` বদলালে editor নতুন করে শুরু */
  const [equation, setEquation] = useState<{
    where: "inline" | "dialog";
    initial: QbMathRow | null;
    /** বসানো সমীকরণ বদলানো হচ্ছে (বোতামে "বদলান") */
    editing: boolean;
    key: number;
  } | null>(null);
  /** যে বসানো সমীকরণ বদলানো হচ্ছে (নতুন হলে null) */
  const editingEq = useRef<HTMLElement | null>(null);
  /** ছবির dialog (খোলা থাকলে তার শুরুর অবস্থা) আর যে বসানো ছবি বদলানো হচ্ছে */
  const [figure, setFigure] = useState<QbFigOpen | null>(null);
  const editingFig = useRef<HTMLElement | null>(null);
  const figureKey = useRef(0);

  // বাইরে থেকে লেখা বদলালে (প্রথম খোলা, পাঠানোর পর খালি, অপশন বাদ দিলে পরেরটা সরে আসা) ঘরে বসানো।
  // লেখার সময় value = ঘরের নিজের HTML, তাই কিছু হয় না, কার্সরও নড়ে না।
  useEffect(() => {
    const element = editor.current;
    if (element && element.innerHTML !== value) {
      element.innerHTML = value;
      fillEmbeds(element, labels.figure.button);
    }
  }, [value, labels.figure.button]);

  const emit = () => {
    if (editor.current) onChange(editor.current.innerHTML);
  };

  /** কার্সর/বাছাই মনে রাখা আর toolbar-এর চালু অবস্থা মেলানো */
  const remember = () => {
    const element = editor.current;
    const selection = document.getSelection();
    if (!element || !selection?.rangeCount || !element.contains(selection.anchorNode)) return;
    saved.current = selection.getRangeAt(0).cloneRange();
    const node = selection.anchorNode;
    const holder = node instanceof Element ? node : node?.parentElement;
    setActive({
      marks: MARKS.map((item) => item.mark).filter((mark) => document.queryCommandState(mark)),
      font: holder?.closest("[data-font]")?.getAttribute("data-font") ?? "",
    });
  };

  /** ঘরে focus ফেরত, আগের কার্সরে (না থাকলে শেষে) */
  const restore = () => {
    const element = editor.current;
    const selection = document.getSelection();
    if (!element || !selection) return;
    // ঘরে আগে থেকেই কার্সর থাকলে কিছু না (নতুন করে বাছলে Chrome আগে চাপা B/I/U ভুলে যায়)
    if (document.activeElement === element && selection.rangeCount && element.contains(selection.anchorNode)) return;
    element.focus();
    let range = saved.current;
    if (!range || !element.contains(range.startContainer)) {
      range = document.createRange();
      range.selectNodeContents(element);
      range.collapse(false);
    }
    selection.removeAllRanges();
    selection.addRange(range);
  };

  const applyMark = (mark: Mark) => {
    restore();
    if (!leaveScript(mark)) document.execCommand(mark);
    emit();
    remember();
  };

  /**
   * x² / x₂ বন্ধ: কার্সর `<sup>`/`<sub>`-এর শেষে থাকলে Chrome-এ execCommand বন্ধ করে না, তাই কার্সরটা
   * tag-এর ঠিক বাইরে (একটা অদৃশ্য অক্ষরে) সরানো। বন্ধ করা গেলে true।
   */
  const leaveScript = (mark: Mark) => {
    if (mark !== "superscript" && mark !== "subscript") return false;
    const selection = document.getSelection();
    const element = editor.current;
    if (!element || !selection?.rangeCount || !selection.isCollapsed) return false;
    const node = selection.anchorNode;
    const holder = (node instanceof Element ? node : node?.parentElement)?.closest(mark === "superscript" ? "sup" : "sub");
    if (!holder || !element.contains(holder)) return false;
    // কার্সরের পর tag-এর ভেতরে আর লেখা নেই তো?
    const rest = document.createRange();
    rest.setStart(selection.anchorNode!, selection.anchorOffset);
    rest.setEnd(holder, holder.childNodes.length);
    if (rest.toString().replace(/\u200b/g, "") !== "") return false;
    const gap = document.createTextNode("\u200b");
    holder.after(gap);
    const after = document.createRange();
    after.setStart(gap, 1);
    after.collapse(true);
    selection.removeAllRanges();
    selection.addRange(after);
    return true;
  };

  const applyFont = (font: string) => {
    restore();
    const selection = document.getSelection();
    if (!selection?.rangeCount) return;
    const range = selection.getRangeAt(0);
    const content = range.extractContents();
    content.querySelectorAll("[data-font]").forEach((item) => item.replaceWith(...item.childNodes));
    let wrapper: Node = content;
    if (font) {
      const span = document.createElement("span");
      span.dataset.font = font;
      // কিছু বাছা না থাকলে খালি span-এ কার্সর, এরপর যা লেখা হয় সেই ফন্টে
      span.append(content.childNodes.length ? content : document.createTextNode("\u200b"));
      wrapper = span;
    }
    const last = wrapper.nodeType === Node.DOCUMENT_FRAGMENT_NODE ? wrapper.lastChild : wrapper;
    range.insertNode(wrapper);
    if (last) {
      const after = document.createRange();
      if (font) after.selectNodeContents(last);
      else after.setStartAfter(last);
      after.collapse(false);
      selection.removeAllRanges();
      selection.addRange(after);
    }
    emit();
    remember();
  };

  const insertTable = () => {
    const cells = "<td><br></td>".repeat(size.cols);
    const body = `<tr>${cells}</tr>`.repeat(size.rows);
    restore();
    document.execCommand("insertHTML", false, `<table><tbody>${body}</tbody></table><div><br></div>`);
    setTableOpen(false);
    emit();
    // টেবিলের প্রথম ঘরে কার্সর
    const first = editor.current?.querySelectorAll("table");
    const cell = first?.[first.length - 1]?.querySelector("td");
    if (cell) {
      const range = document.createRange();
      range.selectNodeContents(cell);
      range.collapse(true);
      document.getSelection()?.removeAllRanges();
      document.getSelection()?.addRange(range);
    }
  };

  const openEquation = (initial: QbMathRow | null, where: "inline" | "dialog" = "inline") => {
    setTableOpen(false);
    // key বদলালে editor নতুন করে শুরু (বন্ধ থাকলে এমনিতেই নতুন)
    setEquation((current) => ({ where, initial, editing: initial !== null, key: (current?.key ?? 0) + 1 }));
  };

  /**
   * সমীকরণ/ছবি কার্সরের জায়গায় (বা বদলানো হলে আগেরটার জায়গায়), তারপর কার্সর ঠিক পরে; বসানো গেলে true।
   * জায়গাটা মনে রাখা কার্সর (`saved`) থেকে, browser-এর এখনকার selection থেকে না: dialog খোলা থাকলে তার focus trap
   * selection dialog-এর ভেতরে টেনে রাখে, তখন selection ধরলে জিনিসটা ঘরের বাইরে চলে যেত (Q3-5-এ দেখা)।
   */
  const placeInline = (node: HTMLElement, old: HTMLElement | null) => {
    const element = editor.current;
    if (!element) return false;
    if (old && element.contains(old)) old.replaceWith(node);
    else {
      let range = saved.current;
      if (!range || !element.contains(range.startContainer)) {
        range = document.createRange();
        range.selectNodeContents(element);
        range.collapse(false);
      }
      range.deleteContents();
      range.insertNode(node);
    }
    // contenteditable=false-এর পরে কার্সর রাখতে একটা অদৃশ্য অক্ষর (server মুছে দেয়)
    const next = node.nextSibling;
    const gap = next instanceof Text && next.data.startsWith("\u200b") ? next : document.createTextNode("\u200b");
    if (gap !== next) node.after(gap);
    element.focus();
    const after = document.createRange();
    after.setStart(gap, 1);
    after.collapse(true);
    document.getSelection()?.removeAllRanges();
    document.getSelection()?.addRange(after);
    return true;
  };

  const placeEquation = (row: QbMathRow) => {
    if (!placeInline(equationNode(row), editingEq.current)) return;
    editingEq.current = null;
    setEquation(null);
    emit();
    remember();
  };

  // ---------- ছবি বা গ্রাফ ----------
  const showFigure = (open: Omit<QbFigOpen, "key">) => {
    setEquation(null);
    setTableOpen(false);
    figureKey.current += 1;
    setFigure({ ...open, key: figureKey.current });
  };

  /** ঘরে পেস্ট/টেনে আনা ছবি নিয়ে dialog */
  const figureFromFile = async (file: File, mode: QbFigMode) => {
    editingFig.current = null;
    const source = await qbLoadImage(file, qbWriteSettings.figureMaxSide);
    showFigure({ mode, source, alt: "", editing: false, error: source ? null : labels.figure.notImage });
  };

  /** বসানো ছবিতে চাপলে: সেই ছবি আর লেখা নিয়ে dialog (ছবি আর পাওয়া না গেলে নতুন করে দিতে বলা) */
  const editFigure = async (holder: HTMLElement) => {
    editingFig.current = holder;
    const current = qbFigureDecode(holder.dataset.fig ?? "");
    let source: HTMLCanvasElement | null = null;
    if (current) {
      try {
        source = await qbLoadImage(await (await fetch(current.src)).blob(), qbWriteSettings.figureMaxSide);
      } catch {
        source = null;
      }
    }
    showFigure({ mode: "computer", source, alt: current?.alt ?? "", editing: true, error: source ? null : labels.figure.lost });
  };

  const placeFigure = (value: QbFigure) => {
    if (!placeInline(figureNode(value, labels.figure.button), editingFig.current)) return;
    editingFig.current = null;
    setFigure(null);
    emit();
    remember();
  };

  // কার্সর ফেরত dialog বন্ধ হওয়ার পরে (`returnFocus`), এখানে না
  const closeFigure = () => {
    editingFig.current = null;
    setFigure(null);
  };

  const closeEquation = () => {
    editingEq.current = null;
    setEquation(null);
    restore();
  };

  /** বসানো সমীকরণে চাপলে বদলানোর panel, ছবিতে চাপলে ছবির dialog */
  const onEditorClick = (event: MouseEvent<HTMLDivElement>) => {
    const picture = (event.target as Element).closest<HTMLElement>("[data-fig]");
    if (picture && editor.current?.contains(picture)) {
      remember();
      void editFigure(picture);
      return;
    }
    const holder = (event.target as Element).closest<HTMLElement>("[data-eq]");
    if (!holder || !editor.current?.contains(holder)) return;
    editingEq.current = holder;
    openEquation(qbMathDecode(holder.dataset.eq ?? ""));
  };

  const imageIn = (files: FileList) => [...files].find((file) => file.type.startsWith("image/"));

  const onPaste = (event: ClipboardEvent<HTMLDivElement>) => {
    event.preventDefault();
    const image = imageIn(event.clipboardData.files);
    if (image) {
      remember();
      void figureFromFile(image, "paste");
      return;
    }
    const text = event.clipboardData.getData("text/plain");
    document.execCommand("insertText", false, multiline ? text : text.replace(/\s*\n\s*/g, " "));
  };

  // টেনে আনা লেখাও শুধু লেখা হিসেবে (বাইরের পাতার HTML ঢোকে না); ছবির file হলে ছাড়ার জায়গায় ছবির dialog
  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    const image = imageIn(event.dataTransfer.files);
    const text = event.dataTransfer.getData("text/plain");
    if (!image && !text) return;
    const point = document.caretPositionFromPoint?.(event.clientX, event.clientY);
    if (point) {
      const range = document.createRange();
      range.setStart(point.offsetNode, point.offset);
      range.collapse(true);
      document.getSelection()?.removeAllRanges();
      document.getSelection()?.addRange(range);
    }
    if (image) {
      remember();
      void figureFromFile(image, "computer");
      return;
    }
    document.execCommand("insertText", false, multiline ? text : text.replace(/\s*\n\s*/g, " "));
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!multiline && event.key === "Enter") event.preventDefault();
    const shortcut = event.ctrlKey || event.metaKey ? { b: "bold", i: "italic", u: "underline" }[event.key.toLowerCase()] : undefined;
    if (shortcut) {
      event.preventDefault();
      applyMark(shortcut as Mark);
    }
  };

  const keep = (event: React.MouseEvent) => event.preventDefault();

  return (
    <div
      className={cn(
        "group min-w-0 rounded-[10px] border border-input bg-background focus-within:border-primary",
        invalid && "border-destructive"
      )}
    >
      <div
        role="toolbar"
        aria-label={labels.hint}
        aria-controls={id}
        className="hidden flex-wrap items-center gap-0.5 rounded-t-[10px] border-b bg-muted p-1 group-focus-within:flex"
      >
        <select
          aria-label={labels.font}
          value={active.font}
          onChange={(event) => applyFont(event.target.value)}
          className={cn("h-10 max-w-40 rounded-lg border border-input bg-background px-1.5 text-sm", focusRing)}
        >
          {qbWriteSettings.fonts.map((font) => (
            <option key={font.id} value={font.id}>
              {font.label}
            </option>
          ))}
        </select>
        {MARKS.map((item) => (
          <button
            key={item.mark}
            type="button"
            aria-label={labels[item.key]}
            aria-pressed={active.marks.includes(item.mark)}
            onMouseDown={keep}
            onClick={() => applyMark(item.mark)}
            className={tool}
          >
            {item.face}
          </button>
        ))}
        <button
          type="button"
          aria-expanded={equation?.where === "inline"}
          onMouseDown={keep}
          onClick={() => {
            remember();
            editingEq.current = null;
            if (equation) setEquation(null);
            else openEquation(null);
          }}
          className={tool}
        >
          <span aria-hidden="true" className="font-serif">
            √x
          </span>
          {labels.equation}
        </button>
        <button
          type="button"
          aria-haspopup="dialog"
          onMouseDown={keep}
          onClick={() => {
            remember();
            editingFig.current = null;
            showFigure({ mode: "paste", source: null, alt: "", editing: false, error: null });
          }}
          className={tool}
        >
          <ImageIcon aria-hidden="true" className="size-[18px]" />
          {labels.figure.button}
        </button>
        <button
          type="button"
          aria-expanded={tableOpen}
          onMouseDown={keep}
          onClick={() => {
            setEquation(null);
            setTableOpen((open) => !open);
          }}
          className={tool}
        >
          <TableIcon aria-hidden="true" className="size-[18px]" />
          {labels.table}
        </button>
        <span className="ms-auto hidden px-1.5 text-xs text-muted-foreground sm:inline">{labels.hint}</span>
        {tableOpen && (
          <div className="flex w-full flex-wrap items-end gap-2 border-t px-1 pt-2 pb-1">
            <TableSize label={labels.tableRows} digits={labels.digits} value={size.rows} onChange={(rows) => setSize((current) => ({ ...current, rows }))} />
            <TableSize label={labels.tableCols} digits={labels.digits} value={size.cols} onChange={(cols) => setSize((current) => ({ ...current, cols }))} />
            <button type="button" onMouseDown={keep} onClick={insertTable} className={cn(outlineButton, "min-h-10")}>
              {labels.tableInsert}
            </button>
            <button type="button" onClick={() => setTableOpen(false)} className={cn(tool, "px-3")}>
              {labels.tableCancel}
            </button>
          </div>
        )}
      </div>
      <div
        ref={editor}
        id={id}
        role="textbox"
        tabIndex={0}
        contentEditable
        suppressContentEditableWarning
        aria-multiline={multiline}
        aria-labelledby={labelledBy}
        aria-label={labelledBy ? undefined : label}
        aria-required={required || undefined}
        aria-invalid={invalid || undefined}
        onInput={emit}
        onSelect={remember}
        onKeyUp={remember}
        onMouseUp={remember}
        onFocus={remember}
        onPaste={onPaste}
        onDrop={onDrop}
        onClick={onEditorClick}
        onKeyDown={onKeyDown}
        style={{ minHeight: multiline ? `${rows * 1.6 + 1.25}rem` : undefined }}
        className="qb-rich min-h-11 overflow-x-auto px-3 py-2.5 text-[15px] leading-relaxed break-words outline-none"
      />
      {equation?.where === "inline" && (
        <div role="group" aria-label={labels.eq.title} className="border-t bg-muted/40 p-3">
          <QbEquationEditor
            key={equation.key}
            initial={equation.initial}
            editing={equation.editing}
            big={false}
            labels={labels.eq}
            onInsert={placeEquation}
            onCancel={closeEquation}
            onExpand={(row) => setEquation({ ...equation, where: "dialog", initial: row, key: equation.key + 1 })}
          />
        </div>
      )}
      <Dialog.Root open={equation?.where === "dialog"} onOpenChange={(open) => !open && closeEquation()}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-[rgb(40_40_40/0.45)] data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0 motion-reduce:animate-none!" />
          <Dialog.Content
            aria-describedby={undefined}
            onCloseAutoFocus={(event) => event.preventDefault()}
            className="fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-32px)] w-[calc(100%-32px)] max-w-[720px] -translate-x-1/2 -translate-y-1/2 flex-col gap-4 overflow-y-auto rounded-2xl border bg-card p-5 text-card-foreground shadow-lg data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0 motion-reduce:animate-none! md:p-6"
          >
            <div className="flex items-center justify-between gap-3">
              <Dialog.Title className="text-lg font-bold">{labels.eq.title}</Dialog.Title>
              <Dialog.Close aria-label={labels.eq.close} className={cn(tool, "size-11")}>
                <XIcon aria-hidden="true" className="size-5" />
              </Dialog.Close>
            </div>
            {equation?.where === "dialog" && (
              <QbEquationEditor
                key={equation.key}
                initial={equation.initial}
                editing={equation.editing}
                big
                labels={labels.eq}
                onInsert={placeEquation}
                onCancel={closeEquation}
              />
            )}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
      <QbFigureDialog state={figure} labels={labels.figure} onInsert={placeFigure} onClose={closeFigure} returnFocus={restore} />
    </div>
  );
}

function TableSize({ label, digits, value, onChange }: { label: string; digits: string; value: number; onChange: (value: number) => void }) {
  return (
    <label className="flex flex-col gap-1 text-xs font-semibold text-muted-foreground">
      {label}
      <select
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        className={cn("h-10 w-16 rounded-lg border border-input bg-background px-1.5 text-sm text-foreground", focusRing)}
      >
        {SIZES.map((count) => (
          <option key={count} value={count}>
            {digits[count]}
          </option>
        ))}
      </select>
    </label>
  );
}
