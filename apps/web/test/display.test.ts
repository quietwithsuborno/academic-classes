import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { displayDefaults } from "@/config/site";
import { showsLanguageSwitch } from "@/lib/display";
import { getInitial, shortName } from "@/lib/person-name";
import { getBanners, getDisplay, getFaqs, getHero, getSiteContact, getStats } from "@/lib/public-site";
import type { SiteDisplay } from "@/lib/types";

const answers = vi.hoisted(() => new Map<string, unknown>());
vi.mock("@/lib/api/public", () => ({
  loadPublic: async (path: string) => (answers.has(path) ? { state: "ok", data: answers.get(path) } : { state: "failed" }),
}));
vi.mock("@/lib/api/session", () => ({ usesApi: () => Boolean(process.env.API_ORIGIN) }));

const src = fileURLToPath(new URL("../src/", import.meta.url));

describe("the switches of what the site shows", () => {
  it("have the same names and defaults here as in the API", async () => {
    const contracts = fileURLToPath(new URL("../../../packages/contracts/src/display.ts", import.meta.url));
    const api: { displayDefaults: SiteDisplay } = await import(/* @vite-ignore */ contracts);
    expect(displayDefaults).toEqual(api.displayDefaults);
  });

  it("all do something on a page", () => {
    const files = readdirSync(src, { recursive: true, encoding: "utf8" }).filter((file) => /\.tsx?$/.test(file));
    const code = files.map((file) => readFileSync(src + file, "utf8")).join("\n");
    const course = readFileSync(`${src}components/course-detail/course-detail-view.tsx`, "utf8");
    // How the pages read a switch: under the name of its page. The page of one course merges its own switches into `display`.
    const isRead = (page: string, name: string) => {
      if (page === "course") return course.includes(`display.${name}`);
      const names = { mentor: "(mentor|shown)", contact: "(contact|shown)" }[page] ?? page;
      return new RegExp(`\\b${names}\\.${name}\\b`).test(code);
    };
    const unread = Object.entries(displayDefaults).flatMap(([page, names]) =>
      Object.keys(names)
        .filter((name) => !isRead(page, name))
        .map((name) => `${page}.${name}`)
    );
    expect(unread).toEqual([]);
  });

  it("keep the way back to Bangla for whoever reads English", () => {
    const off = { ...displayDefaults.everyPage, showLanguageSwitch: false };
    expect(showsLanguageSwitch(off, "bn")).toBe(false);
    expect(showsLanguageSwitch(off, "en")).toBe(true);
    expect(showsLanguageSwitch(displayDefaults.everyPage, "bn")).toBe(true);
  });
});

describe("what the pages get", () => {
  const text = { bn: "লেখা" };
  const setSite = (change: (display: SiteDisplay) => void = () => {}) => {
    const display = structuredClone(displayDefaults);
    change(display);
    answers.set("/api/v1/site", {
      display,
      hero: { eyebrow: text, title: text, highlight: null, subtitle: text },
      banners: ["home", "courseList"].map((placement) => ({ id: placement, placement, image: { url: "/i" }, courseId: null, alt: "x", href: null })),
      faqs: [{ id: "f", question: text, answer: text }],
      contact: { whatsapp: "01700000000", phone: null, email: null, address: text, officeHours: text, tradeLicenseNumber: null },
      socialLinks: {},
      externalLinks: { booksAndStationery: "https://books.example" },
    });
  };
  beforeEach(() => {
    vi.stubEnv("API_ORIGIN", "http://api");
    const id = "c";
    answers.set("/api/v1/courses", { courses: [{ id }] });
    answers.set("/api/v1/course-totals", { courses: [{ courseId: id, layout: 1, lectures: 7 }] });
    answers.set("/api/v1/mentors", { mentors: [{}, {}] });
    setSite();
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    answers.clear();
  });
  const keys = async () => (await getStats()).map(({ key }) => key);

  it("is everything while nothing is switched off", async () => {
    expect(await keys()).toEqual(["courses", "mentors", "videoLectures"]);
    expect(await getHero()).toMatchObject({ eyebrow: text, subtitle: text });
    expect(await getFaqs()).toHaveLength(1);
    expect(await getSiteContact()).toMatchObject({ officeHours: text, booksHref: "https://books.example" });
  });

  it("leaves out each number that is switched off", async () => {
    setSite(({ home }) => void (home.showCourseCount = false));
    expect(await keys()).toEqual(["mentors", "videoLectures"]);
    setSite(({ home }) => void (home.showMentorCount = home.showLectureCount = false));
    expect(await keys()).toEqual(["courses"]);
  });

  it("switches the banners of each page on their own", async () => {
    setSite(({ home }) => void (home.showBanners = false));
    expect(await getBanners("home", "bn")).toEqual([]);
    expect(await getBanners("courseList", "bn")).toHaveLength(1);
    setSite(({ courseList }) => void (courseList.showBanners = false));
    expect(await getBanners("home", "bn")).toHaveLength(1);
    expect(await getBanners("courseList", "bn")).toEqual([]);
  });

  it("leaves out texts, questions, hours and the books, but never the title or the address", async () => {
    setSite(({ home, contact, everyPage }) => {
      home.showHeroTexts = home.showFaqs = contact.showOfficeHours = everyPage.showBooksLink = false;
    });
    expect(await getHero()).toMatchObject({ title: text, eyebrow: null, subtitle: null });
    expect(await getFaqs()).toEqual([]);
    expect(await getSiteContact()).toMatchObject({ address: text, officeHours: null, booksHref: null });
  });

  it("falls back to the defaults when the API does not answer", async () => {
    answers.clear();
    expect(await getDisplay()).toEqual(displayDefaults);
    expect(await getSiteContact()).toBeNull();
  });
});

describe("the names of others on the leaderboard (D-293)", () => {
  it("are short", () => {
    expect(shortName("রাকিব হাসান")).toBe("রা. হাসান");
    expect(shortName("  মেহেদী হাসান  খান ")).toBe("মে. খান");
    expect(shortName("Rakib Hasan")).toBe("R. Hasan");
    expect(shortName("জান্নাত")).toBe("জান্নাত");
    expect(getInitial("")).toBe("");
  });
});
