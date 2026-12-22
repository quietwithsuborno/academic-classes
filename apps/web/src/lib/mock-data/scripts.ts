// Mock: দাগানো খাতা (D-16)। পরীক্ষার CQ খাতা আসে মার্কশিট (D-06) থেকে, হোমওয়ার্কের খাতা D-05 থেকে, যাতে নম্বর মেলে।
// পাতার ছবি `public/mock/scripts/page-N.svg` (বানানো খাতা, আসল কারো না); দাগের অবস্থান পাতার %।
// Backend এলে `/me/scripts/exam/:examId` আর `/me/scripts/homework/:id` — শুধু যার খাতা সে পায়, অন্যরা 404।
// Mock panel: "খাতা মুছে গেছে" (CR-03-এর [১ বছর]), "খাতার পাতা আসছে না" (পাতা ২)।

import type { LocalizedText, MarkedScript, ScriptComment, ScriptMark, ScriptPage } from "@/lib/types";
import { getMockLiveExams } from "./exams";
import { getMockHomework } from "./homework";
import { getMockPageSettings } from "./pages";
import { getMockMarksheet, getMockResults } from "./results";

const SAMPLE_PDF = "/mock/ebooks/sample.pdf";
const IMAGE_COUNT = 5;

const teacherByCourse: Record<string, LocalizedText> = {
  "ssc-physics-full-course": { bn: "তানভীর হাসান", en: "Tanvir Hasan" },
  "ssc-general-math": { bn: "নুসরাত জাহান", en: "Nusrat Jahan" },
};

/** পাতার ধরন অনুযায়ী দাগ (লাল টিক/ক্রস/নিচে দাগ/গোল আর "+৩") ও মন্তব্য; পাতা ঘুরে ঘুরে একই নকশা */
const templates: { marks: ScriptMark[]; comments: Omit<ScriptComment, "number">[] }[] = [
  {
    marks: [
      { kind: "tick", x: 84, y: 18 },
      { kind: "score", x: 90, y: 18, value: 3 },
      { kind: "underline", x: 12, y: 33, width: 46 },
      { kind: "tick", x: 84, y: 46 },
      { kind: "score", x: 90, y: 46, value: 2 },
      { kind: "cross", x: 80, y: 70 },
      { kind: "score", x: 90, y: 70, value: 3 },
    ],
    comments: [
      { x: 64, y: 30, text: "সূত্রটা ঠিক লিখেছ, সুন্দর।" },
      { x: 70, y: 68, text: "চিত্রে বলের দিক দেখাওনি, তাই ১ নম্বর কম।" },
      { x: 52, y: 84, text: "একক লেখোনি: নিউটন (N) হবে।" },
    ],
  },
  {
    marks: [
      { kind: "circle", x: 14, y: 22, width: 30, height: 6 },
      { kind: "tick", x: 84, y: 36 },
      { kind: "score", x: 90, y: 36, value: 4 },
      { kind: "underline", x: 18, y: 58, width: 40 },
    ],
    comments: [{ x: 48, y: 22, text: "ধাপটা বাদ দিয়েছ; আগে মান বসাও, তারপর হিসাব।" }],
  },
  {
    marks: [
      { kind: "tick", x: 84, y: 24 },
      { kind: "score", x: 90, y: 24, value: 2 },
      { kind: "tick", x: 84, y: 52 },
      { kind: "score", x: 90, y: 52, value: 3 },
    ],
    comments: [],
  },
];

function buildPages(count: number, questions: { number: number }[] | null, reviewed: boolean): ScriptPage[] {
  return Array.from({ length: count }, (_, index): ScriptPage => {
    const number = index + 1;
    const question = questions ? (questions[index] ?? null) : null;
    const template = templates[index % templates.length];
    let commentNumber = 0;
    const marks: ScriptMark[] = reviewed ? template.marks : [];
    return {
      number,
      imageUrl: `/mock/scripts/page-${(index % IMAGE_COUNT) + 1}.svg`,
      questionNumber: question?.number ?? null,
      marks,
      comments: reviewed ? template.comments.map((comment) => ({ ...comment, number: ++commentNumber })) : [],
    };
  });
}

/** পরীক্ষার CQ খাতা; প্রকাশ না হলে বা CQ/খাতা না থাকলে null (রেজাল্টের আগে দাগ-নম্বর দেখায় না, RS-B04) */
export async function getMockExamScript(examId: string): Promise<MarkedScript | null> {
  const sheet = await getMockMarksheet(examId);
  if (!sheet?.cq?.hasAnnotatedScript) return null;
  const flags = await getMockPageSettings();
  const cq = sheet.cq;
  return {
    kind: "exam",
    id: sheet.examId,
    courseSlug: sheet.courseSlug,
    title: sheet.title,
    status: flags.scriptGone ? "gone" : "reviewed",
    submittedAt: sheet.examDate,
    reviewedAt: sheet.publishedAt,
    score: cq.score,
    totalMarks: cq.totalMarks,
    questions: cq.questions,
    teacherComment: cq.teacherComment,
    teacherName: teacherByCourse[sheet.courseSlug] ?? null,
    pages: flags.scriptGone ? [] : buildPages(Math.min(cq.questions.length, IMAGE_COUNT), cq.questions, true),
    pdfUrl: flags.scriptGone ? null : SAMPLE_PDF,
  };
}

/** জমা দেওয়া CQ খাতা, দাগ ছাড়া — রেজাল্ট প্রকাশের আগে (D-205): জমা দেওয়া চলমান লাইভ পরীক্ষা বা "খাতা দেখা চলছে"।
 *  প্রকাশ হয়ে গেলে, CQ না থাকলে বা জমা না দিলে null (তখন দাগানো খাতা `getMockExamScript`)। Backend এলে
 *  `/me/scripts/exam/:examId/submitted` */
export async function getMockSubmittedExamScript(examId: string): Promise<MarkedScript | null> {
  const live = (await getMockLiveExams()).find((exam) => exam.examId === examId);
  const result = (await getMockResults()).flatMap((course) => course.results).find((item) => item.examId === examId);
  const source =
    // D-08-এ যত পাতা জমা দিয়েছে ততগুলো (cookie-তে শুধু সংখ্যা; ছবি সেই tab-এই থাকে, তাই নমুনা পাতা); ০ = খাতা দেয়নি → 404
    live?.submission && live.setup.cqCount > 0 && live.submission.cqPages !== 0
      ? {
          courseSlug: live.courseSlug,
          title: live.title,
          submittedAt: live.submission.submittedAt,
          pageCount: live.submission.cqPages ?? live.setup.cqCount,
        }
      : result?.status === "reviewing" && result.format !== "mcq"
        ? { courseSlug: result.courseSlug, title: result.title, submittedAt: result.examDate, pageCount: 3 }
        : null;
  if (!source) return null;
  return {
    kind: "exam",
    id: examId,
    courseSlug: source.courseSlug,
    title: source.title,
    status: "pending",
    submittedAt: source.submittedAt,
    reviewedAt: null,
    score: null,
    totalMarks: 0,
    questions: null,
    teacherComment: null,
    teacherName: null,
    // ৫টার বেশি পাতা হলে নমুনা ছবি ঘুরে আসে (buildPages-এর `%`)
    pages: buildPages(source.pageCount, null, false),
    pdfUrl: null,
  };
}

/** হোমওয়ার্কের খাতা: জমা না দিলে null; দেখা না হলে "pending" (শুধু জমা দেওয়া পাতা, HW-B05) */
export async function getMockHomeworkScript(id: string): Promise<MarkedScript | null> {
  const item = (await getMockHomework()).find((homework) => homework.id === id);
  const submission = item?.submission;
  if (!item || !submission) return null;
  const review = submission.review;
  if (review && !review.hasAnnotatedScript) return null;
  const flags = await getMockPageSettings();
  const reviewed = review !== null;
  const gone = reviewed && flags.scriptGone;
  return {
    kind: "homework",
    id: item.id,
    courseSlug: item.courseSlug,
    title: item.title,
    status: gone ? "gone" : reviewed ? "reviewed" : "pending",
    submittedAt: submission.submittedAt,
    // mock: জমার এক দিন পরে দেখা
    reviewedAt: reviewed ? new Date(Date.parse(submission.submittedAt) + 86_400_000).toISOString() : null,
    score: review?.score ?? null,
    totalMarks: item.totalMarks,
    questions: null,
    teacherComment: review?.comment ?? null,
    teacherName: reviewed ? (teacherByCourse[item.courseSlug] ?? null) : null,
    pages: gone ? [] : buildPages(Math.max(1, submission.files.length), null, reviewed),
    pdfUrl: reviewed && !gone ? SAMPLE_PDF : null,
  };
}
