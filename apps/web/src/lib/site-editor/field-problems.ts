import { cleaned, isBlank, tooLong, type Words } from "@/lib/course-editor/text";
import { toEnglishDigits } from "@/lib/profile-validation";

// মেন্টর (G-24) আর সাইটের লেখার (G-25) form-এ একই যাচাই। চূড়ান্ত যাচাই API-র; এখানে শুধু লেখার সময়ই জানানো।

export type Problem =
  /** খসড়ায় থাকতে পারে, সাইটে যেতে পারে না */
  | "missing"
  | "bangla"
  | "highlight"
  | "photo"
  | "sections"
  /** API খসড়াতেও নেয় না */
  | "tooLong"
  | "tooMany"
  | "link"
  | "video"
  | "year"
  | "whatsapp"
  | "phone"
  | "email";
/** ঘরের নাম ধরে, যেমন "privacy.summary" */
export type Problems = Partial<Record<string, Problem>>;
export type FormRead<Value> = { value: Value; problems: Problems };

const onlyForSite: Problem[] = ["missing", "bangla", "highlight", "photo", "sections"];
/** এমন কিছু আছে যা জমাই হবে না */
export const isHeld = (problems: Problems) => Object.values(problems).some((problem) => problem && !onlyForSite.includes(problem));

export const collect = (entries: [name: string, problem: Problem | null | undefined][]): Problems =>
  Object.fromEntries(entries.filter((entry): entry is [string, Problem] => Boolean(entry[1])));

export function wordsProblem(words: Words, max: number, { required = false } = {}): Problem | null {
  if (tooLong(words, max)) return "tooLong";
  if (words.bn.trim()) return null;
  if (!isBlank(words)) return "bangla";
  return required ? "missing" : null;
}

const LINK_MAX = 500;

/** "facebook.com/x" লিখলেও চলে; http থাকলে https। */
export function readLink(text: string): { value: string | null; problem?: Problem } {
  const typed = cleaned(text);
  if (!typed) return { value: null };
  const link = /^https?:\/\//i.test(typed) ? typed.replace(/^https?/i, "https") : `https://${typed}`;
  if (link.length > LINK_MAX || /[\s\\]/.test(link) || !URL.canParse(link)) return { value: null, problem: "link" };
  const { hostname, username } = new URL(link);
  return username || !hostname.includes(".") ? { value: null, problem: "link" } : { value: link };
}

/** `fits`: ফাঁকা, dash আর দেশের + বাদে শুধু ইংরেজি অঙ্ক ধরে মেলে */
export function readNumber(text: string, fits: RegExp): string | null | undefined {
  const digits = toEnglishDigits(text).replace(/[\s().-]/g, "");
  if (!digits) return null;
  return fits.test(digits) ? digits : undefined;
}
