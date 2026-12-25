import type { SiteDraft, SiteValue, StoredImage } from "@/lib/api/staff-types";
import { cleaned, isBlank, textOf, type Words, wordsOf } from "@/lib/course-editor/text";
import { collect, type FormRead, type Problem, readLink, wordsProblem } from "./field-problems";

// G-25 "হোম": banner আর শুরুর লেখা (AS-B19)।

const limits = { eyebrow: 80, title: 150, highlight: 150, subtitle: 300, alt: 200, href: 500 };
export const maxBanners = 20;

type ApiBanner = SiteValue<"home">["banners"][number];
export type Placement = ApiBanner["placement"];
export type BannerRow = Pick<ApiBanner, "placement" | "courseId" | "isHidden"> & {
  id: string;
  image: StoredImage;
  /** কোর্স বাছা থাকলে এ দুটো লাগে না: লেখা আর link কোর্সের */
  alt: string;
  href: string;
  /** "2026-12-17"; এই দিনের পরে নিজে সরে যায়। ফাঁকা: সবসময় */
  lastDay: string;
};
export type HomeForm = { banners: BannerRow[]; eyebrow: Words; title: Words; highlight: Words; subtitle: Words };

export function homeForm({ live, draft, images }: SiteDraft<"home">): HomeForm {
  const { banners, hero } = draft ?? live;
  return {
    banners: banners.flatMap(({ fileId, alt, href, lastDay, ...banner }) => {
      const image = images.find(({ id }) => id === fileId);
      return image ? [{ ...banner, id: fileId, image, alt: alt ?? "", href: href ?? "", lastDay: lastDay ?? "" }] : [];
    }),
    eyebrow: wordsOf(hero?.eyebrow ?? null),
    title: wordsOf(hero?.title ?? null),
    highlight: wordsOf(hero?.highlight ?? null),
    subtitle: wordsOf(hero?.subtitle ?? null),
  };
}

/** এই সাইটের page হলে "/courses", নইলে পুরো link */
export function readBannerLink(text: string): ReturnType<typeof readLink> {
  const link = cleaned(text);
  if (!link.startsWith("/")) return readLink(link);
  return link.length <= limits.href && /^\/(?![/\\])[^\s\\]*$/.test(link) ? { value: link } : { value: null, problem: "link" };
}

export function bannerProblems({ courseId, alt, href }: Pick<BannerRow, "courseId" | "alt" | "href">): { alt?: Problem; href?: Problem } {
  if (courseId) return {};
  const altProblem = !alt.trim() ? "missing" : cleaned(alt).length > limits.alt ? "tooLong" : undefined;
  return { alt: altProblem, href: readBannerLink(href).problem };
}

/** রঙিন অংশটা শিরোনামে হুবহু থাকতে হবে, নইলে সাইটে কিছুই রঙিন হয় না */
const isPart = (part: string, title: string) => cleaned(title).includes(cleaned(part));

export function readHome(form: HomeForm): FormRead<SiteValue<"home">> {
  const { banners, eyebrow, title, highlight, subtitle } = form;
  const hasHero = [eyebrow, title, highlight, subtitle].some((words) => !isBlank(words));
  const optional = (words: Words) => (isBlank(words) ? null : textOf(words));
  return {
    value: {
      banners: banners.map(({ placement, image, courseId, alt, href, lastDay, isHidden }) => ({
        placement,
        fileId: image.id,
        courseId,
        alt: courseId ? null : cleaned(alt) || null,
        href: courseId ? null : readBannerLink(href).value,
        lastDay: lastDay || null,
        isHidden,
      })),
      hero: hasHero ? { eyebrow: optional(eyebrow), title: textOf(title), highlight: optional(highlight), subtitle: optional(subtitle) } : null,
    },
    problems: collect([
      ...banners.map((banner): [string, Problem | undefined] => {
        const { alt, href } = bannerProblems(banner);
        return [`banner.${banner.id}`, alt ?? href];
      }),
      ["eyebrow", wordsProblem(eyebrow, limits.eyebrow)],
      ["title", wordsProblem(title, limits.title, { required: hasHero })],
      [
        "highlight",
        wordsProblem(highlight, limits.highlight) ??
          (isPart(highlight.bn, title.bn) && isPart(highlight.en, title.en) ? null : "highlight"),
      ],
      ["subtitle", wordsProblem(subtitle, limits.subtitle)],
    ]),
  };
}

export type BannerState = "shown" | "hidden" | "over" | "noCourse";
/** `courses`: এখন সাইটে থাকা কোর্সের id; জানা না গেলে null */
export function bannerState({ isHidden, lastDay, courseId }: BannerRow, today: string, courses: string[] | null): BannerState {
  if (isHidden) return "hidden";
  if (lastDay && lastDay < today) return "over";
  return courseId && courses && !courses.includes(courseId) ? "noCourse" : "shown";
}
