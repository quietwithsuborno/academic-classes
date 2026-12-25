import { describe, expect, it } from "vitest";
import type { MentorDetails, SiteDraft } from "@/lib/api/staff-types";
import { readContact } from "@/lib/site-editor/contact-form";
import { isHeld, readLink } from "@/lib/site-editor/field-problems";
import { type BannerRow, bannerState, homeForm, readHome } from "@/lib/site-editor/home-form";
import { mentorSnapshot, readMentor } from "@/lib/site-editor/mentor-form";
import { moveLinks, newSection, policiesForm, readPolicies } from "@/lib/site-editor/policy-form";
import { siteRules } from "@/lib/site-editor/site-tabs";

const words = (bn = "", en = "") => ({ bn, en });

describe("a link that someone types", () => {
  it("gets https in front, whatever was typed", () => {
    expect(readLink(" facebook.com/ac ")).toEqual({ value: "https://facebook.com/ac" });
    expect(readLink("HTTP://facebook.com/ac")).toEqual({ value: "https://facebook.com/ac" });
    expect(readLink("  ")).toEqual({ value: null });
  });
  it("is refused when it is not a website", () => {
    for (const text of ["facebook", "javascript:alert(1)", "mailto:a@b.com", "a b.com", "https://x.com\\@y.com"]) {
      expect(readLink(text), text).toEqual({ value: null, problem: "link" });
    }
  });
});

describe("a mentor", () => {
  const live: MentorDetails["live"] = {
    name: { bn: "নাম", en: "Name" },
    university: { bn: "ঢাকা বিশ্ববিদ্যালয়" },
    subjectId: "s",
    photoFileId: null,
    teachingSince: 2018,
    bio: null,
    introVideo: "aL4XcFFL3a4",
    facebookUrl: null,
    youtubeUrl: "https://youtube.com/@ac",
    education: [{ bn: "এক", en: "One" }, { bn: "দুই" }],
    experience: [],
    teacherUserId: null,
    isHidden: true,
  };
  const mentor: MentorDetails = { id: "m", slug: "m", version: 1, live, photo: null, draft: null, draftPhoto: null, draftVersion: 0 };
  const { form } = mentorSnapshot(mentor);

  it("comes back from the form unchanged", () => {
    expect(readMentor(form, 2026)).toEqual({ value: live, problems: {} });
  });
  it("reads the year in Bangla digits, and none in the future", () => {
    expect(readMentor({ ...form, since: "২০২৬" }, 2026).value.teachingSince).toBe(2026);
    for (const since of ["২০২৭", "1949", "18"]) expect(readMentor({ ...form, since }, 2026).problems).toEqual({ since: "year" });
  });
  it("can be saved without a photo or a name, but not be on the site", () => {
    const { problems } = readMentor({ ...form, isHidden: false, name: words("", "Name"), university: words() }, 2026);
    expect(problems).toEqual({ photo: "photo", name: "bangla", university: "missing" });
    expect(isHeld(problems)).toBe(false);
    expect(isHeld(readMentor({ ...form, video: "https://example.com" }, 2026).problems)).toBe(true);
  });
});

describe("the home page", () => {
  const image = { id: "f1", url: "http://x/f1", width: 16, height: 9 };
  const banner: BannerRow = { id: "f1", image, placement: "home", courseId: null, alt: "ছাড়", href: "/courses", lastDay: "2026-12-17", isHidden: false };
  const empty = { banners: [], eyebrow: words(), title: words(), highlight: words(), subtitle: words() };

  it("comes back from the form unchanged", () => {
    const live: SiteDraft<"home">["live"] = {
      banners: [{ placement: "courseList", fileId: "f1", courseId: "c", alt: null, href: null, lastDay: null, isHidden: true }],
      hero: { eyebrow: null, title: { bn: "শেখো আজ" }, highlight: { bn: "আজ" }, subtitle: null },
    };
    expect(readHome(homeForm({ version: 1, live, draft: null, images: [image] }))).toEqual({ value: live, problems: {} });
  });
  it("uses its own words again when everything is cleared", () => {
    expect(readHome(empty)).toEqual({ value: { banners: [], hero: null }, problems: {} });
    expect(readHome({ ...empty, subtitle: words("লেখা") }).problems).toEqual({ title: "missing" });
  });
  it("needs the coloured part to be in the title, in each language", () => {
    const title = words("শেখো আজ", "Learn today");
    expect(readHome({ ...empty, title, highlight: words("আজ", "today") }).problems).toEqual({});
    expect(readHome({ ...empty, title, highlight: words("আজ", "now") }).problems).toEqual({ highlight: "highlight" });
  });
  it("needs words for a banner without a course, and leaves them out with one", () => {
    expect(readHome({ ...empty, banners: [{ ...banner, alt: " " }] }).problems).toEqual({ "banner.f1": "missing" });
    expect(readHome({ ...empty, banners: [{ ...banner, href: "//x.com" }] }).problems).toEqual({ "banner.f1": "link" });
    expect(readHome({ ...empty, banners: [{ ...banner, courseId: "c", href: "bad link" }] })).toMatchObject({
      value: { banners: [{ courseId: "c", alt: null, href: null }] },
      problems: {},
    });
  });
  it("knows which banners the site shows today", () => {
    expect(bannerState(banner, "2026-12-17", [])).toBe("shown");
    expect(bannerState(banner, "2026-12-18", [])).toBe("over");
    expect(bannerState({ ...banner, isHidden: true }, "2026-12-18", [])).toBe("hidden");
    expect(bannerState({ ...banner, courseId: "c", lastDay: "" }, "2026-12-18", ["d"])).toBe("noCourse");
    expect(bannerState({ ...banner, courseId: "c", lastDay: "" }, "2026-12-18", null)).toBe("shown");
  });
});

describe("the policies", () => {
  const none = { isPublished: false, summary: [], sections: [] };
  const terms = {
    isPublished: true,
    summary: [{ bn: "মূল কথা" }],
    sections: [{ id: "money", title: { bn: "টাকা" }, points: [{ bn: "এক", en: "One" }, { bn: "নিয়ম:", linkTo: "refund" as const }] }],
  };
  const form = policiesForm({ version: 1, live: { privacy: none, refund: none, terms }, draft: null, images: [] });

  it("come back from the form unchanged, with the links to other policies", () => {
    expect(readPolicies(form)).toEqual({ value: { privacy: none, refund: none, terms }, problems: {} });
  });
  it("keep a link on its own line while the text changes", () => {
    const move = (after: string) => moveLinks("a\nb\nc", after, [null, "refund", null]);
    expect(move("a\nb and more\nc")).toEqual([null, "refund", null]);
    expect(move("a\nx\nb\nc")).toEqual([null, null, "refund", null]);
    expect(move("a\nb\n\nc")).toEqual([null, "refund", null, null]);
    expect(move("a\nc")).toEqual([null, null]);
    expect(move("b\nc")).toEqual(["refund", null]);
  });
  it("cannot be published without any text", () => {
    const problems = readPolicies({ ...form, refund: { ...form.refund, isPublished: true, sections: [newSection()] } }).problems;
    expect(Object.entries(problems)).toEqual([["refund.sections", "sections"]]);
  });
  it("need a title for every text", () => {
    const section = { ...newSection(), id: "new", text: words("লেখা") };
    expect(readPolicies({ ...form, privacy: { ...form.privacy, sections: [section] } }).problems).toEqual({ "privacy.new.title": "missing" });
  });
});

describe("contact details", () => {
  const empty = {
    whatsapp: "",
    phone: "",
    email: "",
    tradeLicenseNumber: "",
    facebookPage: "",
    facebookGroup: "",
    youtube: "",
    booksAndStationery: "",
    address: words(),
    officeHours: words(),
  };
  it("clean the numbers the way the API does", () => {
    const { value, problems } = readContact({ ...empty, whatsapp: "+৮৮ ০১৭১২-৩৪৫৬৭৮", phone: "(02) 9123456", email: " a.b@x.com " });
    expect(problems).toEqual({});
    expect(value.contact).toMatchObject({ whatsapp: "01712345678", phone: "029123456", email: "a.b@x.com", address: null });
  });
  it("say what is wrong", () => {
    const typed = { ...empty, whatsapp: "0212345678", phone: "ফোন", email: "a@b", youtube: "yt", address: words("", "Dhaka") };
    const { problems } = readContact(typed);
    expect(problems).toEqual({ whatsapp: "whatsapp", phone: "phone", email: "email", youtube: "link", address: "bangla" });
  });
});

it("leaves a blank question alone, but not half of one", () => {
  const row = (id: string, question: string, answer: string) => ({ id, question: words(question), answer: words(answer) });
  const { problems } = siteRules.faqs.read({ faqs: [row("a", "", ""), row("b", "প্রশ্ন", ""), row("c", "প্রশ্ন", "উত্তর")] });
  expect(problems).toEqual({ b: "missing" });
});
