import type { SiteDraft, SiteValue } from "@/lib/api/staff-types";
import { cleaned, isBlank, textOf, type Words, wordsOf } from "@/lib/course-editor/text";
import { collect, type FormRead, readLink, readNumber, wordsProblem } from "./field-problems";

// G-25 "যোগাযোগ ও link" (AS-B20)। ফাঁকা ঘর সাইটে দেখায় না।

const limits = { address: 300, officeHours: 200, email: 200, tradeLicense: 100 };

export const linkFields = ["facebookPage", "facebookGroup", "youtube", "booksAndStationery"] as const;
export type ContactForm = Record<"whatsapp" | "phone" | "email" | "tradeLicenseNumber" | (typeof linkFields)[number], string> & {
  address: Words;
  officeHours: Words;
};

export function contactForm({ live, draft }: SiteDraft<"contact">): ContactForm {
  const { contact, socialLinks, externalLinks } = draft ?? live;
  const { address, officeHours, ...numbers } = contact;
  const texts = { ...numbers, ...socialLinks, ...externalLinks };
  return {
    whatsapp: texts.whatsapp ?? "",
    phone: texts.phone ?? "",
    email: texts.email ?? "",
    tradeLicenseNumber: texts.tradeLicenseNumber ?? "",
    facebookPage: texts.facebookPage ?? "",
    facebookGroup: texts.facebookGroup ?? "",
    youtube: texts.youtube ?? "",
    booksAndStationery: texts.booksAndStationery ?? "",
    address: wordsOf(address),
    officeHours: wordsOf(officeHours),
  };
}

export function readContact(form: ContactForm): FormRead<SiteValue<"contact">> {
  const { address, officeHours } = form;
  const whatsapp = readNumber(form.whatsapp, /^(\+?88)?01[3-9]\d{8}$/);
  const phone = readNumber(form.phone, /^\+?\d{3,15}$/);
  const email = cleaned(form.email);
  const isEmail = email.length <= limits.email && /^[A-Za-z0-9_+-]+(\.[A-Za-z0-9_+-]+)*@([A-Za-z0-9][A-Za-z0-9-]*\.)+[A-Za-z]{2,}$/.test(email);
  const tradeLicense = cleaned(form.tradeLicenseNumber);
  const links = linkFields.map((name) => ({ name, ...readLink(form[name]) }));
  const [facebookPage, facebookGroup, youtube, booksAndStationery] = links.map(({ value }) => value);
  return {
    value: {
      contact: {
        whatsapp: whatsapp?.slice(-11) ?? null,
        phone: phone ?? null,
        email: isEmail ? email : null,
        address: isBlank(address) ? null : textOf(address),
        officeHours: isBlank(officeHours) ? null : textOf(officeHours),
        tradeLicenseNumber: tradeLicense || null,
      },
      socialLinks: { facebookPage, facebookGroup, youtube },
      externalLinks: { booksAndStationery },
    },
    problems: collect([
      ["whatsapp", whatsapp === undefined ? "whatsapp" : null],
      ["phone", phone === undefined ? "phone" : null],
      ["email", email && !isEmail ? "email" : null],
      ["address", wordsProblem(address, limits.address)],
      ["officeHours", wordsProblem(officeHours, limits.officeHours)],
      ["tradeLicenseNumber", tradeLicense.length > limits.tradeLicense ? "tooLong" : null],
      ...links.map(({ name, problem }): [string, typeof problem] => [name, problem]),
    ]),
  };
}
