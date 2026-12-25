// Form-এর দুই ভাষার লেখা আর API-র রূপের মাঝের হিসাব; কোর্স, সিলেবাস আর শ্রেণির form-এ একই।

export type Words = { bn: string; en: string };
export type ApiText = { bn: string; en?: string };
export type LineProblem = "tooMany" | "tooLong" | "missing";

export const wordsOf = (text: ApiText | null): Words => ({ bn: text?.bn ?? "", en: text?.en ?? "" });
/** API-ও একই রূপে জমা রাখে: "য়" এক অক্ষরে বা দুই অক্ষরে লেখা যায়, দেখতে এক। নইলে নিজের লেখাই অন্যের বদল মনে হতো। */
export const cleaned = (text: string) => text.trim().normalize("NFC");
export const isBlank = ({ bn, en }: Words) => bn.trim() === "" && en.trim() === "";
export const tooLong = ({ bn, en }: Words, max: number) => cleaned(bn).length > max || cleaned(en).length > max;
export function textOf({ bn, en }: Words): ApiText {
  const [bangla, english] = [cleaned(bn), cleaned(en)];
  return english ? { bn: bangla, en: english } : { bn: bangla };
}
export const tidyText = ({ bn, en }: ApiText): ApiText => textOf({ bn, en: en ?? "" });

/** ঘরের ক্রম সবসময় এক, তাই লেখা মিলিয়েই বলা যায় দুটো এক কি না */
export const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** এক লাইনে একটা; English-এর লাইন বাংলার একই নম্বর লাইনের সাথে */
export function readLines({ bn, en }: Words, max: number, maxRows: number): { value: ApiText[]; problem?: LineProblem } {
  const [bangla, english] = [bn.split("\n"), en.split("\n")];
  const lines = Array.from({ length: Math.max(bangla.length, english.length) }, (_, index) => ({
    bn: bangla[index] ?? "",
    en: english[index] ?? "",
  })).filter((line) => !isBlank(line));
  const problem =
    lines.length > maxRows
      ? "tooMany"
      : lines.some((line) => tooLong(line, max))
        ? "tooLong"
        : lines.some((line) => line.bn.trim() === "")
          ? "missing"
          : undefined;
  return { value: lines.map(textOf), problem };
}

/** উল্টোটা: তালিকা থেকে লেখার ঘর। কোনোটায় English না থাকলে সেই ঘর ফাঁকাই থাকে। */
export const linesOf = (texts: ApiText[]): Words => ({
  bn: texts.map(({ bn }) => bn).join("\n"),
  en: texts.some(({ en }) => en) ? texts.map(({ en }) => en ?? "").join("\n") : "",
});
