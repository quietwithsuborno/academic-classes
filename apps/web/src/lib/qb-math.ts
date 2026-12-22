// Q-03 সমীকরণ (Q3-4, spec §২.৫, wireframe Q03-Inline-Eq / Q03-Equation / Q03-Eq-Buttons / Q03-Eq-Photo)।
// সমীকরণ জমা থাকে একটা ছোট গঠন হিসেবে (নিচের type), দেখায় browser-এর নিজের MathML-এ — নতুন package না,
// LaTeX কোথাও দেখানো হয় না (D-248)। ঘরের HTML-এ `<span data-eq="…">` (গঠনটা JSON, URL-encode করা);
// server `qbParseMath` দিয়ে আবার যাচাই করে, ভেতরের যা কিছু বাদ দিয়ে নতুন করে লেখে।
// গঠন: একটা সারি (row) = লেখা আর বাক্সের তালিকা। বাক্স (ভগ্নাংশ, মূল, ঘাত …)-এর ভেতরে আবার সারি (slot)।
// সারির নিয়ম (`normalize`): লেখা, বাক্স, লেখা, বাক্স, লেখা … — প্রতিটা বাক্সের আগে-পরে একটা লেখার ঘর থাকে, যাতে
// যেকোনো জায়গায় লেখা যায়।

export type QbMathText = { t: "x"; v: string };
export type QbMathBoxKind = "frac" | "sqrt" | "root" | "sup" | "sub" | "int" | "sum" | "lim" | "mat";
export type QbMathBox = { t: QbMathBoxKind; s: QbMathRow[]; r?: number; c?: number };
export type QbMathItem = QbMathText | QbMathBox;
export type QbMathRow = QbMathItem[];
/** একটা লেখার ঘরের ঠিকানা: [বাক্সের index, slot index, …, লেখার index] */
export type QbMathPath = number[];

/** প্রতিটা বাক্সে কয়টা slot (ম্যাট্রিক্সে সারি × কলাম) */
const SLOTS: Record<Exclude<QbMathBoxKind, "mat">, number> = {
  frac: 2, // লব, হর
  sqrt: 1,
  root: 2, // কততম, ভেতরের
  sup: 2, // ভিত্তি, ঘাত
  sub: 2,
  int: 2, // নিচের সীমা, উপরের সীমা
  sum: 2,
  lim: 1, // নিচের লেখা (x → 0)
};
const KINDS = new Set<string>(["frac", "sqrt", "root", "sup", "sub", "int", "sum", "lim", "mat"]);

const text = (v = ""): QbMathText => ({ t: "x", v });

/** নতুন খালি বাক্স */
export function qbMathBox(kind: QbMathBoxKind, rows = 2, cols = 2): QbMathBox {
  if (kind === "mat") return { t: "mat", r: rows, c: cols, s: Array.from({ length: rows * cols }, () => [text()]) };
  return { t: kind, s: Array.from({ length: SLOTS[kind] }, () => [text()]) };
}

/** পাশাপাশি লেখা জোড়া, প্রতিটা বাক্সের আগে-পরে লেখার ঘর, slot-এর ভেতরেও একই */
export function qbMathNormalize(row: QbMathRow): QbMathRow {
  const out: QbMathRow = [];
  for (const item of row) {
    const last = out[out.length - 1];
    if (item.t === "x") {
      if (last?.t === "x") out[out.length - 1] = text(last.v + item.v);
      else out.push(text(item.v));
      continue;
    }
    if (!last || last.t !== "x") out.push(text());
    out.push({ ...item, s: item.s.map(qbMathNormalize) });
  }
  if (!out.length || out[out.length - 1].t !== "x") out.push(text());
  return out;
}

/** সব লেখার ঘরের ঠিকানা, পড়ার ক্রমে (আগের/পরের ঘরে যাওয়ার জন্য) */
export function qbMathLeaves(row: QbMathRow, prefix: QbMathPath = []): QbMathPath[] {
  return row.flatMap((item, index) =>
    item.t === "x" ? [[...prefix, index]] : item.s.flatMap((slot, at) => qbMathLeaves(slot, [...prefix, index, at]))
  );
}

/** ঠিকানার শেষ লেখার ঘরের সারিটা যে সারিতে (`rowPath` = সেই সারির ঠিকানা) */
function rowAt(row: QbMathRow, rowPath: QbMathPath): QbMathRow | null {
  let current = row;
  for (let at = 0; at < rowPath.length; at += 2) {
    const box = current[rowPath[at]];
    if (!box || box.t === "x") return null;
    current = box.s[rowPath[at + 1]];
    if (!current) return null;
  }
  return current;
}

export function qbMathTextAt(row: QbMathRow, path: QbMathPath): string | null {
  const item = rowAt(row, path.slice(0, -1))?.[path[path.length - 1]];
  return item?.t === "x" ? item.v : null;
}

/** কোনো সারি বদলানো (বাকি সব একই, নতুন object) */
function editRow(row: QbMathRow, rowPath: QbMathPath, change: (row: QbMathRow) => QbMathRow): QbMathRow {
  if (rowPath.length === 0) return change(row);
  const [index, slot, ...rest] = rowPath;
  return row.map((item, at) =>
    at === index && item.t !== "x" ? { ...item, s: item.s.map((inner, k) => (k === slot ? editRow(inner, rest, change) : inner)) } : item
  );
}

export function qbMathSetText(row: QbMathRow, path: QbMathPath, value: string): QbMathRow {
  return editRow(row, path.slice(0, -1), (inner) => inner.map((item, at) => (at === path[path.length - 1] ? text(value.slice(0, 200)) : item)));
}

/** লেখার শেষ "একটা জিনিস" (সংখ্যা বা অক্ষর), ঘাতের ভিত্তি বানাতে */
function splitLastAtom(value: string): [string, string] {
  const match = /(\d+(?:\.\d+)?|[০-৯]+|[^\s+\-−×÷=≠≤≥±→(),])\s*$/u.exec(value);
  if (!match) return [value, ""];
  return [value.slice(0, match.index), match[1]];
}

/**
 * লেখার ঘরের পরে বাক্স বসানো; নতুন বাক্সের যে ঘরে লেখা শুরু হবে তার ঠিকানা ফেরত।
 * ঘাত/নিচে ছোট: ঘরের শেষ অক্ষর বা সংখ্যাটা ভিত্তি হয়, কার্সর যায় ঘাতে (x লিখে "ঘাত" চাপলে x□)।
 */
export function qbMathInsert(row: QbMathRow, path: QbMathPath, box: QbMathBox): { row: QbMathRow; path: QbMathPath } {
  const rowPath = path.slice(0, -1);
  const index = path[path.length - 1];
  const current = qbMathTextAt(row, path) ?? "";
  let before = current;
  let next = box;
  let slot = 0;
  if (box.t === "sup" || box.t === "sub") {
    const [rest, atom] = splitLastAtom(current);
    if (atom) {
      before = rest;
      next = { ...box, s: [[text(atom)], box.s[1]] };
      slot = 1;
    }
  }
  if (box.t === "root") slot = 1;
  const edited = editRow(row, rowPath, (inner) => [...inner.slice(0, index), text(before), next, text(), ...inner.slice(index + 1)]);
  // normalize-এর পরেও বাক্সটা index+1-এ থাকে (আগে লেখা আছে বলে)
  return { row: qbMathNormalize(edited), path: [...rowPath, index + 1, slot, 0] };
}

/** নির্বাচিত ঘর যে বাক্সের ভেতরে, সেই বাক্সটা মোছা (বাইরের ঘরে থাকলে লেখা খালি) */
export function qbMathRemove(row: QbMathRow, path: QbMathPath): { row: QbMathRow; path: QbMathPath } {
  if (path.length === 1) return { row: qbMathSetText(row, path, ""), path };
  const boxPath = path.slice(0, -3);
  const boxIndex = path[path.length - 3];
  const edited = qbMathNormalize(editRow(row, boxPath, (inner) => inner.filter((_, at) => at !== boxIndex)));
  return { row: edited, path: [...boxPath, Math.max(0, boxIndex - 1)] };
}

/** নির্বাচিত ঘর যে matrix-এর ভেতরে তার মাপ (না থাকলে null) */
export function qbMathMatrixAt(row: QbMathRow, path: QbMathPath): { r: number; c: number } | null {
  if (path.length < 3) return null;
  const box = rowAt(row, path.slice(0, -3))?.[path[path.length - 3]];
  return box && box.t === "mat" ? { r: box.r ?? 1, c: box.c ?? 1 } : null;
}

/**
 * Matrix-এ সারি/কলাম যোগ বা বাদ (শেষে; ১ থেকে ৬, decode-এর সীমা)। যোগ হলে নতুন ঘরগুলো খালি, বাদ হলে শেষ সারি/কলামের
 * লেখা যায়। কার্সর matrix-এর প্রথম ঘরে।
 */
export function qbMathResize(row: QbMathRow, path: QbMathPath, rows: number, cols: number): { row: QbMathRow; path: QbMathPath } | null {
  const size = qbMathMatrixAt(row, path);
  if (!size) return null;
  const r = Math.min(6, Math.max(1, size.r + rows));
  const c = Math.min(6, Math.max(1, size.c + cols));
  if (r === size.r && c === size.c) return null;
  const boxPath = path.slice(0, -3);
  const boxIndex = path[path.length - 3];
  const edited = editRow(row, boxPath, (inner) =>
    inner.map((item, at) => {
      if (at !== boxIndex || item.t !== "mat") return item;
      const slots: QbMathRow[] = [];
      for (let i = 0; i < r; i += 1)
        for (let j = 0; j < c; j += 1) slots.push(i < size.r && j < size.c ? item.s[i * size.c + j] : [text()]);
      return { ...item, r, c, s: slots };
    })
  );
  return { row: qbMathNormalize(edited), path: [...boxPath, boxIndex, 0, 0] };
}

/** সমীকরণে কিছু আছে কিনা */
export function qbMathIsBlank(row: QbMathRow): boolean {
  return row.every((item) => (item.t === "x" ? item.v.trim() === "" : false));
}

// ---------- যাচাই (server আর ঘর খোলার সময়) ----------

/** বাইরে থেকে আসা গঠন পরীক্ষা: শুধু জানা বাক্স, মাপ আর গভীরতার সীমা। ভুল হলে null */
export function qbParseMath(input: unknown): QbMathRow | null {
  let count = 0;
  const readRow = (value: unknown, depth: number): QbMathRow | null => {
    if (!Array.isArray(value) || depth > 6) return null;
    const out: QbMathRow = [];
    for (const raw of value) {
      if (++count > 400 || typeof raw !== "object" || raw === null) return null;
      const item = raw as Record<string, unknown>;
      if (item.t === "x") {
        out.push(text(typeof item.v === "string" ? item.v.slice(0, 200) : ""));
        continue;
      }
      if (typeof item.t !== "string" || !KINDS.has(item.t) || !Array.isArray(item.s)) return null;
      const kind = item.t as QbMathBoxKind;
      let size: number;
      let r: number | undefined;
      let c: number | undefined;
      if (kind === "mat") {
        r = Number(item.r);
        c = Number(item.c);
        if (!Number.isInteger(r) || !Number.isInteger(c) || r < 1 || c < 1 || r > 6 || c > 6) return null;
        size = r * c;
      } else size = SLOTS[kind];
      if (item.s.length !== size) return null;
      const slots: QbMathRow[] = [];
      for (const slot of item.s) {
        const parsed = readRow(slot, depth + 1);
        if (!parsed) return null;
        slots.push(parsed);
      }
      out.push(kind === "mat" ? { t: kind, r, c, s: slots } : { t: kind, s: slots });
    }
    return out;
  };
  const row = readRow(input, 0);
  return row ? qbMathNormalize(row) : null;
}

export const qbMathEncode = (row: QbMathRow) => encodeURIComponent(JSON.stringify(row));

export function qbMathDecode(value: string): QbMathRow | null {
  try {
    return qbParseMath(JSON.parse(decodeURIComponent(value)));
  } catch {
    return null;
  }
}

// ---------- MathML ----------

const escape = (value: string) => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const TOKEN = /(\d+(?:\.\d+)?|[০-৯]+(?:\.[০-৯]+)?|\p{L}\p{M}*|\s+|.)/gu;
/** লম্বা নাম আগে (cosec, তারপর cos) */
const WORDS = ["cosec", "sin", "cos", "tan", "cot", "sec", "log", "ln"];

/** লেখাকে MathML-এর টুকরো: সংখ্যা mn, অক্ষর mi, বাকি চিহ্ন mo (sin/cos/log একসাথে) */
function tokens(value: string): string {
  const out: string[] = [];
  const parts = value.match(TOKEN) ?? [];
  for (let at = 0; at < parts.length; at++) {
    const part = parts[at];
    if (/^\s+$/.test(part)) continue;
    if (/^[\d০-৯]/.test(part)) out.push(`<mn>${escape(part)}</mn>`);
    else if (/^\p{L}/u.test(part)) {
      // sin, cos, log … : পরপর অক্ষরে পুরো শব্দটা মিললে একসাথে, সোজা হরফে
      const word = WORDS.find((name) => parts.slice(at, at + name.length).join("") === name);
      if (word) {
        out.push(`<mi mathvariant="normal">${word}</mi>`);
        at += word.length - 1;
      } else out.push(`<mi>${escape(part)}</mi>`);
    } else out.push(`<mo>${escape(part)}</mo>`);
  }
  return out.join("");
}

type RenderOptions = {
  /** editor-এর ভেতরের দেখা: প্রতিটা লেখার ঘর চাপা যায়, খালি ঘর বাক্স দেখায় */
  editing?: boolean;
  active?: string;
};

function renderRow(row: QbMathRow, prefix: QbMathPath, options: RenderOptions): string {
  const lone = row.length === 1;
  return row
    .map((item, index) => {
      const path = [...prefix, index];
      if (item.t === "x") {
        if (!options.editing) return tokens(item.v);
        const key = path.join(".");
        const active = options.active === key;
        const inner = item.v.trim() ? tokens(item.v) : lone || active ? `<mi class="qb-eq-empty">⬚</mi>` : "";
        return `<mrow data-path="${key}" class="qb-eq-leaf${active ? " qb-eq-active" : ""}">${inner}</mrow>`;
      }
      const slot = (at: number) => `<mrow>${renderRow(item.s[at], [...path, at], options)}</mrow>`;
      switch (item.t) {
        case "frac":
          return `<mfrac>${slot(0)}${slot(1)}</mfrac>`;
        case "sqrt":
          return `<msqrt>${slot(0)}</msqrt>`;
        case "root":
          return `<mroot>${slot(1)}${slot(0)}</mroot>`;
        case "sup":
          return `<msup>${slot(0)}${slot(1)}</msup>`;
        case "sub":
          return `<msub>${slot(0)}${slot(1)}</msub>`;
        case "int":
          return `<msubsup><mo>∫</mo>${slot(0)}${slot(1)}</msubsup>`;
        case "sum":
          return `<munderover><mo>∑</mo>${slot(0)}${slot(1)}</munderover>`;
        case "lim":
          return `<munder><mi mathvariant="normal">lim</mi>${slot(0)}</munder>`;
        case "mat": {
          const rows = Array.from({ length: item.r ?? 1 }, (_, r) =>
            `<mtr>${Array.from({ length: item.c ?? 1 }, (_, c) => `<mtd>${slot(r * (item.c ?? 1) + c)}</mtd>`).join("")}</mtr>`
          ).join("");
          return `<mrow><mo>[</mo><mtable>${rows}</mtable><mo>]</mo></mrow>`;
        }
      }
    })
    .join("");
}

/** গঠন থেকে MathML (লেখা escape করা, তাই innerHTML-এ বসানো নিরাপদ) */
export function qbMathToMathML(row: QbMathRow, options: RenderOptions = {}): string {
  return `<math>${renderRow(row, [], options)}</math>`;
}

// ---------- তৈরি সূত্র আর চিহ্ন (wireframe Q03-Eq-Buttons) ----------

const sup = (base: string, exp: string): QbMathBox => ({ t: "sup", s: [[text(base)], [text(exp)]] });
const frac = (top: QbMathRow, bottom: QbMathRow): QbMathBox => ({ t: "frac", s: [top, bottom] });

/** "তৈরি সূত্র, চাপলেই বসবে"। নাম messages-এ (`QbWrite.eq.templates.<id>`)। Backend এলে admin-এর তালিকা */
export const QB_MATH_TEMPLATES: { id: string; row: QbMathRow }[] = [
  {
    id: "quadratic",
    row: qbMathNormalize([
      text("x = "),
      frac([text("−b ± "), { t: "sqrt", s: [[sup("b", "2"), text(" − 4ac")]] }], [text("2a")]),
    ]),
  },
  {
    id: "resultant",
    row: qbMathNormalize([sup("R", "2"), text(" = "), sup("P", "2"), text(" + "), sup("Q", "2"), text(" + 2PQ cos α")]),
  },
  {
    id: "parallel",
    row: qbMathNormalize([
      frac([text("1")], [text("R")]),
      text(" = "),
      frac([text("1")], [text("R₁")]),
      text(" + "),
      frac([text("1")], [text("R₂")]),
    ]),
  },
];

/** চিহ্নের বোতাম: বাক্স বসায় (`box`) বা লেখায় চিহ্ন যোগ করে (`symbol`) */
export const QB_MATH_BOXES: { id: string; face: string; box: QbMathBoxKind | null; symbol?: string }[] = [
  { id: "power", face: "x²", box: "sup" },
  { id: "sqrt", face: "√x", box: "sqrt" },
  { id: "root", face: "ⁿ√x", box: "root" },
  { id: "fraction", face: "a/b", box: "frac" },
  { id: "integral", face: "∫", box: null, symbol: "∫" },
  { id: "integralLimits", face: "∫ₐᵇ", box: "int" },
  { id: "matrix", face: "[ ⁚ ⁚ ]", box: "mat" },
  { id: "limit", face: "lim", box: "lim" },
  { id: "subscript", face: "x₂", box: "sub" },
  { id: "sum", face: "∑", box: "sum" },
];
export const QB_MATH_SYMBOLS = ["+", "−", "×", "÷", "=", "≠", "≤", "≥", "±", "π", "θ", "α", "∞", "→", "°", "Δ", "λ", "μ", "ω"];

/** ছবি থেকে পড়ার mock-এর নমুনা (wireframe Q03-Eq-Photo-র ∫₀¹ x² dx) */
export const QB_MATH_SAMPLE: QbMathRow = qbMathNormalize([{ t: "int", s: [[text("0")], [text("1")]] }, sup("x", "2"), text(" dx")]);
