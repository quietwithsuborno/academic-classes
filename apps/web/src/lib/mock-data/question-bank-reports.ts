import { cookies } from "next/headers";
import type { QbDifficulty, QbReportResolution, QbReportedQuestion, QbReviewContent, QbReviewField, QbReviewQuestion, QbStudentReport, StaffRole, StaffUser } from "@/lib/types";
import { getMockQbReviewState } from "./question-bank-review";
import { mockStaffUsers } from "./staff";

// Q-05 শিক্ষার্থীদের বলা ভুল প্রশ্নের mock (spec §৭, wireframe Q05-Reports/Fix/No-Error)। Backend এলে:
//   তালিকা     → `GET /qb/reports?view=open|mine|done&subject=` (Super Admin-এর সব; বাকিদের দায়িত্বের বিষয়)
//   দায়িত্ব     → `PATCH /qb/reports/:questionId/owner`
//   ভুল নেই    → `POST /qb/reports/:questionId/no-error` (কারণ; যারা জানিয়েছে তাদের notification-এ যায়)
//   ঠিক করা    → `POST /qb/reports/:questionId/fix` (বদল; Super Admin হলে সরাসরি bank-এ, বাকিদের Q-04-এ অনুমোদনে)
// Mock-এ কী হলো তা cookie `mock_qb_reports`-এ (প্রশ্ন ধরে দায়িত্ব আর সমাধান; ঠিক করার লেখাও, কারণ Q-04 সেটা দেখায়)।
// ঠিক করা প্রশ্ন Q-04-এ বদলানো প্রশ্ন হিসেবে আসে (id `rf_…`); অনুমোদনকারী ফেরত দিলে সারি আবার "ঠিক করা বাকি"-তে।

export const MOCK_QB_REPORTS_COOKIE = "mock_qb_reports";

type Person = { id: string; name: string; role: StaffRole };

/** একটা প্রশ্নে কী হলো (cookie-র রূপ, ছোট নাম) */
export type QbReportEntry = {
  /** দায়িত্ব বদলালে staff id */
  o?: string;
  /** সমাধান: k = fix | no; ঠিক করার লেখা c; Q-04-এর id rid */
  s?: {
    k: "fix" | "no";
    by: string;
    at: string;
    note?: string;
    n?: boolean;
    c?: QbReviewContent;
    ch?: QbReviewField[];
    rid?: string;
  };
};
export type QbReportsState = Record<string, QbReportEntry>;

export async function getMockQbReportsState(): Promise<QbReportsState> {
  try {
    const parsed = JSON.parse((await cookies()).get(MOCK_QB_REPORTS_COOKIE)?.value ?? "null") as unknown;
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as QbReportsState) : {};
  } catch {
    return {};
  }
}

const staffById = (id: string): Person | null => {
  const user = Object.values(mockStaffUsers).find((item) => item.id === id);
  return user ? { id: user.id, name: user.name, role: user.role } : null;
};
const person = (id: string): Person => staffById(id) ?? { id: mockStaffUsers.editor.id, name: mockStaffUsers.editor.name, role: "editor" };

type Seed = Omit<QbReportedQuestion, "owner" | "resolution" | "returned">;

const report = (id: string, studentId: string, kind: QbStudentReport["kind"], note: string, at: string): QbStudentReport => ({ id, studentId, kind, note, at });

// নমুনা (wireframe-এর তিনটা প্রশ্ন + একটা আগে "ভুল নেই" বলা); Student ID বানানো।
const seed: Seed[] = [
  {
    id: "rp_201",
    type: "knowledge",
    text: "একক ভেক্টর কাকে বলে?",
    options: [],
    answer: null,
    explanation: "যে ভেক্টরের মান শূন্য, তাকে একক ভেক্টর বলে।",
    parts: [],
    classId: "hsc",
    subjectId: "phy1",
    chapterId: "phy1-2",
    topicId: "t-kinds",
    addedBy: person("stf_004"),
    reports: [
      report("sr_1", "AC-24017", "answer", "শূন্য ভেক্টর লেখা আছে, একক ভেক্টর না", "2026-12-21T09:40:00+06:00"),
      report("sr_2", "AC-23881", "answer", "মান ১ হওয়ার কথা", "2026-12-20T20:15:00+06:00"),
      report("sr_3", "AC-24102", "explanation", "উত্তরের সাথে ব্যাখ্যা মেলে না", "2026-12-19T18:05:00+06:00"),
      report("sr_4", "AC-23540", "answer", "", "2026-12-19T11:30:00+06:00"),
      report("sr_5", "AC-24230", "answer", "বইয়ের সংজ্ঞার সাথে মেলে না", "2026-12-18T22:10:00+06:00"),
    ],
  },
  {
    id: "rp_202",
    type: "mcq",
    text: "কোষের শক্তিঘর বলা হয় কোনটিকে?",
    options: ["রাইবোসোম", "মাইটোকন্ড্রিয়া", "গলজি বস্তু", "লাইসোসোম"],
    answer: 0,
    explanation: "মাইটোকন্ড্রিয়ায় শ্বসনের মাধ্যমে ATP তৈরি হয়, তাই একে কোষের শক্তিঘর বলে।",
    parts: [],
    classId: "hsc",
    subjectId: "bio1",
    chapterId: "bio1-1",
    topicId: "t-organelle",
    addedBy: person("stf_003"),
    reports: [
      report("sr_6", "AC-23977", "answer", "সঠিক উত্তর খ দেখানো উচিত, ক দেখাচ্ছে", "2026-12-20T16:45:00+06:00"),
      report("sr_7", "AC-24055", "answer", "ব্যাখ্যায় মাইটোকন্ড্রিয়া, কিন্তু উত্তরে রাইবোসোম", "2026-12-19T21:20:00+06:00"),
    ],
  },
  {
    id: "rp_203",
    type: "mcq",
    text: "∫₀¹ x² dx-এর মান কত?",
    options: ["1/3", "1/2", "1", "2"],
    answer: 0,
    explanation: "x³/3-এ সীমা বসালে 1/3 − 0 = 1/3।",
    parts: [],
    classId: "hsc",
    subjectId: "hmath1",
    chapterId: "hm1-10",
    topicId: "t-definite",
    addedBy: person("stf_004"),
    reports: [report("sr_8", "AC-24311", "explanation", "সীমা বসানোর ধাপটা বোঝা যায় না", "2026-12-21T08:05:00+06:00")],
  },
  {
    id: "rp_204",
    type: "mcq",
    text: "দুটি ভেক্টর পরস্পর লম্ব হলে তাদের স্কেলার গুণফল কত?",
    options: ["শূন্য", "AB", "−AB", "AB/2"],
    answer: 0,
    explanation: "A·B = AB cos θ; লম্ব হলে θ = 90°, cos 90° = 0।",
    parts: [],
    classId: "hsc",
    subjectId: "phy1",
    chapterId: "phy1-2",
    topicId: "t-dot",
    addedBy: person("stf_003"),
    reports: [report("sr_9", "AC-23702", "answer", "উত্তর AB হবে", "2026-12-16T19:00:00+06:00")],
  },
];

/** Q-04-এর তথ্যের অংশের জন্য (বোর্ড, সাল, কঠিনতা); Q-05-এর পাতায় দেখানো হয় না */
const seedMeta: Record<string, { board: string | null; year: number | null; difficulty: QbDifficulty }> = {
  rp_201: { board: "sylhet", year: 2022, difficulty: "easy" },
  rp_202: { board: "dhaka", year: 2024, difficulty: "easy" },
  rp_203: { board: null, year: null, difficulty: "easy" },
  rp_204: { board: "rajshahi", year: 2023, difficulty: "medium" },
};

/** আগে থেকে সমাধান হওয়া নমুনা ("ঠিক হয়েছে" ভাগ খালি না থাকে) */
const seedState: QbReportsState = {
  rp_204: {
    s: { k: "no", by: "stf_001", at: "2026-12-17T10:30:00+06:00", note: "লম্ব হলে cos 90° = 0, তাই স্কেলার গুণফল শূন্য। উত্তর ঠিক আছে।" },
  },
};

const escapeHtml = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const toHtml = <T extends QbReviewContent>(value: T): T => ({
  ...value,
  text: escapeHtml(value.text),
  options: value.options.map(escapeHtml),
  explanation: escapeHtml(value.explanation),
  parts: value.parts.map(escapeHtml),
});
const contentOf = (value: QbReviewContent): QbReviewContent => ({
  text: value.text,
  options: value.options,
  answer: value.answer,
  explanation: value.explanation,
  parts: value.parts,
});

export function findMockQbReportSeed(id: string) {
  return seed.find((item) => item.id === id) ?? null;
}

/** Seed-এর লেখা (HTML) — ঠিক করার আগের রূপ */
export function mockQbReportOriginal(id: string): QbReviewContent | null {
  const item = findMockQbReportSeed(id);
  return item ? toHtml(contentOf(item)) : null;
}

/** সব প্রশ্ন, cookie-র অবস্থাসহ; অনুমোদনকারী ফেরত দেওয়া বদল বাদ (সারি আবার বাকি) */
export async function getMockQbReports(): Promise<QbReportedQuestion[]> {
  const [cookie, review] = await Promise.all([getMockQbReportsState(), getMockQbReviewState()]);
  const state: QbReportsState = { ...seedState, ...cookie };
  const approved = new Set(review.a);

  return seed.map((item) => {
    const entry = state[item.id] ?? {};
    const original = toHtml(contentOf(item));
    const owner = (entry.o && staffById(entry.o)) || item.addedBy;
    const s = entry.s;
    let resolution: QbReportResolution | null = null;
    let content = original;
    const back = s?.k === "fix" && s.rid ? review.r.find((item) => item.id === s.rid) : undefined;
    if (s && !back) {
      const by = person(s.by);
      if (s.k === "no") {
        resolution = { kind: "noError", by, at: s.at, note: s.note ?? "" };
      } else if (s.c) {
        resolution = {
          kind: "fixed",
          by,
          at: s.at,
          notified: s.n === true,
          awaitingApproval: Boolean(s.rid) && !approved.has(s.rid!),
          before: original,
          changed: s.ch ?? [],
        };
        content = s.c;
      }
    }
    return {
      ...item,
      ...content,
      reports: [...item.reports].sort((a, b) => b.at.localeCompare(a.at)),
      owner,
      resolution,
      returned: back ? { why: back.why, note: back.note, by: back.by, at: back.at } : null,
    };
  });
}

/** Sidebar আর ড্যাশবোর্ডের সংখ্যা: ঠিক করা বাকি (সব, আর নিজের দায়িত্বের) */
export async function getMockQbReportCounts(user: StaffUser): Promise<{ open: number; mine: number }> {
  const open = (await getMockQbReports()).filter((item) => !item.resolution);
  return { open: open.length, mine: open.filter((item) => item.owner.id === user.id).length };
}

/**
 * Q-04-এর জন্য: Super Admin ছাড়া কেউ ঠিক করলে বদলানো প্রশ্ন হিসেবে অনুমোদনে (D-245)।
 * অনুমোদিত বা ফেরত হলে Q-04 নিজেই বাদ দেয় (`mock_qb_review`-এ id)।
 */
export async function getMockQbReportFixesForReview(): Promise<QbReviewQuestion[]> {
  const state = await getMockQbReportsState();
  const out: QbReviewQuestion[] = [];
  for (const item of seed) {
    const s = state[item.id]?.s;
    if (!s || s.k !== "fix" || !s.rid || !s.c) continue;
    out.push({
      ...s.c,
      id: s.rid,
      type: item.type,
      classId: item.classId,
      subjectId: item.subjectId,
      chapterId: item.chapterId,
      topicId: item.topicId,
      board: seedMeta[item.id]?.board ?? null,
      year: seedMeta[item.id]?.year ?? null,
      difficulty: seedMeta[item.id]?.difficulty ?? "medium",
      sentBy: person(s.by),
      sentAt: s.at,
      before: { ...toHtml(contentOf(item)), changed: s.ch ?? [] },
    });
  }
  return out;
}

/** দায়িত্ব দেওয়া যায় যাঁদের (mock-এর staff; backend-এ ভুল দেখার permission যাঁদের আছে, আর যিনি যোগ করেছেন) */
export function mockQbReportOwners(addedBy: Person): Person[] {
  const list = Object.values(mockStaffUsers).map((user) => ({ id: user.id, name: user.name, role: user.role }));
  return [addedBy, ...list.filter((user) => user.id !== addedBy.id)];
}
