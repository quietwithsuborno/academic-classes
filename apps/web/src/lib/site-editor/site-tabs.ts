import { api } from "@/lib/api/client";
import { type Answered, answerTime, ask } from "@/lib/api/staff-call";
import type { SiteDraft, SiteTab, SiteValue } from "@/lib/api/staff-types";
import { isBlank, textOf, tooLong, wordsOf } from "@/lib/course-editor/text";
import { type FaqRow, limits as faqLimits } from "@/lib/course-editor/course-form";
import { DraftSaver, type Snapshot } from "@/lib/draft-saver";
import { type ContactForm, contactForm, readContact } from "./contact-form";
import { collect, type FormRead, isHeld, type Problem } from "./field-problems";
import { type HomeForm, homeForm, readHome } from "./home-form";
import { type PoliciesForm, policiesForm, readPolicies } from "./policy-form";

// G-25 "সাইটের লেখা": প্রতিটা ট্যাবের নিজের খসড়া, নিজের "সাইটে দিন"।

export const siteTabs = ["home", "faqs", "policies", "contact", "display"] as const satisfies SiteTab[];
export const maxFaqs = 50;

export type SiteForms = {
  home: HomeForm;
  faqs: { faqs: FaqRow[] };
  policies: PoliciesForm;
  contact: ContactForm;
  display: SiteValue<"display">;
};

const faqText = ({ question, answer }: FaqRow): Problem | null => {
  if (tooLong(question, faqLimits.question) || tooLong(answer, faqLimits.answer)) return "tooLong";
  if (isBlank(question) && isBlank(answer)) return null;
  return question.bn.trim() && answer.bn.trim() ? null : "missing";
};

type Rules<Tab extends SiteTab> = {
  formOf: (draft: SiteDraft<Tab>) => SiteForms[Tab];
  read: (form: SiteForms[Tab]) => FormRead<SiteValue<Tab>>;
};
export const siteRules: { [Tab in SiteTab]: Rules<Tab> } = {
  home: { formOf: homeForm, read: readHome },
  faqs: {
    formOf: ({ live, draft }) => ({
      faqs: (draft ?? live).faqs.map(({ question, answer }, index) => ({
        id: `saved-${index}`,
        question: wordsOf(question),
        answer: wordsOf(answer),
      })),
    }),
    // ফাঁকাগুলো API নিজে বাদ দেয় সাইটে যাওয়ার সময়
    read: ({ faqs }) => ({
      value: { faqs: faqs.map(({ question, answer }) => ({ question: textOf(question), answer: textOf(answer) })) },
      problems: collect(faqs.map((row) => [row.id, faqText(row)])),
    }),
  },
  policies: { formOf: policiesForm, read: readPolicies },
  contact: { formOf: contactForm, read: readContact },
  display: { formOf: ({ live, draft }) => draft ?? live, read: (form) => ({ value: form, problems: {} }) },
};

export type SiteSaver<Tab extends SiteTab> = DraftSaver<SiteForms[Tab], SiteValue<Tab>>;

// সব ট্যাবের route একই রকম (API-তে এক জায়গা থেকে তৈরি), শুধু ভেতরের লেখার রূপ আলাদা। TypeScript নাম জোড়া দিয়ে তৈরি ঠিকানা
// ধরতে পারে না, তাই এখানে একবার বলে দেওয়া।
const pathOf = (tab: SiteTab) => `/api/v1/staff/site-drafts/${tab}` as "/api/v1/staff/site-drafts/display";
type Sent = SiteValue<"display">;

function snapshotOf<Tab extends SiteTab>(tab: Tab, answer: SiteDraft<Tab>): Snapshot<SiteForms[Tab]> {
  const { version, draft } = answer as { version: number; draft: unknown };
  // সাইটে যাওয়া আর জমা একই version-এ
  return { version, draftVersion: version, waiting: draft !== null, form: siteRules[tab].formOf(answer) };
}

async function snapshotIn<Tab extends SiteTab>(tab: Tab, request: Promise<Answered<unknown>>): Promise<Answered<Snapshot<SiteForms[Tab]>>> {
  const answer = await request;
  return answer.ok ? { ok: true, data: snapshotOf(tab, answer.data as SiteDraft<Tab>) } : answer;
}

export function siteSaver<Tab extends SiteTab>(tab: Tab, draft: SiteDraft<Tab>): SiteSaver<Tab> {
  return new DraftSaver<SiteForms[Tab], SiteValue<Tab>>(snapshotOf(tab, draft), {
    read: (form) => {
      const { value, problems } = siteRules[tab].read(form);
      return { value, held: isHeld(problems) };
    },
    save: (version, value) => snapshotIn(tab, ask(api.PUT(pathOf(tab), { body: { version, value: value as Sent }, signal: answerTime() }))),
    load: () => snapshotIn(tab, ask(api.GET(pathOf(tab), { signal: answerTime() }))),
  });
}

/** `apply`: সাইটে দেওয়া; `reset`: বদল বাদ */
export const finishSite = <Tab extends SiteTab>(saver: SiteSaver<Tab>, tab: Tab, what: "apply" | "reset") =>
  saver.act(
    ({ version }) =>
      snapshotIn(
        tab,
        ask(api.POST(`${pathOf(tab)}/${what}` as "/api/v1/staff/site-drafts/display/apply", { body: { version }, signal: answerTime() })),
      ),
    { needsSaved: what === "apply" },
  );
