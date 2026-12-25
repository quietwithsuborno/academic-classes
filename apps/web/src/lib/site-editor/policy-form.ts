import type { SiteDraft, SiteValue } from "@/lib/api/staff-types";
import { isBlank, linesOf, readLines, textOf, tooLong, type Words, wordsOf } from "@/lib/course-editor/text";
import type { PolicyKey } from "@/lib/types";
import { collect, type FormRead, type Problem, wordsProblem } from "./field-problems";

// G-25 "নীতিমালা" (AS-B20)। একটা অংশের লেখায় এক লাইনে একটা কথা।

const limits = { summary: 500, summaryLines: 20, title: 200, point: 2000, points: 50 };
export const maxSections = 50;
export const policyKeys = ["privacy", "refund", "terms"] as const satisfies PolicyKey[];

type ApiPolicy = SiteValue<"policies">["privacy"];
type ApiSection = ApiPolicy["sections"][number];
export type SectionRow = {
  id: string;
  /** সাইটে এই অংশের ঠিকানা (`#…`); নতুন অংশে API নিজে বানায় */
  anchor?: string;
  title: Words;
  text: Words;
  /** লাইনের শেষে আরেকটা নীতির link; লাইনের নম্বর ধরে, `text`-এর সমান লম্বা */
  links: (PolicyKey | null)[];
};
export type PolicyForm = { isPublished: boolean; summary: Words; sections: SectionRow[] };
export type PoliciesForm = Record<PolicyKey, PolicyForm>;

const formOf = ({ isPublished, summary, sections }: ApiPolicy): PolicyForm => ({
  isPublished,
  summary: linesOf(summary),
  sections: sections.map(({ id, title, points }, index) => ({
    id: `saved-${index}`,
    anchor: id,
    title: wordsOf(title),
    text: linesOf(points),
    // একটা কথার ভেতরেই লাইন ভাঙা থাকলে link শেষ লাইনে
    links: points.flatMap(({ bn, linkTo }) => [...bn.split("\n").slice(1).map(() => null), linkTo ?? null]),
  })),
});

export function policiesForm({ live, draft }: SiteDraft<"policies">): PoliciesForm {
  const { privacy, refund, terms } = draft ?? live;
  return { privacy: formOf(privacy), refund: formOf(refund), terms: formOf(terms) };
}

export const newSection = (): SectionRow => ({
  id: crypto.randomUUID(),
  title: { bn: "", en: "" },
  text: { bn: "", en: "" },
  links: [],
});

/**
 * লেখা বদলালে link যেন নিজের লাইনের সাথেই থাকে। উপরের আর নিচের না-বদলানো লাইনগুলো মিলিয়ে নেওয়া; মাঝে সমান সংখ্যক
 * লাইন থাকলে সেগুলোও জায়গা ধরে, নইলে ওই লাইনটাই মোছা হয়েছে।
 */
export function moveLinks(before: string, after: string, links: SectionRow["links"]): SectionRow["links"] {
  const [old, next] = [before.split("\n"), after.split("\n")];
  const shorter = Math.min(old.length, next.length);
  let top = 0;
  while (top < shorter && old[top] === next[top]) top += 1;
  let bottom = 0;
  while (bottom < shorter - top && old.at(-1 - bottom) === next.at(-1 - bottom)) bottom += 1;
  return next.map((_, index) => {
    if (index < top) return links[index] ?? null;
    if (index >= next.length - bottom) return links[index - next.length + old.length] ?? null;
    // মাঝের অংশে লাইন বাড়লে বা কমলে শুরুর দিক থেকে মেলে: লাইনের শেষে Enter চাপলে link আগের লাইনেই থাকে
    return index < old.length - bottom ? (links[index] ?? null) : null;
  });
}

function readPoints({ text, links }: SectionRow): ApiSection["points"] {
  const [bangla, english] = [text.bn.split("\n"), text.en.split("\n")];
  return Array.from({ length: Math.max(bangla.length, english.length) }, (_, index) => {
    const linkTo = links[index];
    return { words: { bn: bangla[index] ?? "", en: english[index] ?? "" }, linkTo };
  })
    .filter(({ words }) => !isBlank(words))
    .map(({ words, linkTo }) => ({ ...textOf(words), ...(linkTo && { linkTo }) }));
}

export const isBlankSection = ({ title, text }: SectionRow) => isBlank(title) && isBlank(text);

function readPolicy(key: PolicyKey, { isPublished, summary, sections }: PolicyForm) {
  const lines = readLines(summary, limits.summary, limits.summaryLines);
  const problems: [string, Problem | null | undefined][] = [
    [`${key}.summary`, lines.problem === "missing" ? "bangla" : lines.problem],
    [`${key}.sections`, isPublished && sections.every(isBlankSection) ? "sections" : null],
  ];
  const value = sections.map((section) => {
    const points = readPoints(section);
    const isTooLong = points.some(({ bn, en = "" }) => tooLong({ bn, en }, limits.point));
    problems.push(
      [`${key}.${section.id}.title`, wordsProblem(section.title, limits.title, { required: points.length > 0 })],
      [
        `${key}.${section.id}.text`,
        points.length > limits.points ? "tooMany" : isTooLong ? "tooLong" : points.some(({ bn }) => !bn) ? "bangla" : null,
      ],
    );
    return { ...(section.anchor && { id: section.anchor }), title: textOf(section.title), points };
  });
  return { value: { isPublished, summary: lines.value, sections: value }, problems };
}

export function readPolicies(form: PoliciesForm): FormRead<SiteValue<"policies">> {
  const [privacy, refund, terms] = policyKeys.map((key) => readPolicy(key, form[key]));
  return {
    value: { privacy: privacy.value, refund: refund.value, terms: terms.value },
    problems: collect([privacy, refund, terms].flatMap(({ problems }) => problems)),
  };
}
