import { cookies } from "next/headers";
import type { QbCatalog, QbQuestionType, QbTypeRow } from "@/lib/types";

// Q-08 অধ্যায়, টপিক ও প্রশ্নের ধরনের mock (spec §১০, wireframe Q08-*)। Backend এলে:
//   catalog          → `GET /qb/catalog` (শ্রেণি → বিষয় → অধ্যায় → টপিক, ক্রমে)
//   অধ্যায়/টপিক     → `POST /qb/chapters`, `POST /qb/topics`, `PATCH /qb/{chapters|topics}/:id { name }`,
//                      `PUT /qb/chapters/:id/topic-order { ids }`, `DELETE /qb/topics/:id { moveTo? | forever }`
//   প্রশ্নের ধরন     → `GET/POST /qb/types`, `PATCH /qb/types/:id { enabled }`, `PUT /qb/types/order`, `DELETE /qb/types/:id`
// Mock-এ seed স্থির, Super Admin-এর বদল cookie `mock_qb_topics`-এ; সব page-এর select এখান থেকে, তাই নাম/ক্রম বদল সবখানে দেখায়।
// প্রশ্ন সরানো বা চিরতরে মোছা bank-এর cookie-তে (`mock_qb_bank`, Q-02-এর মতোই)।

export const MOCK_QB_TOPICS_COOKIE = "mock_qb_topics";

const BASE_CATALOG: QbCatalog = {

  classes: [

    { id: "ssc", name: "এসএসসি (নবম–দশম)" },

    { id: "hsc", name: "এইচএসসি (একাদশ–দ্বাদশ)" },

  ],

  subjects: [

    {

      id: "phy1",

      classId: "hsc",

      name: "পদার্থবিজ্ঞান ১ম পত্র",

      chapters: [

        { id: "phy1-1", name: "১. ভৌতজগৎ ও পরিমাপ", topics: [{ id: "t-measure", name: "পরিমাপ ও একক" }] },

        {

          id: "phy1-2",

          name: "২. ভেক্টর",

          topics: [

            { id: "t-resultant", name: "ভেক্টরের লব্ধি" },

            { id: "t-resolution", name: "ভেক্টরের বিভাজন" },

            { id: "t-kinds", name: "ভেক্টরের প্রকারভেদ" },

            { id: "t-river", name: "নদী ও নৌকা" },

            { id: "t-dot", name: "স্কেলার গুণন" },

            { id: "t-cross", name: "ভেক্টর গুণন" },

          ],

        },

        {

          id: "phy1-3",

          name: "৩. গতিবিদ্যা",

          topics: [

            { id: "t-velocity", name: "বেগ ও ত্বরণ" },

            { id: "t-freefall", name: "পড়ন্ত বস্তু" },

            { id: "t-projectile", name: "প্রক্ষেপক" },

          ],

        },

        { id: "phy1-4", name: "৪. নিউটনিয়ান বলবিদ্যা", topics: [{ id: "t-newton", name: "নিউটনের সূত্র" }] },

        { id: "phy1-5", name: "৫. কাজ, শক্তি ও ক্ষমতা", topics: [{ id: "t-energy", name: "শক্তি ও ক্ষমতা" }] },

        {

          id: "phy1-10",

          name: "১০. আদর্শ গ্যাস ও গ্যাসের গতিতত্ত্ব",

          topics: [{ id: "t-gas-law", name: "গ্যাসের সূত্র" }],

        },

      ],

    },

    {

      id: "phy2",

      classId: "hsc",

      name: "পদার্থবিজ্ঞান ২য় পত্র",

      chapters: [

        {

          id: "phy2-3",

          name: "৩. চল তড়িৎ",

          topics: [

            { id: "t-ohm", name: "ওহমের সূত্র" },

            { id: "t-circuit", name: "রোধ ও বর্তনী" },

            { id: "t-kirchhoff", name: "কির্শফের সূত্র" },

          ],

        },

      ],

    },

    {

      id: "bio1",

      classId: "hsc",

      name: "জীববিজ্ঞান ১ম পত্র",

      chapters: [{ id: "bio1-1", name: "১. কোষ ও এর গঠন", topics: [{ id: "t-dogma", name: "সেন্ট্রাল ডগমা" }, { id: "t-organelle", name: "কোষ অঙ্গাণু" }] }],

    },

    {

      id: "hmath1",

      classId: "hsc",

      name: "উচ্চতর গণিত ১ম পত্র",

      chapters: [{ id: "hm1-10", name: "১০. যোগজীকরণ", topics: [{ id: "t-definite", name: "নির্দিষ্ট যোগজ" }, { id: "t-substitution", name: "প্রতিস্থাপন" }] }],

    },

  ],

};

/** শুরুর প্রশ্নের ধরন (বাংলাদেশে প্রচলিত; spec §১০), wireframe Q08-Types-এর ক্রমে। নাম আর ছাঁচ UI-র লেখায় (`QbTopics.types`)। */
export const QB_DEFAULT_TYPES: readonly QbQuestionType[] = ["mcq", "multi", "shared", "cq", "knowledge", "comprehension", "short", "math", "trueFalse"];

/** Super Admin-এর যোগ করা ধরন (admin-এর লেখা, তাই সরাসরি নাম আর ছাঁচ) */
export type QbCustomType = { id: string; name: string; template: string };

export type QbTopicChanges = {
  /** অধ্যায়/টপিকের id → নতুন নাম */
  names: Record<string, string>;
  /** নতুন অধ্যায় (parent = বিষয়) আর টপিক (parent = অধ্যায়), যোগের ক্রমে */
  added: { id: string; kind: "chapter" | "topic"; parent: string; name: string }[];
  /** অধ্যায়ের id → টপিকের ক্রম */
  order: Record<string, string[]>;
  /** মুছে ফেলা টপিক */
  removed: string[];
  /** প্রশ্নের ধরন: ক্রম (id), বন্ধ, নিজের যোগ করা, মোছা */
  typeOrder: string[];
  typesOff: string[];
  typesAdded: QbCustomType[];
  typesRemoved: string[];
};

const strings = (value: unknown) => (Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : []);
const record = (value: unknown) => (value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {});

export async function getMockQbTopicChanges(): Promise<QbTopicChanges> {
  let raw: Record<string, unknown> = {};
  try {
    raw = record(JSON.parse((await cookies()).get(MOCK_QB_TOPICS_COOKIE)?.value ?? "{}"));
  } catch {
    raw = {};
  }
  const names = Object.fromEntries(Object.entries(record(raw.names)).filter((entry): entry is [string, string] => typeof entry[1] === "string"));
  const order = Object.fromEntries(Object.entries(record(raw.order)).map(([key, value]) => [key, strings(value)]));
  const added = (Array.isArray(raw.added) ? raw.added : [])
    .map(record)
    .filter((item) => typeof item.id === "string" && (item.kind === "chapter" || item.kind === "topic") && typeof item.parent === "string" && typeof item.name === "string")
    .map((item) => ({ id: item.id as string, kind: item.kind as "chapter" | "topic", parent: item.parent as string, name: item.name as string }));
  const typesAdded = (Array.isArray(raw.typesAdded) ? raw.typesAdded : [])
    .map(record)
    .filter((item) => typeof item.id === "string" && typeof item.name === "string" && typeof item.template === "string")
    .map((item) => ({ id: item.id as string, name: item.name as string, template: item.template as string }));
  return {
    names,
    added,
    order,
    removed: strings(raw.removed),
    typeOrder: strings(raw.typeOrder),
    typesOff: strings(raw.typesOff),
    typesAdded,
    typesRemoved: strings(raw.typesRemoved),
  };
}

/** নির্দিষ্ট ক্রমে সাজানো: ক্রমে থাকা id আগে, বাকিরা নিজের জায়গায় শেষে */
export function sortByOrder<T>(items: T[], order: string[] | undefined, idOf: (item: T) => string): T[] {
  if (!order?.length) return items;
  const rank = (item: T) => {
    const at = order.indexOf(idOf(item));
    return at >= 0 ? at : order.length + items.indexOf(item);
  };
  return [...items].sort((a, b) => rank(a) - rank(b));
}

/** Seed-এ Q-08-এর বদল বসানো */
export function applyQbTopicChanges(base: QbCatalog, changes: QbTopicChanges): QbCatalog {
  const rename = <T extends { id: string; name: string }>(item: T): T => (changes.names[item.id] ? { ...item, name: changes.names[item.id] } : item);
  return {
    classes: base.classes,
    subjects: base.subjects.map((subject) => {
      const chapters = [
        ...subject.chapters,
        ...changes.added.filter((item) => item.kind === "chapter" && item.parent === subject.id).map((item) => ({ id: item.id, name: item.name, topics: [] })),
      ].map((chapter) => {
        const topics = [
          ...chapter.topics,
          ...changes.added.filter((item) => item.kind === "topic" && item.parent === chapter.id).map((item) => ({ id: item.id, name: item.name })),
        ]
          .filter((topic) => !changes.removed.includes(topic.id))
          .map(rename);
        return { ...rename(chapter), topics: sortByOrder(topics, changes.order[chapter.id], (topic) => topic.id) };
      });
      // মোছা অধ্যায় (client, 21 Dec: অধ্যায় মোছার উপায় লাগবে) — নম্বর বাকিগুলোর আগের মতোই থাকে
      return { ...subject, chapters: chapters.filter((chapter) => !changes.removed.includes(chapter.id)) };
    }),
  };
}

export async function getMockQbCatalog(): Promise<QbCatalog> {
  return applyQbTopicChanges(BASE_CATALOG, await getMockQbTopicChanges());
}

/** টপিকের id → [বিষয়, অধ্যায়] (Q-08-এ যোগ করা টপিকসহ) */
export function qbTopicPlaces(catalog: QbCatalog): Map<string, [string, string]> {
  const places = new Map<string, [string, string]>();
  for (const subject of catalog.subjects) for (const chapter of subject.chapters) for (const topic of chapter.topics) places.set(topic.id, [subject.id, chapter.id]);
  return places;
}

/**
 * প্রশ্নের ধরনের সারি, ক্রমে (মোছাগুলো বাদ)। `name`/`template` শুরুর ধরনে null — UI লেখা থেকে বসায়।
 * প্রশ্নের সংখ্যা page-এ bank থেকে গোনা।
 */
export async function getMockQbTypeRows(): Promise<Omit<QbTypeRow, "count">[]> {
  const changes = await getMockQbTopicChanges();
  const rows = [
    ...QB_DEFAULT_TYPES.map((id) => ({ id, custom: false, name: null, template: null })),
    ...changes.typesAdded.map((type) => ({ id: type.id, custom: true, name: type.name, template: type.template })),
  ]
    .filter((row) => !changes.typesRemoved.includes(row.id))
    .map((row) => ({ ...row, enabled: !changes.typesOff.includes(row.id) }));
  return sortByOrder(rows, changes.typeOrder, (row) => row.id);
}

/** প্রশ্ন লেখার সময় যে ধরন দেখাবে (Q-03): চালু শুরুর ধরন, ক্রমে */
/** চালু থাকা নিজের বানানো ধরন (Q-03-এর "আরও ধরন"-এ) */
export async function getMockQbEnabledCustomTypes(): Promise<QbCustomType[]> {
  return (await getMockQbTypeRows())
    .filter((row) => row.enabled && row.custom)
    .map((row) => ({ id: row.id, name: row.name ?? "", template: row.template ?? "" }));
}

export async function getMockQbEnabledTypes(): Promise<QbQuestionType[]> {
  return (await getMockQbTypeRows()).filter((row) => row.enabled && !row.custom).map((row) => row.id as QbQuestionType);
}
