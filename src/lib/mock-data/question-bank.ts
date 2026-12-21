// প্রশ্নব্যাংকের mock data (Q-01–Q-08)। Backend এলে প্রতিটা function API ডাকবে; type = API-র type।

import { cookies } from "next/headers";
import type { QbAiJob, QbCatalog, QbDraftQuestion, QbEditableQuestion, QbMyCounts, QbOverview, QbReturnedQuestion, StaffUser } from "@/lib/types";
import { getMockQbReportCounts } from "./question-bank-reports";
import { findMockQbReviewSeed, getMockQbReviewQueue, getMockQbReviewReturned } from "./question-bank-review";

/**
 * পাঠিয়ে দেওয়া প্রশ্নের id (কমা দিয়ে): ফেরত/খসড়ার তালিকা থেকে বাদ যায় (mock; backend এলে প্রশ্নের অবস্থা বদলাবে)।
 * "সব mock data মুছে ফেলো"-তে মোছে।
 */
export const MOCK_QB_SENT_COOKIE = "mock_qb_sent";
/** Q-02-এ bank-এর বদল (mock): `{ topics: { [id]: topicId }, deleted: id[] }` */
export const MOCK_QB_BANK_COOKIE = "mock_qb_bank";

export async function getMockQbSentIds(): Promise<Set<string>> {
  const value = (await cookies()).get(MOCK_QB_SENT_COOKIE)?.value;
  return new Set(value ? value.split(",").filter(Boolean) : []);
}

/** Sidebar-এর বাকি কাজের সংখ্যা (wireframe Q-01: অনুমোদন ৩০, শিক্ষার্থীদের বলা ভুল ৩) */
export interface QbMenuCounts {
  /** অনুমোদনের অপেক্ষায় (যাঁর `approve` permission আছে) */
  approvals: number;
  /** শিক্ষার্থীদের বলা ভুল, ঠিক করা বাকি */
  reports: number;
}

export async function getMockQbMenuCounts(user: StaffUser): Promise<QbMenuCounts> {
  // Backend এলে: Super Admin-এর সব; বাকিদের শুধু নিজের বিষয়ের/দায়িত্বের (D-245)
  // অনুমোদন: আলাদা প্রশ্ন + ব্যাচে বাকি প্রশ্ন (Q-04-এর তালিকা থেকে)
  // ভুল: Q-05-এর তালিকা থেকে, ঠিক করা বাকি
  const [queue, reports] = await Promise.all([getMockQbReviewQueue(user), getMockQbReportCounts(user)]);
  const approvals = queue.questions.length + queue.batches.reduce((sum, batch) => sum + batch.items.length, 0);
  return { approvals, reports: reports.open };
}

/** Q-01: নিজের প্রশ্নের সংখ্যা (wireframe Main) */
export async function getMockQbMyCounts(user: StaffUser): Promise<QbMyCounts> {
  // ভুল: নিজের দায়িত্বে, ঠিক করা বাকি (Q-05)
  const [returned, drafts, sent, reports] = await Promise.all([getMockQbReturned(user), getMockQbDrafts(user), getMockQbSentIds(), getMockQbReportCounts(user)]);
  return { returned: returned.length, drafts: drafts.length, pending: 12 + sent.size, reports: reports.mine };
}

/** শ্রেণি → বিষয় → অধ্যায় → টপিক (mock; Q-08-এর data) */
export async function getMockQbCatalog(): Promise<QbCatalog> {
  return {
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
}

const returnedSeed: QbReturnedQuestion[] = [
  {
    id: "q_ret_1",
    type: "mcq",
    text: "মান সমান এমন দুটি ভেক্টরের লব্ধির মান যেকোনো একটির মানের সমান হলে তাদের মধ্যবর্তী কোণ কত?",
    options: ["60°", "90°", "120°", "180°"],
    answer: 2,
    explanation: "R² = P² + P² + 2P² cos α, তাই α = 120°।",
    parts: [],
    classId: "hsc",
    subjectId: "phy1",
    chapterId: "phy1-2",
    topicId: "t-resultant",
    reason: "ব্যাখ্যায় সূত্রের ধাপ নেই",
    returnedBy: { name: "নাসরিন আক্তার", role: "subAdmin" },
    returnedAt: "2026-12-17T09:40:00+06:00",
  },
  {
    id: "q_ret_2",
    type: "short",
    text: "জীববিজ্ঞানে কেন্দ্রীয় প্রত্যয় বলতে কী বোঝায়?",
    options: [],
    answer: null,
    explanation: "DNA থেকে RNA, RNA থেকে প্রোটিন: জিনের তথ্য এই পথে প্রবাহিত হওয়াকে কেন্দ্রীয় প্রত্যয় বলে।",
    parts: [],
    classId: "hsc",
    subjectId: "bio1",
    chapterId: "bio1-1",
    topicId: "t-organelle",
    reason: "টপিক ভুল, \"সেন্ট্রাল ডগমা\" হবে",
    returnedBy: { name: "[Super Admin]", role: "superAdmin" },
    returnedAt: "2026-12-16T15:10:00+06:00",
  },
];

const draftSeed: QbDraftQuestion[] = [
  {
    id: "q_draft_1",
    type: "mcq",
    text: "∫₀¹ x² dx-এর মান কত?",
    options: ["1/3", "1/2", "1", "2"],
    answer: 0,
    explanation: "",
    parts: [],
    classId: "hsc",
    subjectId: "hmath1",
    chapterId: "hm1-10",
    topicId: null,
    updatedAt: "2026-12-18T10:20:00+06:00",
  },
  {
    id: "q_draft_2",
    type: "cq",
    text: "চিত্রের বর্তনীতে E = 12 V, R₁ = 4 Ω, R₂ = 6 Ω, R₃ = 12 Ω।",
    options: [],
    answer: null,
    explanation: "",
    parts: ["তড়িচ্চালক শক্তি কাকে বলে?", "রোধের উষ্ণতা সহগ ব্যাখ্যা করো।", "বর্তনীর তুল্য রোধ নির্ণয় করো।", ""],
    classId: "hsc",
    subjectId: "phy2",
    chapterId: "phy2-3",
    topicId: "t-ohm",
    updatedAt: "2026-12-17T20:05:00+06:00",
  },
];

/** Q-01 "ফেরত এসেছে, ঠিক করুন": নিজের প্রশ্ন, নতুন ফেরত আগে */
export async function getMockQbReturned(user: StaffUser): Promise<QbReturnedQuestion[]> {
  const sent = await getMockQbSentIds();
  // Q-04-এ অনুমোদনকারী যা ফেরত দিয়েছেন (Q04-Return), নতুনটা আগে
  const fromReview = (await getMockQbReviewReturned(user)).reverse();
  return [...fromReview, ...returnedSeed].filter((question) => !sent.has(question.id));
}

/** Q-01 "লেখা শেষ হয়নি": নিজের খসড়া, শেষ লেখা আগে */
export async function getMockQbDrafts(user: StaffUser): Promise<QbDraftQuestion[]> {
  void user;
  const sent = await getMockQbSentIds();
  return draftSeed.filter((question) => !sent.has(question.id));
}

/** পাঠানোর আগে যাচাইয়ের জন্য: id দিয়ে ফেরত বা খসড়া প্রশ্ন (Q-04 থেকে ফেরত আসাগুলোও) */
export function findMockQbEditable(id: string): QbEditableQuestion | null {
  const own = [...returnedSeed, ...draftSeed].find((question) => question.id === id);
  if (own) return own;
  const review = findMockQbReviewSeed(id);
  if (!review) return null;
  const mcq = review.type === "mcq";
  return {
    id: review.id,
    type: review.type,
    text: review.text,
    options: mcq ? review.options : [],
    answer: mcq ? review.answer : null,
    explanation: review.explanation,
    parts: [],
    classId: review.classId,
    subjectId: review.subjectId,
    chapterId: review.chapterId,
    topicId: review.topicId,
  };
}

/** Q-01 "AI-এর কাজ": নিজের দেওয়া কাজ, নতুনটা আগে (wireframe Main) */
export async function getMockQbAiJobs(user: StaffUser): Promise<QbAiJob[]> {
  void user;
  return [
    {
      id: "job_45",
      fileName: "[বইয়ের নাম].pdf",
      pageFrom: 45,
      pageTo: 50,
      status: "review",
      pagesDone: 6,
      questionsMade: 24,
      okCount: 21,
      checkCount: 3,
    },
    {
      id: "job_60",
      fileName: "[বইয়ের নাম].pdf",
      pageFrom: 60,
      pageTo: 69,
      status: "reading",
      pagesDone: 3,
      questionsMade: 11,
      okCount: 0,
      checkCount: 0,
    },
  ];
}

/** Q-01 Super Admin-এর overview (mock, wireframe Q01-Home-Admin-এর সংখ্যা) */
export async function getMockQbOverview(user: StaffUser): Promise<QbOverview> {
  const { open } = await getMockQbReportCounts(user);
  return {
    pending: 30,
    reports: open,
    approved: 2480,
    addedThisMonth: 129,
    aiUsage: { percent: 62, resetsAt: "2027-01-01T00:00:00+06:00" },
    papers: { papers: 18, onlineExams: 7, students: 1240, topChapter: "পদার্থবিজ্ঞান ১ম পত্র, ২. ভেক্টর" },
    bySubject: [
      { subjectId: "phy1", name: "পদার্থবিজ্ঞান ১ম পত্র", count: 620 },
      { subjectId: "phy2", name: "পদার্থবিজ্ঞান ২য় পত্র", count: 540 },
      { subjectId: "chem1", name: "রসায়ন ১ম পত্র", count: 410 },
      { subjectId: "hmath1", name: "উচ্চতর গণিত ১ম পত্র", count: 380 },
      { subjectId: "bio1", name: "জীববিজ্ঞান ১ম পত্র", count: 330 },
      { subjectId: "chem2", name: "রসায়ন ২য় পত্র", count: 200 },
    ],
    lowChapters: [
      { chapterId: "chem2-5", name: "৫. অর্থনৈতিক রসায়ন", subject: "রসায়ন ২য় পত্র", count: 12 },
      { chapterId: "phy1-10", name: "১০. আদর্শ গ্যাস ও গ্যাসের গতিতত্ত্ব", subject: "পদার্থবিজ্ঞান ১ম পত্র", count: 18 },
      { chapterId: "bio2-6", name: "৬. জিনতত্ত্ব", subject: "জীববিজ্ঞান ২য় পত্র", count: 21 },
    ],
    contributors: [
      { id: "s_editor", name: "তাসলিমা খাতুন", role: "editor", thisMonth: 86, returned: 4 },
      { id: "s_teacher", name: "মাহফুজ রহমান", role: "teacher", thisMonth: 31, returned: 1 },
      { id: "s_sub", name: "নাসরিন আক্তার", role: "subAdmin", thisMonth: 12, returned: 0 },
    ],
    sources: { ai: 78, manual: 15, excel: 7 },
    avgApprovalDays: 1,
    returnRate: 4,
    openReports: open,
  };
}
