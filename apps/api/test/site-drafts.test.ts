import { displayDefaults } from "@academic-classes/contracts/display";
import {
  type PublicSite,
  publicPolicySchema,
  publicSiteSchema,
} from "@academic-classes/contracts/public";
import {
  siteDraftSchema,
  siteDraftSchemas,
  type SiteDrafts,
  type SiteTab,
  siteTabs,
} from "@academic-classes/contracts/site";
import { files } from "@academic-classes/db";
import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { banners, policies, settings } from "../src/modules/site-content/schema.js";
import { audit, manager, nobody, ok, staff, startCourses, teacher, text } from "./course-app.js";
import type { Person } from "./staff-app.js";
import { upload } from "./upload-app.js";

let editor: Person;

beforeAll(async () => {
  await startCourses();
  editor = await staff.person("subAdmin", "site.edit");
});

const pathOf = (tab: SiteTab) => `/staff/site-drafts/${tab}`;
const read = async <Tab extends SiteTab>(tab: Tab) =>
  siteDraftSchema(siteDraftSchemas[tab]).parse((await editor.call("GET", pathOf(tab))).data) as {
    version: number;
    live: SiteDrafts[Tab];
    draft: SiteDrafts[Tab] | null;
    images: { id: string }[];
  };
const save = async (tab: SiteTab, value: object, by = editor) =>
  by.call("PUT", pathOf(tab), { version: (await read(tab)).version, value });
const press = async (tab: SiteTab, button: "apply" | "reset") =>
  editor.call("POST", `${pathOf(tab)}/${button}`, { version: (await read(tab)).version });
async function putOnSite(tab: SiteTab, value: object) {
  await ok(save(tab, value));
  await ok(press(tab, "apply"));
}
const site = async (): Promise<PublicSite> =>
  publicSiteSchema.parse(await (await fetch(`${staff.url}/api/v1/site`)).json());
const policy = async (key: string) => {
  const response = await fetch(`${staff.url}/api/v1/policies/${key}`);
  return response.ok ? publicPolicySchema.parse(await response.json()) : response.status;
};
const fileStatus = async (id: string) => {
  const [file] = await staff.db.select().from(files).where(eq(files.id, id));
  return file?.status;
};
const image = async (by = editor) => (await upload(undefined, "banner", by)).id;
const banner = async (more: object = {}) => ({
  placement: "home",
  fileId: await image(),
  courseId: null,
  alt: "ভর্তি চলছে",
  href: "/courses",
  lastDay: null,
  isHidden: false,
  ...more,
});
const inDhaka = (days: number) =>
  new Date(Date.now() + 6 * 3_600_000 + days * 86_400_000).toISOString().slice(0, 10);

const noText = { isPublished: false, summary: [], sections: [] };
const noContact = {
  contact: {
    whatsapp: null,
    phone: null,
    email: null,
    address: null,
    officeHours: null,
    tradeLicenseNumber: null,
  },
  socialLinks: { facebookPage: null, facebookGroup: null, youtube: null },
  externalLinks: { booksAndStationery: null },
};

describe("every tab", () => {
  it("starts empty, with the defaults, and so does the site", async () => {
    const empty = {
      home: { banners: [], hero: null },
      faqs: { faqs: [] },
      policies: { privacy: noText, refund: noText, terms: noText },
      contact: noContact,
      display: displayDefaults,
    };
    for (const tab of siteTabs)
      expect(await read(tab)).toEqual({ version: 0, live: empty[tab], draft: null, images: [] });
    expect(await site()).toEqual({
      hero: null,
      banners: [],
      faqs: [],
      ...noContact,
      display: displayDefaults,
    });
  });

  it("is only for someone with site.edit", async () => {
    for (const tab of siteTabs) {
      const path = pathOf(tab);
      for (const [method, url] of [
        ["GET", path],
        ["PUT", path],
        ["POST", `${path}/apply`],
        ["POST", `${path}/reset`],
      ] as const) {
        const body = method === "GET" ? undefined : {};
        for (const person of [manager, teacher])
          expect((await person.call(method, url, body)).code, `${method} ${url}`).toBe("FORBIDDEN");
        const visitor = await fetch(`${staff.url}/api/v1${url}`, { method });
        expect([401, 403], `${method} ${url}`).toContain(visitor.status);
      }
    }
    expect((await editor.call("GET", "/staff/site-drafts/other")).code).toBe("NOT_FOUND");
  });

  it("is checked again in the change itself, when the role is just gone", async () => {
    const leaving = await staff.person("subAdmin", "site.edit");
    await ok(leaving.call("GET", pathOf("faqs")));
    // The cache still says yes.
    await staff.setRole(leaving.id, null);
    expect((await save("faqs", { faqs: [] }, leaving)).code).toBe("FORBIDDEN");
  });
});

describe("questions and answers", () => {
  const faq = (question: string, answer: string) => ({ question: text(question), answer: text(answer) });

  it("wait until someone puts them on the site", async () => {
    const value = { faqs: [faq("২", "খ"), faq("১", "ক")] };
    await ok(save("faqs", value));
    expect(await read("faqs")).toMatchObject({ live: { faqs: [] }, draft: value });
    expect((await site()).faqs).toEqual([]);

    await ok(press("faqs", "apply"));
    expect(await read("faqs")).toMatchObject({ live: value, draft: null });
    expect((await site()).faqs).toMatchObject(value.faqs);
    expect((await audit("faqs", "faq.changed")).at(-1)).toEqual({
      actorId: editor.id,
      details: { from: [], to: value.faqs },
    });
  });

  // The error has the number of the row on the page, which still has the empty one.
  it("can be unfinished, and disappear when both are empty", async () => {
    await ok(save("faqs", { faqs: [faq("", ""), faq("প্রশ্ন", "")] }));
    expect(await press("faqs", "apply")).toMatchObject({
      code: "VALIDATION",
      fields: ["faqs.1.answer.bn"],
    });
    await putOnSite("faqs", { faqs: [faq("", ""), faq("প্রশ্ন", "উত্তর")] });
    expect((await read("faqs")).live).toEqual({ faqs: [faq("প্রশ্ন", "উত্তর")] });
  });

  it("refuse an old page: a save, an apply and a reset", async () => {
    const { version } = await read("faqs");
    const put = (bn: string, at = version) =>
      editor.call("PUT", pathOf("faqs"), { version: at, value: { faqs: [faq(bn, bn)] } });
    const both = await Promise.all([put("ক"), put("খ")]);
    expect(both.map(({ code }) => code ?? "ok").sort()).toEqual(["VERSION_CONFLICT", "ok"]);
    for (const button of ["apply", "reset"])
      expect((await editor.call("POST", `${pathOf("faqs")}/${button}`, { version })).code).toBe(
        "VERSION_CONFLICT",
      );
    await ok(press("faqs", "reset"));
    expect((await read("faqs")).draft).toBeNull();
    // A tab from before the reset must not bring its text back.
    expect((await put("পুরোনো", version + 1)).code).toBe("VERSION_CONFLICT");
  });

  it("have nothing waiting when the text is the same as on the site again", async () => {
    const { live } = await read("faqs");
    await ok(save("faqs", { faqs: [] }));
    await ok(save("faqs", live));
    const { draft, version } = await read("faqs");
    expect(draft).toBeNull();
    await ok(press("faqs", "apply"));
    expect((await read("faqs")).version).toBe(version);
  });

  it("go to the site together with the audit entry or not at all", async () => {
    const before = await read("faqs");
    await ok(save("faqs", { faqs: [] }));
    await staff.refuseAudit("faq.changed", async () => {
      expect((await press("faqs", "apply")).code).toBe("INTERNAL");
    });
    expect(await read("faqs")).toMatchObject({ live: before.live, draft: { faqs: [] } });
    await ok(press("faqs", "reset"));
  });
});

describe("banners", () => {
  it("take their words from a course or from here, never both", async () => {
    const mine = await banner();
    const ofCourse = await banner({ courseId: nobody, alt: null, href: null, placement: "courseList" });
    await putOnSite("home", { banners: [mine, ofCourse], hero: null });
    expect((await site()).banners).toMatchObject([
      { placement: "home", courseId: null, alt: "ভর্তি চলছে", href: "/courses" },
      { placement: "courseList", courseId: nobody, alt: null, href: null },
    ]);
    expect((await audit("banners", "banner.changed")).at(-1)?.details).toEqual({
      from: [],
      to: [mine, ofCourse],
    });

    const both = await banner({ courseId: nobody });
    expect((await save("home", { banners: [both], hero: null })).code).toBe("VALIDATION");
    await ok(save("home", { banners: [await banner({ alt: null })], hero: null }));
    expect(await press("home", "apply")).toMatchObject({ fields: ["banners.0.alt"] });
    await ok(press("home", "reset"));
  });

  it("stay until the end of their last day in Dhaka", async () => {
    const days = [inDhaka(0), inDhaka(-1), inDhaka(3)];
    const list = [];
    for (const lastDay of days) list.push(await banner({ lastDay, alt: lastDay }));
    list.push(await banner({ isHidden: true, alt: "hidden" }));
    await putOnSite("home", { banners: list, hero: null });
    expect((await site()).banners.map(({ alt }) => alt)).toEqual([days[0], days[2]]);
    // The Admin still sees all of them, with the same days.
    expect((await read("home")).live.banners).toEqual(list);
    const [row] = await staff.db.select().from(banners).where(eq(banners.alt, days[2] ?? ""));
    expect(row?.endsAt?.toISOString()).toBe(`${days[2]}T17:59:59.999Z`);
  });

  it("only link to a page here or to an https address", async () => {
    const one = await banner();
    for (const href of [
      "javascript:alert(1)",
      "//example.com",
      "/\\example.com",
      "/\t/example.com",
      "http://example.com",
      "courses",
    ])
      expect((await save("home", { banners: [{ ...one, href }], hero: null })).code, href).toBe(
        "VALIDATION",
      );
    for (const href of ["/", "/courses?class=hsc", "https://example.com/a", null])
      await putOnSite("home", { banners: [{ ...one, href }], hero: null });
  });

  it("keep their images while the site or a draft shows them", async () => {
    const [stays, goes, waits] = [await banner(), await banner(), await banner()];
    const all = [stays, goes, waits].map(({ fileId }) => fileId);
    const statuses = () => Promise.all(all.map(fileStatus));
    await putOnSite("home", { banners: [stays, goes], hero: null });
    await ok(save("home", { banners: [waits, stays], hero: null }));
    expect(await statuses()).toEqual(["used", "used", "used"]);
    expect((await read("home")).images.map(({ id }) => id).sort()).toEqual([...all].sort());

    // Gone from the draft, but the site still shows it.
    await ok(save("home", { banners: [waits], hero: null }));
    expect(await statuses()).toEqual(["used", "used", "used"]);

    await ok(press("home", "reset"));
    expect(await statuses()).toEqual(["used", "used", "deleting"]);
    await putOnSite("home", { banners: [stays], hero: null });
    expect(await statuses()).toEqual(["used", "deleting", "deleting"]);

    const foreign = await banner({ fileId: await image(await staff.person("superAdmin")) });
    const photo = await banner({ fileId: (await upload(undefined, "mentorPhoto", editor)).id });
    for (const wrong of [foreign, photo, goes])
      expect(await save("home", { banners: [stays, wrong], hero: null })).toMatchObject({
        code: "VALIDATION",
        fields: ["value.banners.1.fileId"],
      });
    expect((await save("home", { banners: [stays, stays], hero: null })).code).toBe("VALIDATION");
  });
});

describe("the words at the top of the home page", () => {
  const hero = {
    eyebrow: null,
    title: { bn: "সেরা মেন্টরদের সাথে", en: "With the best mentors" },
    highlight: { bn: "সেরা মেন্টরদের", en: "the best" },
    subtitle: text("সব এক জায়গায়"),
  };
  const saveHero = async (value: object | null) =>
    save("home", { banners: (await read("home")).live.banners, hero: value });

  it("change without touching the banners, and can go back to the page's own", async () => {
    const { live } = await read("home");
    const before = await audit("banners", "banner.changed");
    await ok(saveHero(hero));
    await ok(press("home", "apply"));
    expect((await site()).hero).toEqual(hero);
    expect((await audit("hero", "settings.changed")).at(-1)?.details).toEqual({ from: null, to: hero });
    expect(await audit("banners", "banner.changed")).toEqual(before);
    expect((await read("home")).live.banners).toEqual(live.banners);

    await ok(saveHero(null));
    await ok(press("home", "apply"));
    expect((await site()).hero).toBeNull();
  });

  it("only colour a part that is in the title", async () => {
    await ok(saveHero({ ...hero, highlight: { bn: "সেরা", en: "cheap" } }));
    expect(await press("home", "apply")).toMatchObject({ fields: ["hero.highlight.en"] });
    await ok(press("home", "reset"));
  });
});

describe("policies", () => {
  const section = (title: string, ...points: string[]) => ({ title: text(title), points: points.map(text) });
  const of = async (key: string, value: object) => ({ ...(await read("policies")).live, [key]: value });

  it("get an address for every new section, and keep the old ones", async () => {
    const written = {
      isPublished: true,
      summary: [text("সংক্ষেপে")],
      sections: [section("ক", "১"), { id: "section-1", ...section("খ", "২") }, section("", "")],
    };
    await putOnSite("policies", await of("refund", written));
    const now = await policy("refund");
    expect(now).toMatchObject({
      sections: [
        { id: "section-2", title: text("ক") },
        { id: "section-1", title: text("খ") },
      ],
    });
    expect(await policy("privacy")).toBe(404);
    expect((await read("policies")).draft).toBeNull();
  });

  it("keep the whole old text in the record, and the date of the others", async () => {
    const { refund } = (await read("policies")).live;
    const terms = { ...noText, isPublished: true, sections: [section("শর্ত", "১")] };
    const dateOf = async () =>
      (await staff.db.select().from(policies).where(eq(policies.key, "refund")))[0]?.updatedAt;
    const date = await dateOf();
    await putOnSite("policies", await of("terms", terms));
    expect(await dateOf()).toEqual(date);

    await putOnSite("policies", await of("refund", { ...refund, sections: refund.sections.slice(1) }));
    expect(await dateOf()).not.toEqual(date);
    const [, last] = await audit("refund", "policy.changed");
    expect(last?.details).toMatchObject({ from: refund });
  });

  it("need a section to be on the site", async () => {
    await ok(save("policies", await of("privacy", { ...noText, isPublished: true })));
    expect(await press("policies", "apply")).toMatchObject({ fields: ["privacy.sections"] });
    const unfinished = { ...noText, sections: [section("", ""), section("", "১")] };
    await ok(save("policies", await of("privacy", unfinished)));
    expect(await press("policies", "apply")).toMatchObject({
      fields: ["privacy.sections.1.title.bn"],
    });
    const twice = [1, 2].map(() => ({ id: "same", ...section("ক", "১") }));
    const value = await of("privacy", { ...noText, sections: twice });
    expect((await save("policies", value)).code).toBe("VALIDATION");
    await ok(press("policies", "reset"));
  });
});

describe("contact and links", () => {
  const withContact = (more: object) => ({ ...noContact, contact: { ...noContact.contact, ...more } });

  it("are on the site as soon as they are applied, with clean numbers", async () => {
    const value = {
      contact: {
        whatsapp: "+৮৮০ ১৭১২-৩৪৫৬৭৮",
        phone: "+880 2 5500-1122",
        email: "help@example.com",
        address: { bn: "ঢাকা", en: "Dhaka" },
        officeHours: text("সকাল ১০টা"),
        tradeLicenseNumber: "TRAD/1",
      },
      socialLinks: { ...noContact.socialLinks, youtube: "https://youtube.com/@a" },
      externalLinks: { booksAndStationery: "https://books.example.com" },
    };
    await putOnSite("contact", value);
    const clean = {
      ...value,
      contact: { ...value.contact, whatsapp: "01712345678", phone: "+880255001122" },
    };
    expect(await site()).toMatchObject(clean);
    expect((await read("contact")).live).toEqual(clean);
    expect((await audit("contact", "settings.changed")).at(-1)?.details).toEqual({
      from: noContact,
      to: clean,
    });
  });

  it("refuse what nobody could use", async () => {
    for (const wrong of [
      { whatsapp: "0171234567" },
      { whatsapp: "+44 7700 900123" },
      { phone: "call me" },
      { email: "not an email" },
      { mapUrl: "https://example.com" },
    ])
      expect((await save("contact", withContact(wrong))).code, JSON.stringify(wrong)).toBe("VALIDATION");
    const links = { ...noContact, socialLinks: { ...noContact.socialLinks, youtube: "javascript:1" } };
    expect((await save("contact", links)).code).toBe("VALIDATION");
    await ok(save("contact", withContact({ address: text("") })));
    expect(await press("contact", "apply")).toMatchObject({ fields: ["contact.address.bn"] });
    await ok(press("contact", "reset"));
  });
});

describe("what each page shows", () => {
  it("changes by name, and only the difference is stored", async () => {
    await putOnSite("display", { home: { showFaqs: false }, courseList: { showDeliveryType: true } });
    const next = {
      ...displayDefaults,
      home: { ...displayDefaults.home, showFaqs: false },
      courseList: { ...displayDefaults.courseList, showDeliveryType: true },
    };
    expect((await site()).display).toEqual(next);
    const [row] = await staff.db.select().from(settings).where(eq(settings.key, "display"));
    expect(row?.value).toEqual({ home: { showFaqs: false }, courseList: { showDeliveryType: true } });

    await putOnSite("display", displayDefaults);
    expect((await site()).display).toEqual(displayDefaults);
  });

  it("cannot switch off what a page always needs", async () => {
    for (const wrong of [
      { course: { showPrice: false } },
      { course: { showBuyButton: false } },
      { home: { showTitle: false } },
      { cart: { showTotal: false } },
      { home: { showFaqs: "no" } },
    ])
      expect((await save("display", wrong)).code, JSON.stringify(wrong)).toBe("VALIDATION");
  });

  it("still works when a name that was saved is gone", async () => {
    const value = { home: { showFaqs: false, showGone: false }, gone: { showThis: false } };
    await staff.db.update(settings).set({ value }).where(eq(settings.key, "display"));
    expect((await site()).display.home).toEqual({ ...displayDefaults.home, showFaqs: false });
    await putOnSite("display", {});
    expect((await site()).display).toEqual(displayDefaults);
  });
});
