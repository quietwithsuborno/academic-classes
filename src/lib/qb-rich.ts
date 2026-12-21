import { qbWriteSettings } from "@/config/site";
import { qbFigureDecode, qbFigureEncode } from "@/lib/qb-figure";
import { qbMathDecode, qbMathEncode, qbMathIsBlank } from "@/lib/qb-math";

// Q-03 প্রতিটা ঘরের লেখা (Q3-3, spec §২.৫): মোটা/বাঁকা/নিচে দাগ, উপরে-নিচে ছোট, ফন্ট, টেবিল।
// জমা থাকে ছোট একটা HTML হিসেবে, শুধু নিচের tag-গুলো (আর কিছু না): browser-এর contenteditable যা বানায়, server
// সেটা এখানে পরিষ্কার করে। কোনো attribute থাকে না, শুধু ফন্টের `data-font` (তালিকার id হলে)।
// Package ছাড়া (DOM লাগে না, server-এও চলে): লেখাটা tag আর লেখায় ভাগ, অনুমোদিত tag নতুন করে লেখা, বাকি সব
// tag বাদ, লেখার `<` `>` escape — তাই script/onerror/style কিছুই পার পায় না। Backend এলে একই নিয়ম সেখানে।
// সমীকরণ (Q3-4): `<span data-eq="…">` — গঠনটা `qbMathDecode` দিয়ে যাচাই করে নতুন করে লেখা, ভেতরের সব
// (editor-এ বসানো MathML) বাদ; দেখানোর সময় গঠন থেকে আবার MathML বানানো হয়।
// ছবি বা গ্রাফ (Q3-5): `<span data-fig="…">` — ঠিকানা আর "ছবি না এলে" লেখা `qbFigureDecode` দিয়ে যাচাই (শুধু
// `blob:`, `https://`, সাইটের `/…`), ভেতরের `<img>` বাদ। `<img>` tag নিজে কখনো রাখা হয় না।

/** tag → যে নামে রাখা হবে (strong/em browser ভেদে আসে) */
const ALLOWED: Record<string, string> = {
  b: "b",
  strong: "b",
  i: "i",
  em: "i",
  u: "u",
  sup: "sup",
  sub: "sub",
  br: "br",
  div: "div",
  p: "div",
  span: "span",
  table: "table",
  tbody: "tbody",
  tr: "tr",
  td: "td",
  th: "td",
};
const VOID = new Set(["br"]);
const TAG = /<(\/?)([a-zA-Z][a-zA-Z0-9]*)\b([^<>]*)>/g;
const FONT_IDS: readonly string[] = qbWriteSettings.fonts.map((font) => font.id);

// লেখার `<` `>` escape; editor-এর অদৃশ্য অক্ষর (x²-এর পরে কার্সর রাখতে বসানো) বাদ
const escapeText = (text: string) => text.replace(/\u200b/g, "").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Browser বা অন্য কোথাও থেকে আসা HTML থেকে শুধু অনুমোদিত অংশ রাখা (tag ঠিকমতো বন্ধ করা) */
export function sanitizeQbRich(input: string, max = 20_000): string {
  const html = input.slice(0, max);
  const out: string[] = [];
  const open: string[] = [];
  let last = 0;
  // সমীকরণ/ছবির span-এর ভেতরে থাকলে কতটা span গভীরে (0 = বাইরে)
  let skip = 0;
  for (const match of html.matchAll(TAG)) {
    const tag = match[2].toLowerCase();
    if (skip > 0) {
      if (tag === "span") skip += match[1] ? -1 : 1;
      last = match.index + match[0].length;
      continue;
    }
    out.push(escapeText(html.slice(last, match.index)));
    last = match.index + match[0].length;
    if (tag === "span" && !match[1]) {
      const encoded = /data-eq\s*=\s*"([^"]*)"/i.exec(match[3])?.[1];
      if (encoded !== undefined) {
        const row = qbMathDecode(encoded);
        if (row && !qbMathIsBlank(row)) out.push(`<span data-eq="${qbMathEncode(row)}"></span>`);
        skip = 1;
        continue;
      }
      const figure = /data-fig\s*=\s*"([^"]*)"/i.exec(match[3])?.[1];
      if (figure !== undefined) {
        const decoded = qbFigureDecode(figure);
        if (decoded) out.push(`<span data-fig="${qbFigureEncode(decoded)}"></span>`);
        skip = 1;
        continue;
      }
    }
    const name = ALLOWED[tag];
    if (!name) continue;
    if (match[1]) {
      // বন্ধ: খোলা থাকলে তার উপরেরগুলোসহ বন্ধ, না থাকলে বাদ
      const at = open.lastIndexOf(name);
      if (at === -1) continue;
      while (open.length > at) out.push(`</${open.pop()}>`);
      continue;
    }
    if (VOID.has(name)) {
      out.push("<br>");
      continue;
    }
    const font = name === "span" ? /data-font\s*=\s*["']?([a-z0-9-]+)/i.exec(match[3])?.[1] : undefined;
    out.push(font && FONT_IDS.includes(font) ? `<span data-font="${font}">` : `<${name}>`);
    open.push(name);
  }
  if (skip === 0) out.push(escapeText(html.slice(last)));
  while (open.length) out.push(`</${open.pop()}>`);
  return out.join("");
}

/** ঘরে আসলে কিছু লেখা আছে কিনা (খালি tag, `<br>`, ফাঁকা জায়গা বাদে) */
export function qbRichIsBlank(html: string): boolean {
  if (/data-(eq|fig)\s*=/.test(html)) return false;
  const text = html
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;|&#160;|\u00a0|\u200b/g, "")
    .trim();
  return text === "";
}

/** সাধারণ লেখা (পুরোনো প্রশ্ন, mock) থেকে ঘরের HTML */
export function qbPlainToRich(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\n/g, "<br>");
}
