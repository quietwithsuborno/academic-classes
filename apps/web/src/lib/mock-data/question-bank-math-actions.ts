"use server";

import { QB_MATH_SAMPLE, qbMathNormalize, type QbMathItem, type QbMathRow } from "@/lib/qb-math";
import { getMockStaff, hasQbPermission } from "./staff";

// Q-03 সমীকরণ বানানোর দুই পথ (Q3-4, mock):
//   "লিখে বলুন" → মুখে যেভাবে বলে সেভাবে লেখা থেকে সমীকরণ। Backend-এ AI (`POST /qb/math/from-text`); এখানে ছোট
//                 নিয়মের parser, wireframe-এর উদাহরণগুলো আর সাধারণ শব্দ (প্লাস, স্কয়ার, বাই, রুট …) বোঝে।
//   "ছবি থেকে"  → Backend-এ ছবি পাঠিয়ে পড়া (`POST /qb/math/from-image`); mock-এ ছবি browser-এই থাকে, ফল সবসময় নমুনা।
// ফল সবসময় একটা গঠন (QbMathRow), editor-এ চেপে চেপে ঠিক করা যায়।

export type QbMathResult = { ok: true; row: QbMathRow } | { ok: false; reason: "unclear" | "permission" };

const text = (v: string): QbMathItem => ({ t: "x", v });

const OPERATORS: Record<string, string> = {
  প্লাস: "+", plus: "+", যোগ: "+",
  মাইনাস: "−", minus: "−", বিয়োগ: "−",
  গুণ: "×", ইনটু: "×", into: "×", times: "×",
  ভাগ: "÷", divided: "÷",
  সমান: "=", ইকুয়াল: "=", equals: "=", equal: "=",
  পাই: "π", pi: "π", থিটা: "θ", theta: "θ", আলফা: "α", alpha: "α",
  ইনফিনিটি: "∞", infinity: "∞", ডিগ্রি: "°", degree: "°",
};
const NUMBERS: Record<string, string> = {
  শূন্য: "0", zero: "0", এক: "1", one: "1", দুই: "2", two: "2", তিন: "3", three: "3", চার: "4", four: "4",
  পাঁচ: "5", five: "5", ছয়: "6", six: "6", সাত: "7", seven: "7", আট: "8", eight: "8", নয়: "9", nine: "9", দশ: "10", ten: "10",
};
const SKIP = new Set(["এর", "-এর", "of", "the"]);

/** শব্দের তালিকা থেকে সারি (ঘাত, ভগ্নাংশ, মূল বোঝে) */
function words(list: string[]): QbMathRow {
  const atoms: QbMathItem[] = [];
  for (let at = 0; at < list.length; at++) {
    const word = list[at];
    const lower = word.toLowerCase();
    if (SKIP.has(lower)) continue;
    if (["স্কয়ার", "square", "squared", "বর্গ"].includes(lower) || ["কিউব", "cube", "cubed", "ঘন"].includes(lower)) {
      const base = atoms.pop() ?? text("");
      atoms.push({ t: "sup", s: [[base], [text(["কিউব", "cube", "cubed", "ঘন"].includes(lower) ? "3" : "2")]] });
      continue;
    }
    if (["বাই", "by", "over"].includes(lower) && atoms.length && at + 1 < list.length) {
      const top = atoms.pop()!;
      const bottom = words([list[++at]]);
      atoms.push({ t: "frac", s: [[top], bottom] });
      continue;
    }
    if (["রুট", "root"].includes(lower)) {
      // "রুট ওভার a প্লাস b" = √(a + b): বাকি সবটা মূলের ভেতরে
      if (["ওভার", "over"].includes(list[at + 1]?.toLowerCase() ?? "")) {
        atoms.push({ t: "sqrt", s: [words(list.slice(at + 2))] });
        break;
      }
      if (at + 1 < list.length) atoms.push({ t: "sqrt", s: [words([list[++at]])] });
      continue;
    }
    if (OPERATORS[lower]) {
      atoms.push(text(` ${OPERATORS[lower]} `));
      continue;
    }
    atoms.push(text(NUMBERS[lower] ?? word));
  }
  return atoms;
}

function parse(input: string): QbMathRow {
  const clean = input.trim().replace(/\s+/g, " ");
  // "০ থেকে ১ পর্যন্ত x স্কয়ার এর যোগজ dx" / "integral from 0 to 1 of x square dx"
  const bangla = /^(.+?) থেকে (.+?) পর্যন্ত (.+?) (?:এর |-এর )?যোগজ ?(.*)$/u.exec(clean);
  const english = /^integral from (.+?) to (.+?) of (.+)$/i.exec(clean);
  const match = bangla ?? english;
  if (match) {
    const [, lo, hi, body, rest = ""] = match;
    return [{ t: "int", s: [words(lo.split(" ")), words(hi.split(" "))] }, ...words(body.split(" ")), ...words(rest.split(" ").filter(Boolean))];
  }
  // সীমা ছাড়া "যোগজ" শব্দটা শুধু ∫ চিহ্ন
  return words(clean.split(" ").map((word) => (["যোগজ", "integral"].includes(word.toLowerCase()) ? "∫" : word)));
}

export async function qbMathFromText(input: unknown): Promise<QbMathResult> {
  const user = await getMockStaff();
  if (!user || !hasQbPermission(user, "addQuestion")) return { ok: false, reason: "permission" };
  if (typeof input !== "string" || !input.trim() || input.length > 300) return { ok: false, reason: "unclear" };
  const row = qbMathNormalize(parse(input));
  const empty = row.every((item) => item.t === "x" && item.v.trim() === "");
  return empty ? { ok: false, reason: "unclear" } : { ok: true, row };
}

/** ছবি থেকে (mock): ছবি server-এ আসে না, ফল নমুনা */
export async function qbMathFromImage(): Promise<QbMathResult> {
  const user = await getMockStaff();
  if (!user || !hasQbPermission(user, "addQuestion")) return { ok: false, reason: "permission" };
  return { ok: true, row: QB_MATH_SAMPLE };
}

