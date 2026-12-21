// Q-03 "এমন প্রশ্ন আগে থেকেই আছে" (Q3-6, wireframe Q03-Duplicate, spec §৫): লেখা প্রায় একই কিনা।
// লেখা থেকে tag, সমীকরণ/ছবি, দাঁড়ি-কমা আর ফাঁকা জায়গা বাদ দিয়ে ৩ অক্ষরের টুকরো (trigram), তারপর দুই লেখার
// টুকরোর মিল (Dice: 2 × মিল / মোট)। শব্দ ধরে না মিলিয়ে অক্ষর ধরে, কারণ বাংলায় বিভক্তি ("ভেক্টরের" / "ভেক্টর")
// বদলালেও বেশির ভাগ টুকরো একই থাকে। Backend এলে এটা database-এর কাজ (pg_trgm), নিয়ম একই।

/** তুলনার জন্য লেখা: tag আর embed বাদ, ছোট হাতের, শুধু অক্ষর আর অঙ্ক */
export function qbSimilarText(html: string): string {
  return html
    .replace(/<span[^>]*data-(?:eq|fig)[^>]*>.*?<\/span>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&[a-z#0-9]+;/gi, " ")
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, "");
}

function trigrams(text: string): Map<string, number> {
  const out = new Map<string, number>();
  const chars = Array.from(text);
  for (let at = 0; at + 3 <= chars.length; at += 1) {
    const key = chars.slice(at, at + 3).join("");
    out.set(key, (out.get(key) ?? 0) + 1);
  }
  return out;
}

/** দুই লেখার মিল, ০ (একদম আলাদা) থেকে ১ (হুবহু) */
export function qbSimilarity(a: string, b: string): number {
  const left = qbSimilarText(a);
  const right = qbSimilarText(b);
  if (!left || !right) return 0;
  if (left === right) return 1;
  const x = trigrams(left);
  const y = trigrams(right);
  let shared = 0;
  let total = 0;
  for (const [key, count] of x) {
    shared += Math.min(count, y.get(key) ?? 0);
    total += count;
  }
  for (const count of y.values()) total += count;
  return total === 0 ? 0 : (2 * shared) / total;
}
