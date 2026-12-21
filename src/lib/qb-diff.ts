// Q-04 বদলানো প্রশ্নের আগে-পরে (wireframe Q04-Changed): শব্দ ধরে কী বাদ গেল আর কী এল।
// ছোট লেখা (প্রশ্ন, অপশন, ব্যাখ্যা), তাই সাধারণ LCS যথেষ্ট; নতুন package না।

export type QbDiffPart = { text: string; kind: "same" | "del" | "ins" };

/** HTML থেকে সাধারণ লেখা (tag বাদ, `&amp;` ইত্যাদি ফেরত) */
export function qbPlainText(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<[^>]+>/g, "")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&");
}

/** দুই লেখার শব্দ-ধরা পার্থক্য: পাশাপাশি একই ধরনের টুকরো জোড়া */
export function qbWordDiff(before: string, after: string): QbDiffPart[] {
  const a = before.split(/(\s+)/).filter(Boolean);
  const b = after.split(/(\s+)/).filter(Boolean);
  const table = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i -= 1) {
    for (let j = b.length - 1; j >= 0; j -= 1) {
      table[i][j] = a[i] === b[j] ? table[i + 1][j + 1] + 1 : Math.max(table[i + 1][j], table[i][j + 1]);
    }
  }
  const out: QbDiffPart[] = [];
  const push = (text: string, kind: QbDiffPart["kind"]) => {
    const last = out[out.length - 1];
    if (last && last.kind === kind) last.text += text;
    else out.push({ text, kind });
  };
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      push(a[i], "same");
      i += 1;
      j += 1;
    } else if (table[i + 1][j] >= table[i][j + 1]) {
      push(a[i], "del");
      i += 1;
    } else {
      push(b[j], "ins");
      j += 1;
    }
  }
  while (i < a.length) push(a[i++], "del");
  while (j < b.length) push(b[j++], "ins");
  return out;
}
