// Q-03 ঘরে বসানো ছবি বা গ্রাফ (Q3-5, spec §২.৫, wireframe Q03-Graph)।
// জমা থাকে `<span data-fig="…">` হিসেবে: ভেতরে ছবির ঠিকানা আর "ছবি না এলে শিক্ষার্থী যা দেখবে" লেখা,
// `encodeURIComponent(JSON)` করে (সমীকরণের `data-eq`-এর মতো; উদ্ধৃতি-চিহ্ন বা `<` থাকে না, তাই attribute ভাঙে না)।
// Server (`sanitizeQbRich`) এটা খুলে যাচাই করে নতুন করে লেখে; ভেতরের সব (editor-এর `<img>`) বাদ যায়,
// দেখানোর জায়গায় browser আবার বানায়। DOM লাগে না, তাই server আর browser দুই জায়গাতেই চলে।
//
// ঠিকানা কোথা থেকে:
// - Mock: browser-এর নিজের `blob:` ঠিকানা (ছবি কোথাও upload হয় না, পাতা বন্ধ হলে আর পাওয়া যায় না)।
// - Backend এলে: upload-এর পর পাওয়া `https://` (নিজেদের storage/CDN) বা সাইটের নিজের `/…` ঠিকানা।
//   তখন `https://`-এ শুধু নিজেদের host রাখা হবে (এখানে host-এর তালিকা নেই, তাই যেকোনো https)।
// `javascript:`, `data:`, `//অন্য-সাইট` কখনো না।

export type QbFigure = {
  /** ছবির ঠিকানা */
  src: string;
  /** ছবি না এলে (দুর্বল ইন্টারনেট, দেরি) শিক্ষার্থী যা দেখবে; screen reader-ও এটা পড়ে */
  alt: string;
};

export const QB_FIGURE_ALT_MAX = 300;
const SRC_MAX = 2_000;
const SRC = /^(?:blob:https?:\/\/[^\s"'<>\\]+|https:\/\/[^\s"'<>\\/][^\s"'<>\\]*|\/[^\s"'<>\\/][^\s"'<>\\]*)$/;

/** ঠিকানাটা রাখা যায় কিনা */
export function qbFigureSrcOk(src: string): boolean {
  return src.length <= SRC_MAX && SRC.test(src);
}

export function qbFigureEncode(figure: QbFigure): string {
  return encodeURIComponent(JSON.stringify({ u: figure.src, a: figure.alt.slice(0, QB_FIGURE_ALT_MAX) }));
}

/** `data-fig`-এর মান থেকে ছবি (ভুল বা অচেনা ঠিকানা হলে null) */
export function qbFigureDecode(value: string): QbFigure | null {
  try {
    const raw: unknown = JSON.parse(decodeURIComponent(value));
    if (typeof raw !== "object" || raw === null) return null;
    const { u, a } = raw as Record<string, unknown>;
    if (typeof u !== "string" || !qbFigureSrcOk(u)) return null;
    // এক লাইনে (নতুন লাইন, tab ইত্যাদি ফাঁকা জায়গা হয়ে যায়)
    const alt = typeof a === "string" ? a.replace(/\s+/g, " ").trim().slice(0, QB_FIGURE_ALT_MAX) : "";
    return { src: u, alt };
  } catch {
    return null;
  }
}
