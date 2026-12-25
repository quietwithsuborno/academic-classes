/**
 * নামের প্রথম "অক্ষর" (grapheme)। শুধু name[0] নিলে "মেহেদী"-র মতো নামে অর্ধেক অক্ষর বা কারচিহ্ন আলাদা হয়ে যেত;
 * Intl.Segmenter পুরো অক্ষর ধরে রাখে।
 */
export function getInitial(name: string): string {
  const segments = new Intl.Segmenter("bn", { granularity: "grapheme" }).segment(name.trim());
  const first = segments[Symbol.iterator]().next();
  return first.done ? "" : first.value.segment;
}

/** "রাকিব হাসান" → "রা. হাসান": বন্ধুরা চিনবে, অচেনা কেউ পুরো নাম পাবে না (D-293)। এক শব্দের নামে লুকানোর কিছু নেই। */
export function shortName(name: string): string {
  const words = name.trim().split(/\s+/);
  return words.length < 2 ? words[0] : `${getInitial(words[0])}. ${words[words.length - 1]}`;
}
