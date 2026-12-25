import { isDeepStrictEqual } from "node:util";
import {
  type Display,
  displayDifferences,
  displaySchema,
  savedDisplaySchema,
} from "@academic-classes/contracts/display";
import {
  externalLinksSchema,
  heroSchema,
  policyContentSchema,
  policyKeys,
  siteContactSchema,
  socialLinksSchema,
} from "@academic-classes/contracts/public";
import {
  contactContentSchema,
  faqsContentSchema,
  homeContentSchema,
  policiesContentSchema,
  siteDraftSchemas,
  type SiteDrafts,
  type SiteTab,
} from "@academic-classes/contracts/site";
import type { Database, Transaction } from "@academic-classes/db";
import { eq, sql } from "drizzle-orm";
import type { z } from "zod";
import { ApiError } from "../../http/api-error.js";
import { complete } from "../../http/complete.js";
import { writeAudit } from "../../infrastructure/audit.js";
import { banners, faqs, policies, settings } from "./schema.js";

// What each tab under "Site text" reads from the site, and how its text goes there.

type Reader = Pick<Database, "select">;

type Tab<Value> = {
  read: (db: Reader) => Promise<Value>;
  /** What was saved for later. */
  saved: z.ZodType<Value>;
  /** The text as it can be on the site. Throws when something is missing. */
  finish: (draft: Value) => Value;
  write: (tx: Transaction, actorId: string, from: Value, to: Value) => Promise<void>;
};

// ---------- Settings ----------

const emptyContact = {
  whatsapp: null,
  phone: null,
  email: null,
  address: null,
  officeHours: null,
  tradeLicenseNumber: null,
};
const emptySocialLinks = { facebookPage: null, facebookGroup: null, youtube: null };

/** A row that is not there means that nobody has changed it yet. */
export async function readSettings(db: Reader) {
  const rows = await db.select().from(settings);
  const valueOf = (key: string) => rows.find((row) => row.key === key)?.value;
  const hero = valueOf("hero");
  return {
    hero: hero ? heroSchema.parse(hero) : null,
    contact: siteContactSchema.parse({ ...emptyContact, ...valueOf("contact") }),
    socialLinks: socialLinksSchema.parse({ ...emptySocialLinks, ...valueOf("socialLinks") }),
    externalLinks: externalLinksSchema.parse({
      booksAndStationery: null,
      ...valueOf("externalLinks"),
    }),
    display: savedDisplaySchema.parse(valueOf("display") ?? {}),
  };
}

async function writeSetting(
  tx: Transaction,
  key: (typeof settings.$inferInsert)["key"],
  value: Record<string, unknown>,
) {
  await tx
    .insert(settings)
    .values({ key, value })
    .onConflictDoUpdate({
      target: settings.key,
      set: { value, updatedAt: sql`now()`, version: sql`${settings.version} + 1` },
    });
}

// ---------- Home ----------

/** Dhaka is always six hours ahead of UTC. */
const endOf = (day: string) => new Date(`${day}T23:59:59.999+06:00`);
const dayOf = (end: Date) => new Date(end.getTime() + 6 * 3_600_000).toISOString().slice(0, 10);

const home: Tab<SiteDrafts["home"]> = {
  saved: siteDraftSchemas.home,
  async read(db) {
    const rows = await db.select().from(banners).orderBy(banners.position, banners.id);
    return {
      banners: rows.map(({ placement, fileId, courseId, alt, href, endsAt, isHidden }) => ({
        placement,
        fileId,
        courseId,
        alt,
        href,
        lastDay: endsAt && dayOf(endsAt),
        isHidden,
      })),
      hero: (await readSettings(db)).hero,
    };
  },
  finish(draft) {
    const content = complete(homeContentSchema, draft);
    const withoutWords = content.banners.flatMap(({ courseId, alt }, index) =>
      courseId || alt ? [] : [`banners.${index}.alt`],
    );
    if (withoutWords.length > 0) throw ApiError.missing(withoutWords);
    const { title, highlight } = content.hero ?? {};
    for (const language of ["bn", "en"] as const) {
      const part = highlight?.[language];
      if (part && !title?.[language]?.includes(part)) {
        throw ApiError.invalid(`hero.highlight.${language}`);
      }
    }
    return content;
  },
  async write(tx, actorId, from, to) {
    if (!isDeepStrictEqual(from.banners, to.banners)) {
      await tx.delete(banners);
      if (to.banners.length > 0) {
        await tx.insert(banners).values(
          to.banners.map(({ lastDay, ...banner }, position) => ({
            ...banner,
            position,
            endsAt: lastDay ? endOf(lastDay) : null,
          })),
        );
      }
      await writeAudit(tx, {
        actorId,
        action: "banner.changed",
        target: { type: "site", id: "banners" },
        details: { from: from.banners, to: to.banners },
      });
    }
    if (!isDeepStrictEqual(from.hero, to.hero)) {
      // Without a row the page uses its own words again.
      if (to.hero) await writeSetting(tx, "hero", to.hero);
      else await tx.delete(settings).where(eq(settings.key, "hero"));
      await auditSettings(tx, actorId, "hero", from.hero, to.hero);
    }
  },
};

// ---------- Questions and answers ----------

type Text = { bn: string; en?: string };
const isBlank = ({ bn, en }: Text) => !bn && !en;
/** Stands in for a blank item while the rest is checked, so an error keeps the number on the page. */
const filler = { bn: "-" };

const faqList: Tab<SiteDrafts["faqs"]> = {
  saved: siteDraftSchemas.faqs,
  async read(db) {
    return {
      faqs: await db
        .select({ question: faqs.question, answer: faqs.answer })
        .from(faqs)
        .orderBy(faqs.position, faqs.id),
    };
  },
  finish(draft) {
    const blank = draft.faqs.map(({ question, answer }) => isBlank(question) && isBlank(answer));
    const content = complete(faqsContentSchema, {
      faqs: draft.faqs.map((faq, index) =>
        blank[index] ? { question: filler, answer: filler } : faq,
      ),
    });
    return { faqs: content.faqs.filter((_, index) => !blank[index]) };
  },
  async write(tx, actorId, from, to) {
    await tx.delete(faqs);
    if (to.faqs.length > 0) {
      await tx.insert(faqs).values(to.faqs.map((faq, position) => ({ ...faq, position })));
    }
    await writeAudit(tx, {
      actorId,
      action: "faq.changed",
      target: { type: "site", id: "faqs" },
      details: { from: from.faqs, to: to.faqs },
    });
  },
};

// ---------- Policies ----------

type PolicyDraft = SiteDrafts["policies"]["privacy"];

const isBlankSection = ({ title, points }: PolicyDraft["sections"][number]) =>
  isBlank(title) && points.every(isBlank);

/** Leaves out sections without text, and gives a new section its address. */
function finishSections(sections: PolicyDraft["sections"]) {
  const written = sections.filter((section) => !isBlankSection(section));
  const taken = new Set(written.map(({ id }) => id));
  let number = 0;
  const newId = () => {
    do number += 1;
    while (taken.has(`section-${number}`));
    return `section-${number}`;
  };
  return written.map((section) => ({ ...section, id: section.id ?? newId() }));
}

const policyTexts: Tab<SiteDrafts["policies"]> = {
  saved: siteDraftSchemas.policies,
  async read(db) {
    const rows = await db.select().from(policies);
    const policy = (key: string) => {
      const row = rows.find((one) => one.key === key);
      if (!row) return { isPublished: false, summary: [], sections: [] };
      return { isPublished: row.isPublished, ...policyContentSchema.parse(row.content) };
    };
    return { privacy: policy("privacy"), refund: policy("refund"), terms: policy("terms") };
  },
  finish(draft) {
    const eachPolicy = (change: (policy: PolicyDraft) => PolicyDraft) => ({
      privacy: change(draft.privacy),
      refund: change(draft.refund),
      terms: change(draft.terms),
    });
    complete(
      policiesContentSchema,
      eachPolicy((policy) => ({
        ...policy,
        sections: policy.sections.map((section) =>
          isBlankSection(section) ? { title: filler, points: [] } : section,
        ),
      })),
    );
    const content = eachPolicy((policy) => ({
      ...policy,
      sections: finishSections(policy.sections),
    }));
    const empty = policyKeys.filter(
      (key) => content[key].isPublished && content[key].sections.length === 0,
    );
    if (empty.length > 0) throw ApiError.missing(empty.map((key) => `${key}.sections`));
    return content;
  },
  async write(tx, actorId, from, to) {
    for (const key of policyKeys) {
      if (isDeepStrictEqual(from[key], to[key])) continue;
      const { isPublished, ...content } = to[key];
      await tx
        .insert(policies)
        .values({ key, isPublished, content })
        .onConflictDoUpdate({
          target: policies.key,
          set: {
            isPublished,
            content,
            updatedAt: sql`now()`,
            version: sql`${policies.version} + 1`,
          },
        });
      // The whole old text: people may ask later what a policy said on some day.
      await writeAudit(tx, {
        actorId,
        action: "policy.changed",
        target: { type: "site", id: key },
        details: { from: from[key], to: to[key] },
      });
    }
  },
};

// ---------- Contact and links ----------

const contact: Tab<SiteDrafts["contact"]> = {
  saved: siteDraftSchemas.contact,
  async read(db) {
    const { contact, socialLinks, externalLinks } = await readSettings(db);
    return { contact, socialLinks, externalLinks };
  },
  finish: (draft) => complete(contactContentSchema, draft),
  async write(tx, actorId, from, to) {
    for (const key of ["contact", "socialLinks", "externalLinks"] as const) {
      if (!isDeepStrictEqual(from[key], to[key])) await writeSetting(tx, key, to[key]);
    }
    await auditSettings(tx, actorId, "contact", from, to);
  },
};

// ---------- What each page shows ----------

const display: Tab<Display> = {
  saved: savedDisplaySchema,
  read: async (db) => (await readSettings(db)).display,
  finish: (draft) => complete(displaySchema, draft),
  async write(tx, actorId, from, to) {
    await writeSetting(tx, "display", displayDifferences(to));
    await auditSettings(tx, actorId, "display", displayDifferences(from), displayDifferences(to));
  },
};

const auditSettings = (tx: Transaction, actorId: string, id: string, from: unknown, to: unknown) =>
  writeAudit(tx, {
    actorId,
    action: "settings.changed",
    target: { type: "site", id },
    details: { from, to },
  });

export const siteTabRules: { [Key in SiteTab]: Tab<SiteDrafts[Key]> } = {
  home,
  faqs: faqList,
  policies: policyTexts,
  contact,
  display,
};

/** The images a value names, with the place of each in it. */
export function imagesIn(value: object | null): Map<string, string> {
  const list = value && "banners" in value ? (value as SiteDrafts["home"]).banners : [];
  return new Map(list.map(({ fileId }, index) => [fileId, `value.banners.${index}.fileId`]));
}
