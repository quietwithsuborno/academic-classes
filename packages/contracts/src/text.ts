import { z } from "zod";

// Text that people write. It is always plain text: nothing here is ever shown as HTML.

/**
 * PostgreSQL cannot store the zero character. Some Bangla letters (such as "য়") can be typed as one character or as two that
 * look the same. Every text gets the same form (NFC), or a search would miss a name that is there.
 */
export const plainText = (min: number, max: number) =>
  z
    .string()
    .trim()
    .normalize("NFC")
    .min(min)
    .max(max)
    .refine((value) => !value.includes("\0"));

/** Bangla digits become English ones. Spaces and dashes go away. */
export const toDigits = (value: string) =>
  value
    .replace(/[০-৯]/g, (digit) => String(digit.charCodeAt(0) - "০".charCodeAt(0)))
    .replace(/[\s-]/g, "");
/** A phone number of Bangladesh without the +88 in front. */
export const withoutCountry = (digits: string) => digits.replace(/^\+?88(?=01)/, "");

export const digits = z.string().transform(toDigits);
/** Still to be checked with a pattern. */
export const phone = digits.transform(withoutCountry);
export const mobileNumber = phone.pipe(z.string().regex(/^01[3-9]\d{8}$/));

/** Bangla is required, English is optional: leave it out when there is none. */
export const localizedText = (max: number) =>
  z.strictObject({ bn: plainText(1, max), en: plainText(1, max).optional() });

/** The same text while someone is still writing it, so the Bangla may be empty. */
export const unfinishedText = (max: number) =>
  z.strictObject({ bn: plainText(0, max), en: plainText(1, max).optional() });

/** The same text in an answer. */
export const localizedTextSchema = z.object({ bn: z.string(), en: z.string().optional() });

/** The part of an address that names one thing, for example "hsc-physics-2027". */
export const slugSchema = z
  .string()
  .trim()
  .max(80)
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/);
