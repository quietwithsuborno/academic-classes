import type { CourseContent, CourseListing, StaffCourse } from "@/lib/api/staff-types";
import { getYouTubeId } from "@/lib/youtube";

// G-23-এর ঘরগুলো আর API-র রূপের মাঝের হিসাব। এখানে কোনো React নেই।
//
// ঘরে যা লেখা হয় তা হুবহু থাকে (`CourseForm`); পাঠানোর সময় সাজানো হয় (`readForm`)। যে ঘরের লেখা এখন পাঠানো যায় না
// (যেমন উত্তর ছাড়া প্রশ্ন), সেখানে আগের জমা মানটাই যায় আর ঘরটা `problems`-এ থাকে: বাকি ঘরগুলো তাতে আটকায় না।

export type Words = { bn: string; en: string };
export type FaqRow = { id: string; question: Words; answer: Words };

export const displayKeys = [
  "showGradeTag",
  "showPriceBadge",
  "showFeatures",
  "showLectureCount",
  "showRating",
  "showEnrolledCount",
  "showMentors",
  "showFaqs",
] as const;
export type DisplayKey = (typeof displayKeys)[number];

type ContentForm = {
  description: Words;
  /** YouTube-এর link */
  video: string;
  /** এক লাইনে একটা */
  features: Words;
  faqs: FaqRow[];
};
type ListingForm = {
  title: Words;
  slug: string;
  mentorIds: string[];
  isFree: boolean;
  /** যেমন লেখা হয়েছে, বাংলা বা ইংরেজি অঙ্কে */
  amount: string;
  display: Partial<Record<DisplayKey, boolean>>;
  imageFileId: string | null;
};
export type CourseForm = ContentForm & ListingForm;

export type CourseParts = { content: CourseContent; listing: CourseListing };
export type CoursePart = keyof CourseParts;
export const courseParts: CoursePart[] = ["content", "listing"];

export type Problem = "missing" | "tooLong" | "tooMany" | "video" | "price";
export type FormField = "title" | "price" | "description" | "video" | "features" | "faqs";
export type Problems = Partial<Record<FormField, Problem>>;

/** API-র সীমা (packages/contracts/src/catalog.ts) */
export const limits = { title: 150, description: 5000, feature: 200, question: 300, answer: 2000, rows: 30, price: 1_000_000 };

type ApiText = { bn: string; en?: string };

const wordsOf = (text: ApiText | null): Words => ({ bn: text?.bn ?? "", en: text?.en ?? "" });
/** API-ও একই রূপে জমা রাখে: "য়" এক অক্ষরে বা দুই অক্ষরে লেখা যায়, দেখতে এক। নইলে নিজের লেখাই অন্যের বদল মনে হতো। */
const cleaned = (text: string) => text.trim().normalize("NFC");
const isBlank = ({ bn, en }: Words) => bn.trim() === "" && en.trim() === "";
const tooLong = ({ bn, en }: Words, max: number) => cleaned(bn).length > max || cleaned(en).length > max;
function textOf({ bn, en }: Words): ApiText {
  const [bangla, english] = [cleaned(bn), cleaned(en)];
  return english ? { bn: bangla, en: english } : { bn: bangla };
}

// ---------- তুলনা ----------

/** ঘরের ক্রম সবসময় এক, তাই লেখা মিলিয়েই বলা যায় দুটো এক কি না */
const tidyText = ({ bn, en }: ApiText): ApiText => textOf({ bn, en: en ?? "" });
const tidyDisplay = (display: CourseListing["display"]) =>
  Object.fromEntries(displayKeys.flatMap((key) => (display[key] === undefined ? [] : [[key, display[key]]])));

export const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

const tidyContent = ({ description, overviewVideo, features, faqs }: CourseContent): CourseContent => ({
  description: description && tidyText(description),
  overviewVideo,
  features: features.map(tidyText),
  faqs: faqs.map(({ question, answer }) => ({ question: tidyText(question), answer: tidyText(answer) })),
});
const tidyListing = ({ title, slug, mentorIds, priceTaka, display, imageFileId }: CourseListing): CourseListing => ({
  title: tidyText(title),
  slug,
  mentorIds,
  priceTaka,
  display: tidyDisplay(display),
  imageFileId,
});

/** `live`: সাইটে (বা খসড়ায়) যা আছে। `current`: শেষ যা জমা হয়েছে, মানে page-এ যা দেখানোর কথা। */
export function partsOf(course: StaffCourse): { live: CourseParts; current: CourseParts } {
  const live: CourseParts = {
    content: tidyContent({
      description: course.description,
      overviewVideo: course.overviewVideoId,
      features: course.features,
      faqs: course.faqs,
    }),
    listing: tidyListing({ ...course, slug: course.slug ?? "", imageFileId: course.image?.id ?? null }),
  };
  const { content, listing } = course.drafts;
  return {
    live,
    current: {
      content: content ? tidyContent(content) : live.content,
      listing: listing ? tidyListing(listing) : live.listing,
    },
  };
}

// ---------- API থেকে ঘরে ----------

const formOf: { [Part in CoursePart]: (value: CourseParts[Part]) => Partial<CourseForm> } = {
  content: ({ description, overviewVideo, features, faqs }) => ({
    description: wordsOf(description),
    video: overviewVideo ? `https://youtu.be/${overviewVideo}` : "",
    features: {
      bn: features.map(({ bn }) => bn).join("\n"),
      en: features.some(({ en }) => en) ? features.map(({ en }) => en ?? "").join("\n") : "",
    },
    faqs: faqs.map(({ question, answer }, index) => ({
      id: `saved-${index}`,
      question: wordsOf(question),
      answer: wordsOf(answer),
    })),
  }),
  listing: ({ title, slug, mentorIds, priceTaka, display, imageFileId }) => ({
    title: wordsOf(title),
    slug,
    mentorIds,
    isFree: priceTaka === 0,
    amount: priceTaka ? String(priceTaka) : "",
    display,
    imageFileId,
  }),
};

export const partOfForm = (part: CoursePart, parts: CourseParts): Partial<CourseForm> =>
  part === "content" ? formOf.content(parts.content) : formOf.listing(parts.listing);

export const newForm = (parts: CourseParts) =>
  ({ ...formOf.content(parts.content), ...formOf.listing(parts.listing) }) as CourseForm;

export const newFaq = (): FaqRow => ({
  id: crypto.randomUUID(),
  question: { bn: "", en: "" },
  answer: { bn: "", en: "" },
});

// ---------- ঘর থেকে API-তে ----------

export function readPrice(isFree: boolean, amount: string): { value: number | null; problem?: Problem } {
  if (isFree) return { value: 0 };
  const digits = amount.replace(/[০-৯]/g, (digit) => String("০১২৩৪৫৬৭৮৯".indexOf(digit))).replace(/[\s,৳]/g, "");
  if (digits === "") return { value: null, problem: "missing" };
  const value = Number(digits);
  // ০ লিখলে ফ্রি হয়ে যেত; ফ্রি করার আলাদা ঘর আছে
  if (!/^\d+$/.test(digits) || value < 1 || value > limits.price) return { value: null, problem: "price" };
  return { value };
}

function readFeatures({ bn, en }: Words) {
  const [bangla, english] = [bn.split("\n"), en.split("\n")];
  const lines = Array.from({ length: Math.max(bangla.length, english.length) }, (_, index) => ({
    bn: bangla[index] ?? "",
    en: english[index] ?? "",
  })).filter((line) => !isBlank(line));
  return {
    value: lines.map(textOf),
    problem: problemOf([
      ["tooMany", lines.length > limits.rows],
      ["tooLong", lines.some((line) => tooLong(line, limits.feature))],
      ["missing", lines.some((line) => line.bn.trim() === "")],
    ]),
  };
}

export const faqProblem = ({ question, answer }: FaqRow): Problem | undefined =>
  isBlank(question) && isBlank(answer)
    ? undefined
    : problemOf([
        ["tooLong", tooLong(question, limits.question) || tooLong(answer, limits.answer)],
        ["missing", question.bn.trim() === "" || answer.bn.trim() === ""],
      ]);

const problemOf = (checks: [Problem, boolean][]) => checks.find(([, found]) => found)?.[0];

/**
 * এখনকার ঘর থেকে পাঠানোর মান। `unfinished`: অসম্পূর্ণ লেখাও জমা রাখা যায় কি না। প্রকাশিত কোর্সে যায় (জমা থাকে, সাইটে
 * যায় না), খসড়ায় যায় না। `held`: যে ভাগে এমন লেখা আছে যা এখনো পাঠানো যাচ্ছে না।
 */
export function readForm(form: CourseForm, saved: CourseParts, { unfinished }: { unfinished: boolean }) {
  const problems: Problems = {};
  const held = { content: false, listing: false };
  /** সমস্যা থাকলে লিখে রাখে, আর দরকার হলে আগের মানটা দেয় */
  const take = <T>(part: CoursePart, field: FormField, value: T, problem: Problem | undefined, before: T): T => {
    if (!problem) return value;
    problems[field] = problem;
    if (problem === "missing" && unfinished) return value;
    held[part] = true;
    return before;
  };

  const videoId = getYouTubeId(form.video.trim());
  const features = readFeatures(form.features);
  const faqs = form.faqs.filter(({ question, answer }) => !isBlank(question) || !isBlank(answer));
  const faqIssues = faqs.map(faqProblem).filter((problem) => problem !== undefined);
  const { description, title } = form;
  const content: CourseContent = {
    description: take(
      "content",
      "description",
      isBlank(description) ? null : textOf(description),
      problemOf([
        ["tooLong", tooLong(description, limits.description)],
        ["missing", !isBlank(description) && description.bn.trim() === ""],
      ]),
      saved.content.description,
    ),
    overviewVideo: take(
      "content",
      "video",
      videoId,
      form.video.trim() !== "" && !videoId ? "video" : undefined,
      saved.content.overviewVideo,
    ),
    features: take("content", "features", features.value, features.problem, saved.content.features),
    faqs: take(
      "content",
      "faqs",
      faqs.map(({ question, answer }) => ({ question: textOf(question), answer: textOf(answer) })),
      // "missing" শেষে: বাকিগুলো কোনো কোর্সেই পাঠানো যায় না
      faqs.length > limits.rows ? "tooMany" : (faqIssues.find((problem) => problem !== "missing") ?? faqIssues[0]),
      saved.content.faqs,
    ),
  };

  const price = readPrice(form.isFree, form.amount);
  const listing: CourseListing = {
    title: take(
      "listing",
      "title",
      textOf(title),
      problemOf([
        ["tooLong", tooLong(title, limits.title)],
        ["missing", title.bn.trim() === ""],
      ]),
      saved.listing.title,
    ),
    slug: form.slug,
    mentorIds: form.mentorIds,
    priceTaka: price.value,
    display: tidyDisplay(form.display),
    imageFileId: form.imageFileId,
  };
  // দাম না থাকা অসম্পূর্ণ লেখা না, সব কোর্সেই জমা রাখা যায়
  if (price.problem === "missing") problems.price = "missing";
  else listing.priceTaka = take("listing", "price", price.value, price.problem, saved.listing.priceTaka);

  return { parts: { content, listing } satisfies CourseParts, problems, held };
}
