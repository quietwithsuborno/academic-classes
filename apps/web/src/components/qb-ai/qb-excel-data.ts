// Q-06 Excel থেকে যোগ: ফাইলের সারি পড়া, যাচাই, সমীকরণ সাজানো আর নমুনা (pure, client ও server দুই জায়গায় চলে)।
// Mock: .csv সত্যি পড়া হয়; .xlsx পড়তে package লাগবে (D-39: নতুন package না), তাই .xlsx দিলে নমুনার মতো ৪০টি সারি।
// Backend এলে ফাইল server-এ পড়া হবে, যাচাইয়ের ফল এই একই রূপে আসবে।

export type QbExcelProblem = "noQuestion" | "noOptions" | "noAnswer" | "badMath" | "duplicate" | "unknownTopic";

export type QbExcelRow = {
  /** ফাইলের সারি নম্বর (১ = শিরোনামের সারি) */
  row: number;
  /** ফাইলের লেখা যেমন ছিল (ডাউনলোডে ফেরত যায়) */
  raw: string[];
  text: string;
  options: string[];
  answer: number | null;
  explanation: string;
  topic: string;
  board: string;
  year: string;
  difficulty: string;
};

/** bank-এ আগে থেকে থাকা প্রশ্ন (mock: "এই প্রশ্ন আগে আছে" দেখাতে) */
export const QB_EXCEL_BANK = ["ধ্রুবকের অন্তরজ কত?"];

const LETTERS = [
  ["ক", "a", "1"],
  ["খ", "b", "2"],
  ["গ", "c", "3"],
  ["ঘ", "d", "4"],
];

/** "খ" / "B" / "2" → 1 */
export function qbExcelAnswer(value: string): number | null {
  const text = value.trim().toLowerCase().replace(/[০-৯]/g, (digit) => String("০১২৩৪৫৬৭৮৯".indexOf(digit)));
  const index = LETTERS.findIndex((names) => names.includes(text));
  return index >= 0 ? index : null;
}

/** CSV পড়া (উদ্ধৃতি চিহ্নের ভেতরে কমা/নতুন লাইন চলে) */
export function qbParseCsv(input: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const text = input.replace(/^\uFEFF/, "");
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (quoted) {
      if (char === '"' && text[index + 1] === '"') {
        cell += '"';
        index += 1;
      } else if (char === '"') quoted = false;
      else cell += char;
    } else if (char === '"') quoted = true;
    else if (char === ",") {
      row.push(cell);
      cell = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && text[index + 1] === "\n") index += 1;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += char;
  }
  if (cell !== "" || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((entry) => entry.some((value) => value.trim() !== ""));
}

export function qbToCsv(rows: string[][]): string {
  return rows.map((row) => row.map((value) => (/[",\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value)).join(",")).join("\r\n");
}

/** MCQ-এর কলাম: প্রশ্ন, ক, খ, গ, ঘ, উত্তর, ব্যাখ্যা, টপিক, বোর্ড, সাল, কঠিনতা (প্রথম সারি শিরোনাম) */
export function qbExcelRows(table: string[][]): QbExcelRow[] {
  return table.slice(1).map((raw, index) => {
    const cell = (at: number) => (raw[at] ?? "").trim();
    return {
      row: index + 2,
      raw,
      text: cell(0),
      options: [cell(1), cell(2), cell(3), cell(4)],
      answer: qbExcelAnswer(cell(5)),
      explanation: cell(6),
      topic: cell(7),
      board: cell(8),
      year: cell(9),
      difficulty: cell(10),
    };
  });
}

const balanced = (text: string) => {
  let depth = 0;
  for (const char of text) {
    if (char === "(") depth += 1;
    if (char === ")") depth -= 1;
    if (depth < 0) return false;
  }
  return depth === 0;
};
const normal = (text: string) => text.replace(/\s+/g, " ").trim().toLowerCase();

/** সারির প্রথম সমস্যা (না থাকলে null); `seen` = এর আগের সারির প্রশ্ন, `allowDuplicate` = "তবুও যোগ করুন" */
export function qbExcelProblem(row: QbExcelRow, topics: string[], seen: Set<string>, allowDuplicate: boolean): QbExcelProblem | null {
  if (!row.text) return "noQuestion";
  if (row.options.some((option) => !option)) return "noOptions";
  if (row.answer === null) return "noAnswer";
  if (![row.text, ...row.options, row.explanation].every(balanced)) return "badMath";
  if (!allowDuplicate && (seen.has(normal(row.text)) || QB_EXCEL_BANK.some((text) => normal(text) === normal(row.text)))) return "duplicate";
  if (row.topic && !topics.includes(row.topic)) return "unknownTopic";
  return null;
}

export function qbExcelSeenBefore(rows: QbExcelRow[], index: number): Set<string> {
  return new Set(rows.slice(0, index).map((row) => normal(row.text)));
}

const escapeHtml = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** সাধারণ লেখা সমীকরণ → সাজানো: "int_0^1 x^2 dx" → ∫<sub>0</sub><sup>1</sup> x<sup>2</sup> dx */
export function qbExcelMath(text: string): string {
  return escapeHtml(text)
    .replace(/\bint(?=[_^\s(]|$)/g, "∫")
    .replace(/_(\{[^}]*\}|[\w.]+)/g, (_, value: string) => `<sub>${value.replace(/^\{|\}$/g, "")}</sub>`)
    .replace(/\^(\{[^}]*\}|[\w.]+)/g, (_, value: string) => `<sup>${value.replace(/^\{|\}$/g, "")}</sup>`);
}

/** নমুনা (MCQ): শিরোনামের পরের সারি */
export const QB_EXCEL_SAMPLE_MCQ = [
  ["int_0^1 x^2 dx -এর মান কত?", "1/4", "1/3", "1", "2", "খ", "int_0^1 x^2 dx = [x^3/3]_0^1 = 1/3", "নির্দিষ্ট যোগজ", "ঢাকা", "2023", "সহজ"],
  ["int_0^2 2x dx -এর মান কত?", "2", "4", "1", "8", "খ", "[x^2]_0^2 = 4", "নির্দিষ্ট যোগজ", "রাজশাহী", "2024", "মধ্যম"],
];
export const QB_EXCEL_SAMPLE_CQ = [
  [
    "f(x) = x^2 + 1 একটি ফাংশন।",
    "int f(x) dx নির্ণয় করো।",
    "int_0^1 f(x) dx -এর মান বের করো।",
    "x^2 = u ধরে int 2x f(x) dx নির্ণয় করো।",
    "লেখচিত্রের নিচের ক্ষেত্রফল ব্যাখ্যা করো।",
    "নির্দিষ্ট যোগজ",
    "ঢাকা",
    "2023",
    "মধ্যম",
  ],
];

/** Mock .xlsx: ৪০টি সারি, তার চারটায় সমস্যা (wireframe Q06-Check: সারি ৭, ১১, ১৯, ২৩) */
export function qbExcelMockTable(): string[][] {
  const table: string[][] = [["question", "a", "b", "c", "d", "answer", "explanation", "topic", "board", "year", "difficulty"]];
  for (let index = 0; index < 40; index += 1) {
    const row = index + 2;
    const power = (index % 5) + 2;
    // সহগ আলাদা, তাই কোনো সারি আরেকটার নকল না (শুধু সারি ১৯-এ "আগে আছে")
    const factor = Math.floor(index / 5) + 1;
    const term = factor === 1 ? `x^${power}` : `${factor}x^${power}`;
    const base = [
      `int_0^1 ${term} dx -এর মান কত?`,
      `${factor}/${power + 2}`,
      `${factor}/${power + 1}`,
      "1",
      "2",
      "খ",
      `[${factor === 1 ? "" : factor}x^${power + 1}/${power + 1}]_0^1 = ${factor}/${power + 1}`,
      index % 3 === 0 ? "প্রতিস্থাপন" : "নির্দিষ্ট যোগজ",
      ["ঢাকা", "রাজশাহী", "কুমিল্লা", "যশোর"][index % 4],
      String(2020 + (index % 5)),
      ["সহজ", "মধ্যম", "কঠিন"][index % 3],
    ];
    if (row === 7) base[5] = "";
    if (row === 11) {
      base[0] = "d/dx (sin x কত?";
      base[1] = "cos x";
      base[2] = "-cos x";
      base[3] = "sin x";
      base[4] = "0";
      base[5] = "ক";
      base[6] = "sin x-এর অন্তরজ cos x";
    }
    if (row === 19) {
      base[0] = "ধ্রুবকের অন্তরজ কত?";
      base[1] = "0";
      base[2] = "1";
      base[3] = "ধ্রুবকটি নিজে";
      base[4] = "অসংজ্ঞায়িত";
      base[5] = "ক";
      base[6] = "ধ্রুবকের পরিবর্তন নেই, তাই অন্তরজ 0";
    }
    if (row === 23) {
      base[0] = "int x dx = x^2/2 + c -এ c কেন লেখা হয়?";
      base[1] = "অনির্দিষ্ট যোগজের জন্য";
      base[2] = "একক মেলাতে";
      base[3] = "x-এর মান শূন্য হলে";
      base[4] = "কোনো কারণ নেই";
      base[5] = "ক";
      base[7] = "যোগজ ধ্রুবক";
    }
    table.push(base);
  }
  return table;
}
