import { qbWriteSettings } from "@/config/site";
import { qbRichIsBlank } from "@/lib/qb-rich";
import type { QbDifficulty, QbQuestionType } from "@/lib/types";

// Q-03 হাতে লিখুনের ফর্মের রূপ আর যাচাই (spec §৫)। Browser (পাঠানোর আগে ঘর দাগানো) আর server action (আবার যাচাই)
// দুজনেই এই এক জায়গা থেকে, তাই নিয়ম দুই জায়গায় আলাদা হয়ে যায় না। Backend এলে এটাই `POST /qb/questions`-এর body।
// ধরন বদলালে শুধু ছাঁচ বদলায়: সব ধরনের ঘর একই object-এ থাকে, যেটা যে ধরনের, সেটাই দেখায় আর পাঠানোর সময় যাচাই হয়।

/** ধরনের সারিতে সবসময় দেখা যায় এমন চারটা (wireframe Q03-MCQ); বাকিগুলো "আরও ধরন" মেনুতে */
export const QB_MAIN_TYPES: readonly QbQuestionType[] = ["mcq", "multi", "shared", "cq"];
export const QB_MORE_TYPES: readonly QbQuestionType[] = ["knowledge", "comprehension", "short", "math", "trueFalse"];

/** অপশন বেছে উত্তর (MCQ আর বহুপদী; অভিন্ন তথ্যভিত্তিকের প্রতিটা প্রশ্নও, তবে সেগুলো `items`-এ) */
export function qbHasOptions(type: QbQuestionType): boolean {
  return type === "mcq" || type === "multi";
}

/** উদ্দীপক + ক–ঘ অংশ */
export function qbHasParts(type: QbQuestionType): boolean {
  return type === "cq";
}

/** প্রশ্নের ঘরের নাম "উদ্দীপক" (নিচে আলাদা প্রশ্ন বা অংশ থাকে) */
export function qbHasStem(type: QbQuestionType): boolean {
  return type === "cq" || type === "shared";
}

/** নিচের ব্যাখ্যা/উত্তরের ঘর আছে কিনা (সৃজনশীলে প্রতিটা অংশের নিজের নমুনা উত্তর) */
export function qbHasExplanation(type: QbQuestionType): boolean {
  return type !== "cq";
}

/** অভিন্ন তথ্যভিত্তিকের একটা প্রশ্ন (নিজের ৪টা অপশন আর উত্তর) */
export interface QbSharedItem {
  text: string;
  options: string[];
  answer: number | null;
}

/** সৃজনশীলের একটা অংশ */
export interface QbCqPart {
  text: string;
  /** লেখার ঘরে থাকে বলে string; পাঠানোর সময় ১–২০ পূর্ণসংখ্যা লাগে */
  marks: string;
  /** নমুনা উত্তর (ঐচ্ছিক) */
  sample: string;
}

export interface QbWriteForm {
  type: QbQuestionType;
  // লেখার সব ঘর (প্রশ্ন, অপশন, বাক্য, অংশ, নমুনা উত্তর, ধাপ, ব্যাখ্যা) ছোট HTML (`src/lib/qb-rich.ts`)।
  /** প্রশ্ন (সৃজনশীল আর অভিন্ন তথ্যভিত্তিকে উদ্দীপক; সত্য/মিথ্যায় বাক্য) */
  text: string;
  /** MCQ / বহুপদী: অপশন (ক, খ, গ, ঘ …; ২ থেকে `maxOptions`) */
  options: string[];
  /** সঠিক অপশনের index (সত্য/মিথ্যায় ০ = সত্য, ১ = মিথ্যা); না বাছা হলে null */
  answer: number | null;
  /** বহুপদী: i, ii, iii … বাক্য */
  statements: string[];
  /** অভিন্ন তথ্যভিত্তিক: উদ্দীপকের নিচের MCQ-গুলো */
  items: QbSharedItem[];
  /** সৃজনশীল: ক, খ, গ, ঘ */
  parts: QbCqPart[];
  /** গাণিতিক সমস্যা: সমাধানের ধাপ */
  steps: string[];
  /** ব্যাখ্যা বা সমাধান (ছোট ধরনে উত্তর, গাণিতিকে চূড়ান্ত উত্তর) */
  explanation: string;
  /**
   * ব্যাখ্যা/সমাধানটা নিবিড়ের লেখা (Q3-6, D-247: পাশে "AI সলিউশন" চিহ্ন)। নিবিড়ের লেখা রাখলে true;
   * হাতে বদলালেও থাকে (নিবিড়ের লেখাই ভিত্তি), ঘর পুরো খালি করলে false।
   */
  aiSolution: boolean;
  classId: string;
  subjectId: string;
  chapterId: string;
  topicId: string;
  /** বোর্ডের প্রশ্ন না হলে "" */
  board: string;
  /** সাল না জানলে "" */
  year: string;
  /** না বাছা হলে "" */
  difficulty: QbDifficulty | "";
  /**
   * Q-08-এ Super Admin-এর বানানো ধরনের id (না হলে "")। এমন ধরনে লেখা সংক্ষিপ্তের মতো (প্রশ্ন + উত্তর), তাই `type` = "short";
   * ধরনের নাম আর ছাঁচ ঘরের উপরে দেখায়। Backend-এ ধরনের নিজের লেখার ছাঁচ এলে আলাদা ঘর হবে।
   */
  customType: string;
}

export type QbWriteMissing =
  | "text"
  | "statements"
  | "options"
  | "answer"
  | "items"
  | "parts"
  | "marks"
  | "steps"
  | "explanation"
  | "class"
  | "subject"
  | "chapter"
  | "topic"
  | "difficulty";

export const emptyQbSharedItem = (): QbSharedItem => ({ text: "", options: ["", "", "", ""], answer: null });
export const emptyQbParts = (): QbCqPart[] => qbWriteSettings.cqMarks.map((marks) => ({ text: "", marks: String(marks), sample: "" }));

export function emptyQbWriteForm(type: QbQuestionType = "mcq"): QbWriteForm {
  return {
    type,
    text: "",
    options: ["", "", "", ""],
    answer: null,
    statements: ["", "", ""],
    items: Array.from({ length: qbWriteSettings.sharedItems }, emptyQbSharedItem),
    parts: emptyQbParts(),
    steps: [""],
    explanation: "",
    aiSolution: false,
    classId: "",
    subjectId: "",
    chapterId: "",
    topicId: "",
    board: "",
    year: "",
    difficulty: "",
    customType: "",
  };
}

/** নম্বরের ঘর ঠিক আছে কিনা (১–২০ পূর্ণসংখ্যা; বাংলা অঙ্কও চলে) */
export function qbMarksValue(marks: string): number | null {
  const digits = marks.trim().replace(/[০-৯]/g, (digit) => String("০১২৩৪৫৬৭৮৯".indexOf(digit)));
  if (!/^\d{1,2}$/.test(digits)) return null;
  const value = Number(digits);
  return value >= 1 && value <= 20 ? value : null;
}

/** পাঠানোর আগে কোন ঘর বাকি (খসড়ায় কিছুই লাগে না) */
export function qbWriteMissing(form: QbWriteForm): QbWriteMissing[] {
  const missing: QbWriteMissing[] = [];
  // লেখার ঘরগুলো HTML (Q3-3): খালি tag বা ফাঁকা জায়গা মানে খালি
  const empty = qbRichIsBlank;
  const type = form.type;
  if (empty(form.text)) missing.push("text");
  if (type === "multi" && form.statements.some(empty)) missing.push("statements");
  if (qbHasOptions(type)) {
    if (form.options.length < 2 || form.options.some(empty)) missing.push("options");
    if (form.answer === null || form.answer >= form.options.length) missing.push("answer");
  }
  if (type === "trueFalse" && form.answer !== 0 && form.answer !== 1) missing.push("answer");
  if (type === "shared") {
    const broken = (item: QbSharedItem) => empty(item.text) || item.options.some(empty) || item.answer === null;
    if (form.items.length === 0 || form.items.some(broken)) missing.push("items");
  }
  if (qbHasParts(type)) {
    if (form.parts.some((part) => empty(part.text))) missing.push("parts");
    if (form.parts.some((part) => qbMarksValue(part.marks) === null)) missing.push("marks");
  }
  if (type === "math" && (form.steps.length === 0 || form.steps.some(empty))) missing.push("steps");
  if (qbHasExplanation(type) && empty(form.explanation)) missing.push("explanation");
  if (!form.classId) missing.push("class");
  if (!form.subjectId) missing.push("subject");
  if (!form.chapterId) missing.push("chapter");
  if (!form.topicId) missing.push("topic");
  if (!form.difficulty) missing.push("difficulty");
  return missing;
}
