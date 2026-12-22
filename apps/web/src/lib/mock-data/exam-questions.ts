// Mock: পরীক্ষার MCQ (D-08)। বিষয় ধরে ছোট একটা প্রশ্নের ভাণ্ডার, পরীক্ষার প্রশ্নসংখ্যা পূরণ না হওয়া পর্যন্ত ঘুরে ঘুরে।
// সঠিক উত্তর (`answer`) শুধু server-এ — জমার পর নম্বর গোনায় লাগবে (XM-4), client-এ যায় না।
// Backend এলে `GET /me/exams/:id/questions` (Question Bank context থেকে, প্রশ্নের ক্রম student ভেদে আলাদা হতে পারে)।

import type { CqQuestion, LiveExam, LocalizedText, McqQuestion } from "@/lib/types";

type PoolItem = { text: LocalizedText; options: [string, string, string, string]; answer: number; explanation: string; figure?: LocalizedText };

const physics: PoolItem[] = [
  { text: { bn: "একটি গাড়ি স্থিরাবস্থা থেকে 2 ms⁻² সুষম ত্বরণে চললে 5 s পরে এর বেগ কত হবে?" }, options: ["5 ms⁻¹", "7 ms⁻¹", "10 ms⁻¹", "25 ms⁻¹"], answer: 2, explanation: "v = u + at = 0 + 2 × 5 = 10 ms⁻¹।" },
  {
    text: { bn: "চিত্রে বেগ–সময় লেখচিত্রের ঢাল কী নির্দেশ করে?" },
    options: ["সরণ", "দূরত্ব", "ত্বরণ", "ভরবেগ"],
    answer: 2,
    explanation: "ঢাল = বেগের পরিবর্তন ÷ সময় = ত্বরণ।",
    figure: { bn: "প্রশ্নের চিত্র: বেগ–সময় লেখচিত্র", en: "Figure: velocity–time graph" },
  },
  { text: { bn: "কোনটি ভেক্টর রাশি?" }, options: ["দ্রুতি", "সরণ", "ভর", "তাপমাত্রা"], answer: 1, explanation: "সরণের মান ও দিক দুটোই আছে, তাই ভেক্টর; বাকিগুলো স্কেলার।" },
  { text: { bn: "বলের SI একক কোনটি?" }, options: ["জুল", "ওয়াট", "নিউটন", "প্যাসকেল"], answer: 2, explanation: "F = ma, একক kg ms⁻² = নিউটন (N)।" },
  { text: { bn: "মুক্তভাবে পড়ন্ত বস্তুর ত্বরণ প্রায় কত?" }, options: ["9.8 ms⁻²", "8.9 ms⁻²", "1.6 ms⁻²", "98 ms⁻²"], answer: 0, explanation: "পৃথিবীপৃষ্ঠে অভিকর্ষজ ত্বরণ g ≈ 9.8 ms⁻²।" },
  { text: { bn: "ভরবেগের মাত্রা কোনটি?" }, options: ["MLT⁻¹", "MLT⁻²", "ML²T⁻²", "MT⁻¹"], answer: 0, explanation: "p = mv, মাত্রা M × LT⁻¹ = MLT⁻¹।" },
  { text: { bn: "সুষম বেগে চলমান বস্তুর ত্বরণ কত?" }, options: ["ধ্রুব", "শূন্য", "বাড়তে থাকে", "কমতে থাকে"], answer: 1, explanation: "বেগ না বদলালে a = Δv/t = 0।" },
  { text: { bn: "কাজের একক কোনটি?" }, options: ["নিউটন", "জুল", "ওয়াট", "কেলভিন"], answer: 1, explanation: "W = Fs, একক N m = জুল (J)।" },
  { text: { bn: "নিউটনের গতির প্রথম সূত্র থেকে কোনটির ধারণা পাওয়া যায়?" }, options: ["জড়তা", "ঘর্ষণ", "শক্তি", "ক্ষমতা"], answer: 0, explanation: "প্রথম সূত্র বস্তুর অবস্থা ধরে রাখার প্রবণতা, অর্থাৎ জড়তার কথা বলে।" },
  { text: { bn: "5 kg ভরের বস্তুতে 10 N বল প্রয়োগ করলে ত্বরণ কত?" }, options: ["0.5 ms⁻²", "2 ms⁻²", "15 ms⁻²", "50 ms⁻²"], answer: 1, explanation: "a = F/m = 10 ÷ 5 = 2 ms⁻²।" },
];

const math: PoolItem[] = [
  { text: { bn: "(a + b)² এর বিস্তার কোনটি?" }, options: ["a² + b²", "a² + 2ab + b²", "a² − 2ab + b²", "2a + 2b"], answer: 1, explanation: "(a + b)(a + b) = a² + 2ab + b²।" },
  { text: { bn: "x² − 9 এর উৎপাদক কোনটি?" }, options: ["(x − 3)²", "(x + 9)(x − 1)", "(x + 3)(x − 3)", "(x − 9)(x + 1)"], answer: 2, explanation: "x² − 3² = (x + 3)(x − 3)।" },
  { text: { bn: "a + b = 5 এবং ab = 6 হলে a² + b² = কত?" }, options: ["11", "13", "25", "37"], answer: 1, explanation: "a² + b² = (a + b)² − 2ab = 25 − 12 = 13।" },
  { text: { bn: "(x − 2)(x + 5) এর গুণফল কোনটি?" }, options: ["x² + 3x − 10", "x² − 3x − 10", "x² + 7x + 10", "x² − 10"], answer: 0, explanation: "x² + 5x − 2x − 10 = x² + 3x − 10।" },
  {
    text: { bn: "চিত্রের আয়তক্ষেত্রের ক্ষেত্রফল (x + 2)(x + 3) হলে x = 1 এ ক্ষেত্রফল কত?" },
    options: ["6", "9", "12", "15"],
    answer: 2,
    explanation: "(1 + 2)(1 + 3) = 3 × 4 = 12।",
    figure: { bn: "প্রশ্নের চিত্র: বাহু (x + 2) ও (x + 3) এর আয়তক্ষেত্র", en: "Figure: rectangle with sides (x + 2) and (x + 3)" },
  },
  { text: { bn: "a³ − b³ এর উৎপাদক কোনটি?" }, options: ["(a − b)(a² + ab + b²)", "(a + b)(a² − ab + b²)", "(a − b)³", "(a − b)(a² − b²)"], answer: 0, explanation: "সূত্র: a³ − b³ = (a − b)(a² + ab + b²)।" },
  { text: { bn: "x + 1/x = 3 হলে x² + 1/x² = কত?" }, options: ["7", "9", "11", "5"], answer: 0, explanation: "(x + 1/x)² − 2 = 9 − 2 = 7।" },
  { text: { bn: "2x + 3 = 11 হলে x = কত?" }, options: ["3", "4", "7", "14"], answer: 1, explanation: "2x = 8, তাই x = 4।" },
  { text: { bn: "(a − b)² + 4ab = কত?" }, options: ["(a + b)²", "a² + b²", "(a − b)²", "4ab"], answer: 0, explanation: "a² − 2ab + b² + 4ab = a² + 2ab + b² = (a + b)²।" },
  { text: { bn: "x² + 5x + 6 এর একটি উৎপাদক কোনটি?" }, options: ["x + 1", "x + 2", "x + 5", "x + 6"], answer: 1, explanation: "x² + 5x + 6 = (x + 2)(x + 3)।" },
];

const pools: Record<string, PoolItem[]> = { physics, math };

export type ExamRef = Pick<LiveExam, "examId" | "subjectId" | "setup">;

function build(exam: ExamRef) {
  const pool = pools[exam.subjectId] ?? (exam.subjectId.includes("math") ? math : physics);
  // শুধু MCQ হলে মোট নম্বর সমান ভাগে; MCQ + CQ হলে MCQ-তে ১ করে (বাকিটা CQ-র)
  const marks = exam.setup.cqCount > 0 || exam.setup.mcqCount === 0 ? 1 : Math.max(1, Math.round(exam.setup.totalMarks / exam.setup.mcqCount));
  return Array.from({ length: exam.setup.mcqCount }, (_, index) => {
    const item = pool[index % pool.length];
    const question: McqQuestion = {
      id: `${exam.examId}_q${index + 1}`,
      text: item.text,
      options: item.options.map((option) => ({ bn: option })),
      marks,
      ...(item.figure && { figure: item.figure }),
    };
    return { question, answer: item.answer, explanation: { bn: item.explanation } as LocalizedText };
  });
}

/** পরীক্ষার MCQ, ক্রমে (সঠিক উত্তর ছাড়া) */
export function getMockExamQuestions(exam: ExamRef): McqQuestion[] {
  return build(exam).map((item) => item.question);
}

/** সঠিক উত্তর: প্রশ্নের id → option-এর index (শুধু server-এ, নম্বর গোনায়) */
export function getMockAnswerKey(exam: ExamRef): Record<string, number> {
  return Object.fromEntries(build(exam).map((item) => [item.question.id, item.answer]));
}

/** সমাধানের ব্যাখ্যা (XM-B16): প্রশ্নের id → শিক্ষকের লেখা ব্যাখ্যা */
export function getMockExplanations(exam: ExamRef): Record<string, LocalizedText> {
  return Object.fromEntries(build(exam).map((item) => [item.question.id, item.explanation]));
}

type CqItem = { stem: string; parts: [string, string, string, string] };

const cqPools: Record<string, CqItem[]> = {
  physics: [
    {
      stem: "একটি ট্রেন স্থিরাবস্থা থেকে যাত্রা শুরু করে 20 s পরে 72 kmh⁻¹ বেগ অর্জন করে। এরপর 1 মিনিট সমবেগে চলে।",
      parts: ["ত্বরণ কাকে বলে?", "সমবেগে চলমান বস্তুর ত্বরণ শূন্য কেন?", "প্রথম 20 s-এ ট্রেনটির ত্বরণ নির্ণয় করো।", "মোট অতিক্রান্ত দূরত্ব লেখচিত্রের সাহায্যে বিশ্লেষণ করো।"],
    },
    {
      stem: "5 kg ভরের একটি বস্তুকে 20 m উঁচু ছাদ থেকে ছেড়ে দেওয়া হলো (g = 9.8 ms⁻²)।",
      parts: ["মুক্তভাবে পড়ন্ত বস্তু কী?", "পড়ন্ত বস্তুর বেগ সময়ের সাথে বাড়ে কেন?", "মাটিতে পড়ার মুহূর্তে বস্তুটির বেগ নির্ণয় করো।", "অর্ধেক উচ্চতায় বস্তুটির গতিশক্তি ও বিভবশক্তি তুলনা করো।"],
    },
    {
      stem: "একটি গাড়ি 10 ms⁻¹ বেগে চলার সময় ব্রেক কষায় 5 s-এ থেমে গেল।",
      parts: ["মন্দন কাকে বলে?", "ব্রেক কষলে যাত্রীরা সামনে ঝুঁকে পড়ে কেন?", "গাড়িটির মন্দন নির্ণয় করো।", "থামার আগে গাড়িটি কত দূর গেল, লেখচিত্রসহ ব্যাখ্যা করো।"],
    },
    {
      stem: "দুটি বস্তুর ভর 2 kg ও 3 kg; এরা যথাক্রমে 6 ms⁻¹ ও 2 ms⁻¹ বেগে একই দিকে চলে সংঘর্ষের পর একসাথে চলে।",
      parts: ["ভরবেগ কাকে বলে?", "ভরবেগের সংরক্ষণশীলতা বলতে কী বোঝ?", "সংঘর্ষের পর মিলিত বেগ নির্ণয় করো।", "সংঘর্ষে গতিশক্তি সংরক্ষিত হয় কিনা বিশ্লেষণ করো।"],
    },
  ],
  math: [
    {
      stem: "x + 1/x = 3 একটি বীজগাণিতিক সম্পর্ক।",
      parts: ["x² + 1/x²-এর মান নির্ণয় করো।", "x³ + 1/x³-এর মান নির্ণয় করো।", "x⁴ + 1/x⁴-এর মান নির্ণয় করো।", "দেখাও যে, x⁵ + 1/x⁵ = 123।"],
    },
    {
      stem: "a + b = 7 এবং ab = 12।",
      parts: ["a² + b²-এর মান কত?", "(a − b)²-এর মান নির্ণয় করো।", "a³ + b³-এর মান নির্ণয় করো।", "a ও b-এর মান বের করে a⁴ − b⁴ নির্ণয় করো।"],
    },
    {
      stem: "P = x³ − 6x² + 11x − 6 একটি বহুপদী।",
      parts: ["P(1)-এর মান নির্ণয় করো।", "উৎপাদক উপপাদ্য বিবৃত করো।", "P-কে উৎপাদকে বিশ্লেষণ করো।", "P = 0 সমীকরণের মূলগুলোর যোগফল ও গুণফল নির্ণয় করো।"],
    },
    {
      stem: "একটি আয়তক্ষেত্রের দৈর্ঘ্য প্রস্থের চেয়ে 4 m বেশি এবং পরিসীমা 40 m।",
      parts: ["আয়তক্ষেত্রের পরিসীমার সূত্র লেখো।", "প্রস্থ x ধরে সমীকরণ গঠন করো।", "আয়তক্ষেত্রের ক্ষেত্রফল নির্ণয় করো।", "কর্ণের দৈর্ঘ্য নির্ণয় করে দেখাও যে এটি দৈর্ঘ্যের চেয়ে বড়।"],
    },
  ],
};

/** পরীক্ষার CQ, ক্রমে: প্রতিটিতে ক–ঘ, নম্বর ১, ২, ৩, ৪ (বোর্ডের ধরন) */
export function getMockExamCqQuestions(exam: ExamRef): CqQuestion[] {
  const pool = cqPools[exam.subjectId] ?? (exam.subjectId.includes("math") ? cqPools.math : cqPools.physics);
  return Array.from({ length: exam.setup.cqCount }, (_, index) => {
    const item = pool[index % pool.length];
    return {
      id: `${exam.examId}_cq${index + 1}`,
      stem: { bn: item.stem },
      parts: item.parts.map((text, part) => ({ text: { bn: text }, marks: part + 1 })),
    };
  });
}

// ---------- নিজে প্র্যাকটিস (XM-B15): নমুনা উত্তর আর ছোট প্রশ্ন ----------

/** CQ-র নমুনা উত্তর, ক্রমে প্রতিটি অংশের (mock: ছোট করে) */
const cqAnswers: Record<string, string[][]> = {
  physics: [
    ["সময়ের সাথে বেগের পরিবর্তনের হার ত্বরণ।", "বেগ না বদলালে বেগের পরিবর্তন শূন্য, তাই ত্বরণ শূন্য।", "a = (20 − 0) / 20 = 1 ms⁻²।", "প্রথম 20 s-এ 200 m, পরের 60 s-এ 1200 m; মোট 1400 m — লেখচিত্রের নিচের ক্ষেত্রফল।"],
    ["শুধু অভিকর্ষের টানে পড়া বস্তু।", "অভিকর্ষজ ত্বরণ g প্রতি সেকেন্ডে বেগ বাড়ায়।", "v = √(2gh) = √(2 × 9.8 × 20) ≈ 19.8 ms⁻¹।", "অর্ধেক উচ্চতায় গতিশক্তি = বিভবশক্তি = 490 J।"],
    ["সময়ের সাথে বেগ কমার হার মন্দন।", "জড়তার জন্য দেহের উপরের অংশ চলতে থাকে।", "a = (0 − 10) / 5 = −2 ms⁻², মন্দন 2 ms⁻²।", "s = 10 × 5 − ½ × 2 × 25 = 25 m; বেগ-সময় লেখচিত্রের ত্রিভুজের ক্ষেত্রফল।"],
    ["ভর ও বেগের গুণফল ভরবেগ।", "বাইরের বল না থাকলে মোট ভরবেগ বদলায় না।", "(2 × 6 + 3 × 2) / 5 = 3.6 ms⁻¹।", "আগে 42 J, পরে 32.4 J; গতিশক্তি সংরক্ষিত হয়নি (অস্থিতিস্থাপক)।"],
  ],
  math: [
    ["(x + 1/x)² − 2 = 7।", "(x + 1/x)³ − 3(x + 1/x) = 18।", "(x² + 1/x²)² − 2 = 47।", "x⁵ + 1/x⁵ = (x² + 1/x²)(x³ + 1/x³) − (x + 1/x) = 126 − 3 = 123।"],
    ["(a + b)² − 2ab = 25।", "(a + b)² − 4ab = 1।", "(a + b)³ − 3ab(a + b) = 91।", "a = 4, b = 3 (বা উল্টো); a⁴ − b⁴ = 175।"],
    ["P(1) = 1 − 6 + 11 − 6 = 0।", "P(a) = 0 হলে (x − a), P(x)-এর উৎপাদক।", "(x − 1)(x − 2)(x − 3)।", "মূল 1, 2, 3; যোগফল 6, গুণফল 6।"],
    ["পরিসীমা = 2(দৈর্ঘ্য + প্রস্থ)।", "2(x + 4 + x) = 40।", "প্রস্থ 8 m, দৈর্ঘ্য 12 m; ক্ষেত্রফল 96 m²।", "কর্ণ = √(144 + 64) ≈ 14.4 m > 12 m।"],
  ],
};

/** CQ-র নমুনা উত্তর (প্রশ্নের ক্রমে, প্রতিটিতে ক–ঘ) */
export function getMockCqSampleAnswers(exam: ExamRef): LocalizedText[][] {
  const pool = cqAnswers[exam.subjectId] ?? (exam.subjectId.includes("math") ? cqAnswers.math : cqAnswers.physics);
  return Array.from({ length: exam.setup.cqCount }, (_, index) => pool[index % pool.length].map((text) => ({ bn: text })));
}

type ShortItem = { text: string; answer: string };

const shortPools: Record<string, ShortItem[]> = {
  physics: [
    { text: "দূরত্ব ও সরণের মধ্যে একটি পার্থক্য লেখো।", answer: "দূরত্ব স্কেলার, সরণ ভেক্টর রাশি।" },
    { text: "নিউটনের গতির প্রথম সূত্র লেখো।", answer: "বাইরের বল না থাকলে স্থির বস্তু স্থির, গতিশীল বস্তু সমবেগে চলতে থাকে।" },
    { text: "ক্ষমতার SI একক কী?", answer: "ওয়াট (W)।" },
    { text: "ঘর্ষণ কেন উপকারী, একটি উদাহরণ দাও।", answer: "ঘর্ষণের জন্যই আমরা পিছলে না পড়ে হাঁটতে পারি।" },
    { text: "জড়তা কাকে বলে?", answer: "বস্তু যে অবস্থায় আছে সে অবস্থায় থাকতে চাওয়ার প্রবণতা।" },
    { text: "1 kWh কত জুল?", answer: "3.6 × 10⁶ J।" },
  ],
  math: [
    { text: "মূলদ সংখ্যা কাকে বলে?", answer: "p/q আকারে লেখা যায় (q ≠ 0) এমন সংখ্যা।" },
    { text: "(a − b)²-এর বিস্তৃতি লেখো।", answer: "a² − 2ab + b²।" },
    { text: "log₂ 8-এর মান কত?", answer: "3।" },
    { text: "x² − 5x + 6-এর উৎপাদক লেখো।", answer: "(x − 2)(x − 3)।" },
    { text: "বৃত্তের ক্ষেত্রফলের সূত্র লেখো।", answer: "πr²।" },
    { text: "√2 মূলদ না অমূলদ?", answer: "অমূলদ।" },
  ],
};

/** ছোট প্রশ্ন (সংক্ষিপ্ত, জ্ঞানমূলক, অনুধাবনমূলক, গাণিতিক) নমুনা উত্তরসহ; `offset` ধরনভেদে আলাদা প্রশ্ন দিতে */
export function getMockShortQuestions(subjectId: string, count: number, offset: number): { text: LocalizedText; answer: LocalizedText }[] {
  const pool = shortPools[subjectId] ?? (subjectId.includes("math") ? shortPools.math : shortPools.physics);
  return Array.from({ length: count }, (_, index) => {
    const item = pool[(index + offset) % pool.length];
    return { text: { bn: item.text }, answer: { bn: item.answer } };
  });
}
