// Mock course details (P-03): Admin panel আর API আসা পর্যন্ত।
// তিনটা course-এর পুরো নমুনা: পেইড লাইভ (এসএসসি পদার্থ, এইচএসসি পদার্থ ১ম),
// ফ্রি (গণিতের ভিত্তি)। বাকি course-এর জন্য সাধারণ নমুনা তৈরি হয়, যাতে সব card-এর
// "বিস্তারিত দেখুন" কাজ করে। বর্ণনা ও তালিকার লেখা কাল্পনিক।

import { getMockCourses } from "@/lib/mock-data/courses";
import { dayKey } from "@/lib/schedule-format";
import { getYouTubeId } from "@/lib/youtube";
import type {
  Course,
  CourseChapter,
  CourseDetail,
  CourseLayout,
  CourseLecture,
  CourseReview,
  CourseRoutine,
  FaqItem,
  LocalizedText,
  RoutineItem,
} from "@/lib/types";

/**
 * নমুনা ভিডিও (overview আর ফ্রি লেকচার): Blender Foundation-এর "Big Buck Bunny" (CC-BY), YouTube-এ
 * Blender-এর নিজের channel। আসল link Admin দেবেন।
 */
const SAMPLE_VIDEO_URL = "https://www.youtube.com/watch?v=YE7VzlLtp-4";

/** লেকচার লেখার ছোট সাহায্যকারী (শুধু mock) */
function lecture(
  id: string,
  title: LocalizedText,
  durationMinutes: number | null,
  options: Partial<Pick<CourseLecture, "partCount" | "hasPracticeExam" | "isFree" | "topics">> = {}
): CourseLecture {
  return {
    id,
    title,
    durationMinutes,
    partCount: options.partCount ?? 1,
    hasPracticeExam: options.hasPracticeExam ?? false,
    isFree: options.isFree ?? false,
    topics: options.topics ?? [],
  };
}

/** নমুনা রিভিউ (কাল্পনিক নাম; শিক্ষার্থীর নিজের ভাষায়, D-40) */
const sampleReviews: CourseReview[] = [
  { id: "r1", studentName: "তাসনিম আক্তার", avatarUrl: null, gradeSlug: "ssc", createdAt: "2026-11-30T10:00:00+06:00", rating: 5, text: "প্রতিটা অধ্যায়ের শুরুতে মূল ধারণাটা এত সহজ করে বোঝানো হয়েছে যে আগে যেসব অঙ্ক ভয় লাগত, এখন নিজেই করতে পারি। প্র্যাকটিস এক্সামগুলো খুব কাজের, কোথায় ভুল হচ্ছে সাথে সাথে বোঝা যায়। লেকচার শিটগুলোও পরীক্ষার আগে রিভিশনে অনেক সাহায্য করেছে।" },
  { id: "r2", studentName: "রাকিব হাসান", avatarUrl: null, gradeSlug: "ssc", createdAt: "2026-11-24T18:30:00+06:00", rating: 5, text: "রেকর্ডেড ক্লাস হওয়ায় নিজের সময়মতো দেখতে পারি, কঠিন জায়গাগুলো কয়েকবার দেখেছি।" },
  { id: "r3", studentName: "Farhan Kabir", avatarUrl: null, gradeSlug: "ssc", createdAt: "2026-11-10T09:15:00+06:00", rating: 4, text: "Very clear explanations, especially the chapter on motion. I wish there were a few more practice questions in the later chapters, but overall it was worth it." },
  { id: "r4", studentName: "মিম চৌধুরী", avatarUrl: null, gradeSlug: null, createdAt: "2026-10-28T20:00:00+06:00", rating: 5, text: "বোর্ড প্রশ্নের সমাধানগুলো সবচেয়ে ভালো লেগেছে।" },
  { id: "r5", studentName: "সাকিব আল মামুন", avatarUrl: null, gradeSlug: "ssc", createdAt: "2026-09-15T14:00:00+06:00", rating: 3, text: "ক্লাস ভালো, তবে কিছু ভিডিওর শব্দ একটু কম ছিল।" },
  { id: "r6", studentName: "নাফিসা ইসলাম", avatarUrl: null, gradeSlug: "ssc", createdAt: "2026-06-02T11:00:00+06:00", rating: 5, text: "পুরো কোর্স শেষ করে টেস্ট পরীক্ষায় পদার্থে এ+ পেয়েছি।" },
];

const sscPhysicsChapters: CourseChapter[] = [
  {
    id: "ssc-phy-c1",
    title: { bn: "ভৌত রাশি ও পরিমাপ", en: "Physical Quantities and Measurement" },
    lectures: [
      lecture("ssc-phy-l1", { bn: "পদার্থবিজ্ঞানের পরিচয়", en: "Introduction to Physics" }, 42, {
        isFree: true,
        topics: [
          { bn: "পদার্থবিজ্ঞান কী ও কেন পড়ব", en: "What physics is and why we study it" },
          { bn: "মৌলিক ও লব্ধ রাশি", en: "Fundamental and derived quantities" },
          { bn: "এককের আন্তর্জাতিক পদ্ধতি (SI)", en: "The International System of Units (SI)" },
        ],
      }),
      lecture("ssc-phy-l2", { bn: "পরিমাপের যন্ত্র", en: "Measuring Instruments" }, 55, {
        isFree: true,
        hasPracticeExam: true,
        topics: [
          { bn: "স্লাইড ক্যালিপার্স", en: "Slide callipers" },
          { bn: "স্ক্রু গজ", en: "Screw gauge" },
        ],
      }),
      lecture("ssc-phy-l3", { bn: "পরিমাপের ত্রুটি", en: "Errors in Measurement" }, 80, {
        partCount: 2,
        hasPracticeExam: true,
      }),
      lecture("ssc-phy-l4", { bn: "অধ্যায়ের বোর্ড প্রশ্ন সমাধান", en: "Solving Board Questions" }, 65, { hasPracticeExam: true }),
    ],
  },
  {
    id: "ssc-phy-c2",
    title: { bn: "গতি", en: "Motion" },
    lectures: [
      lecture("ssc-phy-l5", { bn: "স্থিতি ও গতি", en: "Rest and Motion" }, 48, {
        hasPracticeExam: true,
        topics: [
          { bn: "প্রসঙ্গ কাঠামো", en: "Frame of reference" },
          { bn: "গতির প্রকারভেদ", en: "Types of motion" },
        ],
      }),
      lecture("ssc-phy-l6", { bn: "দ্রুতি, বেগ ও ত্বরণ", en: "Speed, Velocity and Acceleration" }, 70, {
        hasPracticeExam: true,
      }),
      lecture("ssc-phy-l7", { bn: "গতির সমীকরণ", en: "Equations of Motion" }, 95, {
        partCount: 2,
        hasPracticeExam: true,
      }),
      lecture("ssc-phy-l8", { bn: "পড়ন্ত বস্তু", en: "Falling Bodies" }, 50),
    ],
  },
  {
    id: "ssc-phy-c3",
    title: { bn: "বল", en: "Force" },
    lectures: [
      lecture("ssc-phy-l9", { bn: "নিউটনের গতিসূত্র", en: "Newton's Laws of Motion" }, 75, {
        hasPracticeExam: true,
      }),
      lecture("ssc-phy-l10", { bn: "ভরবেগ ও সংঘর্ষ", en: "Momentum and Collisions" }, 60),
      lecture("ssc-phy-l11", { bn: "ঘর্ষণ", en: "Friction" }, 45),
    ],
  },
  {
    id: "ssc-phy-c4",
    title: { bn: "কাজ, ক্ষমতা ও শক্তি", en: "Work, Power and Energy" },
    lectures: [
      lecture("ssc-phy-l12", { bn: "কাজ ও শক্তি", en: "Work and Energy" }, 70),
      lecture("ssc-phy-l13", { bn: "ক্ষমতা ও কর্মদক্ষতা", en: "Power and Efficiency" }, 55, {
        hasPracticeExam: true,
      }),
      lecture("ssc-phy-l14", { bn: "শক্তির রূপান্তর", en: "Transformation of Energy" }, null),
    ],
  },
];

const hscPhysicsChapters: CourseChapter[] = [
  {
    id: "hsc-phy1-c1",
    title: { bn: "ভেক্টর", en: "Vectors" },
    lectures: [
      lecture("hsc-phy1-l1", { bn: "ভেক্টরের ধারণা ও যোগ", en: "Vectors and Vector Addition" }, 90, { isFree: true }),
      lecture("hsc-phy1-l2", { bn: "ডট ও ক্রস গুণন", en: "Dot and Cross Products" }, 100, {
        partCount: 2,
        hasPracticeExam: true,
      }),
      lecture("hsc-phy1-l3", { bn: "ভেক্টর ক্যালকুলাস", en: "Vector Calculus" }, 85),
    ],
  },
  {
    id: "hsc-phy1-c2",
    title: { bn: "নিউটনিয়ান বলবিদ্যা", en: "Newtonian Mechanics" },
    lectures: [
      lecture("hsc-phy1-l4", { bn: "বল ও ভরবেগের সংরক্ষণ", en: "Force and Conservation of Momentum" }, 95),
      lecture("hsc-phy1-l5", { bn: "ঘূর্ণন গতি", en: "Rotational Motion" }, 110, { hasPracticeExam: true }),
    ],
  },
];

const mathFoundationChapters: CourseChapter[] = [
  {
    id: "ssc-mf-c1",
    title: { bn: "সংখ্যা ও ভগ্নাংশ", en: "Numbers and Fractions" },
    lectures: [
      lecture("ssc-mf-l1", { bn: "ভগ্নাংশের ধারণা", en: "Understanding Fractions" }, 25, { isFree: true }),
      lecture("ssc-mf-l2", { bn: "দশমিক ও শতকরা", en: "Decimals and Percentages" }, 30, { isFree: true }),
    ],
  },
  {
    id: "ssc-mf-c2",
    title: { bn: "বীজগণিতের ভিত্তি", en: "Foundations of Algebra" },
    lectures: [
      lecture("ssc-mf-l3", { bn: "বীজগণিতের সূত্র", en: "Algebraic Formulas" }, 35, {
        isFree: true,
        hasPracticeExam: true,
      }),
      lecture("ssc-mf-l4", { bn: "সরল সমীকরণ", en: "Linear Equations" }, 28, { isFree: true }),
    ],
  },
];

/**
 * Course-এর নমুনা প্রশ্নোত্তর (P3-6)। প্রশ্নগুলো wireframe থেকে; উত্তর কাল্পনিক — আসল লেখা Admin
 * course ধরে দেবেন। লাইভ/রেকর্ডেড আর ফ্রি/পেইড অনুযায়ী উত্তর একটু আলাদা।
 */
function sampleCourseFaqs(slug: string, kind: { live: boolean; free: boolean }): FaqItem[] {
  return [
    {
      id: `${slug}-faq-audience`,
      question: { bn: "এই কোর্সটি কাদের জন্য?", en: "Who is this course for?" },
      answer: {
        bn: "যারা এই শ্রেণির সিলেবাস শুরু থেকে গুছিয়ে পড়তে চায়, আর বোর্ড পরীক্ষার প্রশ্নের ধরন হাতে-কলমে শিখতে চায়, তাদের জন্য।",
        en: "For students who want to study this grade's syllabus in an organised way from the start and practise board-exam style questions.",
      },
      sortOrder: 1,
    },
    {
      id: `${slug}-faq-classes`,
      question: { bn: "ক্লাসগুলো কীভাবে হবে?", en: "How will the classes work?" },
      answer: kind.live
        ? {
            bn: "রুটিন অনুযায়ী নির্দিষ্ট সময়ে লাইভ ক্লাস হবে, ক্লাসে সরাসরি প্রশ্ন করা যাবে। প্রতিটা ক্লাসের রেকর্ডিং পরে কোর্সের ভেতরে পাওয়া যাবে।",
            en: "Live classes run at fixed times on the routine, and you can ask questions during class. Every class recording stays available inside the course.",
          }
        : {
            bn: "সব ক্লাস রেকর্ডেড ভিডিও। রুটিনে দেওয়া তারিখে নতুন লেকচার প্রকাশ হয়, তারপর নিজের সময়মতো যতবার খুশি দেখা যাবে।",
            en: "All classes are recorded videos. New lectures are released on the routine dates, then you can watch them as often as you like.",
          },
      sortOrder: 2,
    },
    {
      id: `${slug}-faq-free-video`,
      question: { bn: "ফ্রি ভিডিও কীভাবে দেখব?", en: "How do I watch the free videos?" },
      answer: kind.free
        ? {
            bn: "এই কোর্সের সব ভিডিও ফ্রি। লগইন করে \"ফ্রি এনরোল করো\" চাপলেই সিলেবাসের যেকোনো লেকচার দেখা যাবে।",
            en: "Every video in this course is free. Log in and tap \"Enroll for free\" to watch any lecture in the syllabus.",
          }
        : {
            bn: "সিলেবাসে \"ফ্রি ভিডিও\" লেখা লেকচারগুলো কেনার আগেই দেখা যায়। শুধু লগইন করে লেকচারের পাশের \"ফ্রি দেখো\" চাপুন।",
            en: "Lectures marked \"Free video\" in the syllabus can be watched before buying. Just log in and tap \"Watch free\" next to the lecture.",
          },
      sortOrder: 3,
    },
  ];
}

const detailedCourses: Record<string, Omit<CourseDetail, "courseSlug">> = {
  "ssc-physics-full-course": {
    description: {
      bn: "এসএসসি পদার্থবিজ্ঞানের পুরো সিলেবাস এক কোর্সে। প্রতিটা অধ্যায় শুরু হয় মূল ধারণা দিয়ে, তারপর বোর্ড প্রশ্নের সৃজনশীল আর বহুনির্বাচনি সমাধান। প্রতিটা লেকচারের পর ছোট প্র্যাকটিস এক্সাম, যাতে নিজেই বুঝতে পারো কোথায় দুর্বলতা। যারা অঙ্ক দেখে ভয় পায়, তাদের জন্য সূত্র মুখস্থ না করে বুঝে ব্যবহারের কৌশল আলাদা করে দেখানো হয়েছে। ক্লাস হয় লাইভে, আর প্রতিটা ক্লাসের রেকর্ডিং পরে যতবার খুশি দেখা যাবে।",
      en: "The complete SSC Physics syllabus in one course. Every chapter starts with the core idea, then moves to board-style creative and multiple-choice solutions. A short practice exam follows each lecture so you can find your weak spots yourself. For students who fear the maths, there are separate sessions on understanding formulas instead of memorising them. Classes are live, and you can watch every recording as often as you like.",
    },
    bannerUrl: "/mock/courses/physics.jpg",
    overviewVideoUrl: SAMPLE_VIDEO_URL,
    deliveryType: "live",
    layout: 4,
    features: [
      { bn: "লাইভ ক্লাস ও রেকর্ডিং", en: "Live classes and recordings" },
      { bn: "১৪টি প্র্যাকটিস এক্সাম", en: "14 practice exams" },
      { bn: "লাইভ এক্সাম ও লিডারবোর্ড", en: "Live exams and leaderboard" },
      { bn: "প্রতিটা অধ্যায়ের লেকচার শিট (PDF)", en: "Lecture sheet for every chapter (PDF)" },
    ],
    reviewCount: 320,
    chapters: sscPhysicsChapters,
    mentorSlugs: ["tanvir-hasan", "nusrat-jahan", "ariful-islam", "sadia-rahman", "mahmudul-karim"],
    ratingBreakdown: { 5: 230, 4: 58, 3: 19, 2: 7, 1: 6 },
    reviews: sampleReviews,
    faqs: sampleCourseFaqs("ssc-physics-full-course", { live: true, free: false }),
  },
  "hsc-physics-1st-paper": {
    description: {
      bn: "এইচএসসি পদার্থবিজ্ঞান ১ম পত্রের লাইভ ক্লাস, রুটিন ধরে সপ্তাহে তিন দিন। ক্লাসে সরাসরি প্রশ্ন করা যায়, আর প্রতিটা ক্লাসের রেকর্ডিং পরে দেখা যায়। প্রতি দুই অধ্যায় শেষে লাইভ পরীক্ষা আর লিডারবোর্ড, যাতে সারা দেশের শিক্ষার্থীদের মধ্যে নিজের অবস্থান বোঝা যায়। ভেক্টর, গতিবিদ্যা, নিউটনিয়ান বলবিদ্যা থেকে শুরু করে তাপগতিবিদ্যা পর্যন্ত সব অধ্যায়।",
      en: "Live HSC Physics 1st Paper classes, three days a week on a fixed routine. You can ask questions during class, and every class recording stays available. A live exam and leaderboard after every two chapters shows where you stand among students across the country. Covers every chapter from vectors and kinematics to thermodynamics.",
    },
    bannerUrl: "/mock/courses/physics.jpg",
    overviewVideoUrl: SAMPLE_VIDEO_URL,
    deliveryType: "live",
    layout: 4,
    features: [
      { bn: "সপ্তাহে ৩টি লাইভ ক্লাস", en: "3 live classes a week" },
      { bn: "প্রতিটা ক্লাসের রেকর্ডিং", en: "Recording of every class" },
      { bn: "লাইভ এক্সাম ও লিডারবোর্ড", en: "Live exams and leaderboard" },
    ],
    reviewCount: 145,
    chapters: hscPhysicsChapters,
    mentorSlugs: ["tanvir-hasan", "ariful-islam", "mahmudul-karim"],
    ratingBreakdown: { 5: 98, 4: 30, 3: 10, 2: 4, 1: 3 },
    reviews: sampleReviews.slice(1, 4),
    faqs: sampleCourseFaqs("hsc-physics-1st-paper", { live: true, free: false }),
  },
  "ssc-math-foundation": {
    description: {
      bn: "নবম-দশম শ্রেণির গণিতের ভিত্তি মজবুত করার ফ্রি কোর্স। ভগ্নাংশ, বীজগণিতের সূত্র, সমীকরণ আর জ্যামিতির মূল ধারণাগুলো ছোট ছোট ভিডিওতে। যারা আগের ক্লাসের গণিতে পিছিয়ে আছ, তাদের জন্য শুরু করার ভালো জায়গা।",
      en: "A free course to strengthen the foundation of Class 9–10 maths. Fractions, algebraic formulas, equations and the core ideas of geometry in short videos. A good place to start if you are behind on earlier maths.",
    },
    bannerUrl: "/mock/courses/math.jpg",
    // Overview ভিডিও নেই: ব্যানারে play icon না থাকার নমুনা (C-B12)
    overviewVideoUrl: null,
    deliveryType: "recorded",
    layout: 1,
    features: [
      { bn: "২০টি ভিডিও লেকচার", en: "20 video lectures" },
      { bn: "প্রতিটা অধ্যায়ের শেষে কুইজ", en: "A quiz at the end of every chapter" },
    ],
    reviewCount: 0,
    chapters: mathFoundationChapters,
    mentorSlugs: ["nusrat-jahan", "sadia-rahman"],
    // রিভিউ নেই: রিভিউ tab-এর খালি অবস্থা দেখার নমুনা (কেনার card-এ রেটিংও লুকায়)
    ratingBreakdown: { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 },
    reviews: [],
    // প্রশ্নোত্তর নেই: "সাধারণ জিজ্ঞাসা" section-ই না থাকার নমুনা (C-B09)
    faqs: [],
  },
};

/** ছোট করে অধ্যায় লেখা: লেকচারের নাম [bn, en]; শেষ লেকচারে প্র্যাকটিস, তৃতীয়টা দুই অংশে */
function chapter(idPrefix: string, number: number, firstLecture: number, title: LocalizedText, lectures: [string, string][], subjectId: string, freeCount = 0): CourseChapter {
  return {
    id: `${idPrefix}-c${number}`,
    subjectId,
    title,
    lectures: lectures.map(([bn, en], index) =>
      lecture(`${idPrefix}-l${firstLecture + index}`, { bn, en }, 24 + index * 6, {
        hasPracticeExam: index !== 1,
        partCount: index === 2 ? 2 : 1,
        isFree: index < freeCount,
      })
    ),
  };
}

const MATH = "ssc-general-math";
const COMBO = "ssc-science-combo";

/** বিষয়, তারপর দুটো করে অধ্যায় */
const comboChapters: [string, [string, string], [string, string]][] = [
  ["physics", ["গতি", "Motion"], ["বল", "Force"]],
  ["chemistry", ["পদার্থের গঠন", "Structure of Matter"], ["পর্যায় সারণি", "The Periodic Table"]],
  ["biology", ["জীবকোষ ও টিস্যু", "Cells and Tissues"], ["কোষ বিভাজন", "Cell Division"]],
  ["higher-math", ["সেট ও ফাংশন", "Sets and Functions"], ["বীজগাণিতিক রাশি", "Algebraic Expressions"]],
  ["math", ["বাস্তব সংখ্যা", "Real Numbers"], ["সূচক ও লগারিদম", "Exponents and Logarithms"]],
  ["bangla", ["গদ্য", "Prose"], ["কবিতা", "Poetry"]],
  ["english", ["Grammar", "Grammar"], ["Writing", "Writing"]],
  ["ict", ["তথ্য ও যোগাযোগ প্রযুক্তি", "Information Technology"], ["কম্পিউটারের নিরাপত্তা", "Computer Security"]],
];

const chaptersBySlug: Record<string, CourseChapter[]> = {
  // তারিখ ধরে খোলা কোর্স (Layout-3), দুই বিষয়
  [MATH]: [
    chapter(MATH, 1, 1, { bn: "বাস্তব সংখ্যা", en: "Real Numbers" }, [["সংখ্যার শ্রেণিবিভাগ", "Types of Numbers"], ["মূলদ ও অমূলদ সংখ্যা", "Rational and Irrational Numbers"], ["আবৃত্ত দশমিক", "Recurring Decimals"]], "math", 2),
    chapter(MATH, 2, 4, { bn: "বীজগাণিতিক রাশি", en: "Algebraic Expressions" }, [["বর্গ ও ঘনের সূত্র", "Square and Cube Formulas"], ["উৎপাদকে বিশ্লেষণ", "Factorisation"], ["ভাগশেষ উপপাদ্য", "Remainder Theorem"]], "math"),
    chapter(MATH, 3, 7, { bn: "সূচক ও লগারিদম", en: "Exponents and Logarithms" }, [["সূচকের নিয়ম", "Laws of Exponents"], ["লগারিদমের ধারণা", "Understanding Logarithms"], ["লগারিদমের অঙ্ক", "Logarithm Problems"]], "math"),
    chapter(MATH, 4, 10, { bn: "সসীম ধারা", en: "Finite Series" }, [["সমান্তর ধারা", "Arithmetic Series"], ["গুণোত্তর ধারা", "Geometric Series"], ["ধারার অঙ্ক", "Series Problems"]], "math"),
    chapter(MATH, 5, 13, { bn: "সেট ও ফাংশন", en: "Sets and Functions" }, [["সেটের ধারণা", "Understanding Sets"], ["ফাংশন", "Functions"]], "higher-math"),
    chapter(MATH, 6, 15, { bn: "ত্রিকোণমিতি", en: "Trigonometry" }, [["কোণের পরিমাপ", "Measuring Angles"], ["ত্রিকোণমিতিক অনুপাত", "Trigonometric Ratios"]], "higher-math"),
  ],
  // ক্রম ধরে খোলা কোর্স (Layout-2), আট বিষয়
  [COMBO]: comboChapters.flatMap(([subject, ...titles], subjectIndex) =>
    titles.map(([bn, en], index) =>
      chapter(`combo-${subject}`, index + 1, index * 3 + 1, { bn, en }, [[`${bn}: মূল ধারণা`, `${en}: Core Ideas`], [`${bn}: উদাহরণ`, `${en}: Examples`], [`${bn}: বোর্ড প্রশ্ন`, `${en}: Board Questions`]], `combo-${subject}`, subjectIndex + index === 0 ? 2 : 0)
    )
  ),
};

const layoutBySlug: Record<string, CourseLayout> = { [MATH]: 3, [COMBO]: 2 };

/** বাকি course-এর জন্য সাধারণ নমুনা (শুধু mock; আসল data Admin দেবেন) */
/**
 * নমুনা কোর্সের মেন্টর: কোর্সের নামের বিষয় ধরে সেই বিষয়ের দুজন (P-12-এ "যে কোর্সগুলোতে পড়ান" যাতে বিষয়
 * মিলে দেখায়)। বিষয়ের মেন্টর না থাকলে (বাংলা, ICT, হিসাববিজ্ঞান) মেন্টর tab নেই (C-B15)।
 */
const mentorsBySubject: [keyword: string, slugs: string[]][] = [
  ["physics", ["tanvir-hasan", "farhana-akter"]],
  ["chemistry", ["ariful-islam", "rakib-hossain"]],
  ["math", ["nusrat-jahan", "tasnim-ahmed"]],
  ["biology", ["sadia-rahman", "imran-kabir"]],
  ["english", ["mahmudul-karim", "nabila-chowdhury"]],
];
function genericMentorSlugs(slug: string): string[] {
  return mentorsBySubject.find(([keyword]) => slug.includes(keyword))?.[1] ?? [];
}

function buildGenericDetail(course: Course): Omit<CourseDetail, "courseSlug"> {
  const title = course.title;
  const bnCount = new Intl.NumberFormat("bn-BD").format(course.lectureCount);
  return {
    description: {
      bn: `${title.bn} কোর্সে পুরো সিলেবাস ধাপে ধাপে পড়ানো হয়েছে। প্রতিটা অধ্যায়ে মূল ধারণা, উদাহরণ আর বোর্ড প্রশ্নের সমাধান। প্রতিটা লেকচারের পর প্র্যাকটিস এক্সাম দিয়ে নিজের প্রস্তুতি যাচাই করা যায়। ক্লাসগুলো রেকর্ডেড, তাই নিজের সময়মতো দেখা যাবে।`,
      en: `${title.en ?? title.bn} covers the full syllabus step by step. Every chapter has the core ideas, examples and solutions to board questions. A practice exam after each lecture lets you check your preparation. Classes are recorded, so you can watch them in your own time.`,
    },
    bannerUrl: course.imageUrl,
    overviewVideoUrl: SAMPLE_VIDEO_URL,
    deliveryType: "recorded",
    layout: layoutBySlug[course.slug] ?? 1,
    features: [
      { bn: `${bnCount}টি ভিডিও লেকচার`, en: `${course.lectureCount} video lectures` },
      { bn: "প্র্যাকটিস এক্সাম", en: "Practice exams" },
      { bn: "লাইভ এক্সাম ও লিডারবোর্ড", en: "Live exams and leaderboard" },
    ],
    reviewCount: 100,
    mentorSlugs: genericMentorSlugs(course.slug),
    ratingBreakdown: { 5: 70, 4: 20, 3: 6, 2: 2, 1: 2 },
    reviews: sampleReviews.slice(0, 4),
    faqs: sampleCourseFaqs(course.slug, { live: false, free: course.price === 0 }),
    // সাধারণ mock কোর্সে একটাই অধ্যায় ("অনুশীলন" আর "বোর্ড প্রশ্ন সমাধান" অধ্যায় বাদ, developer 12 Dec, D-197)
    chapters: chaptersBySlug[course.slug] ?? [{ bn: "মূল ধারণা", en: "Core Concepts" }].map((title, chapterIndex) => ({
      id: `${course.slug}-c${chapterIndex + 1}`,
      title,
      lectures: [1, 2, 3].map((part) => {
        const number = chapterIndex * 3 + part;
        return lecture(
          `${course.slug}-l${number}`,
          { bn: `${title.bn}: পর্ব ${new Intl.NumberFormat("bn-BD").format(part)}`, en: `${title.en}: Part ${part}` },
          40 + part * 5,
          // ফ্রি course-এ সব, পেইড-এ প্রথম দুটো ফ্রি
          { isFree: course.price === 0 || number <= 2, hasPracticeExam: part === 3 }
        );
      }),
    })),
  };
}

/** আজ থেকে `offset` দিন পরে, বাংলাদেশের সময়ে `time`-এ (mock রুটিন আজকের দিন ধরে তৈরি) */
function at(offset: number, time: string) {
  return new Date(`${dayKey(Date.now() + offset * 86_400_000)}T${time}:00+06:00`).toISOString();
}

/** এসএসসি পদার্থের ক্লাস আজ থেকে কয় দিন পরে, কখন — Student-এর রুটিনের (`routine.ts`) সাথে মেলানো */
const physicsClassTimes: Record<string, [offset: number, clock: string]> = {
  "ssc-phy-l1": [-20, "19:00"],
  "ssc-phy-l2": [-17, "19:00"],
  "ssc-phy-l3": [-14, "19:00"],
  "ssc-phy-l4": [-6, "19:00"],
  "ssc-phy-l5": [-5, "19:00"],
  "ssc-phy-l6": [-4, "19:00"],
  "ssc-phy-l8": [1, "21:00"],
  "ssc-phy-l9": [3, "19:00"],
  "ssc-phy-l10": [4, "19:00"],
  "ssc-phy-l11": [5, "19:00"],
  "ssc-phy-l12": [6, "19:00"],
  "ssc-phy-l13": [8, "19:00"],
  "ssc-phy-l14": [10, "19:00"],
};

/**
 * প্রতিটা লেকচার কবে প্রকাশ হয় (Layout-3) বা ক্লাস কবে (Layout-4): বিষয়ের ভেতরে দুই দিন পর পর, প্রথম কয়েকটা আগেই
 * হয়ে গেছে। P-03-এর রুটিন আর D-09 দুটোই এখান থেকে। শুধু `await connection()`-এর পরে (D-96)।
 */
export function getMockLectureTimes(detail: CourseDetail): Map<string, string> {
  const released = detail.courseSlug === MATH ? 8 : 3;
  const clock = detail.layout === 4 ? "21:00" : "18:00";
  return new Map(
    detail.chapters.flatMap((chapter, chapterIndex) => {
      const before = detail.chapters
        .slice(0, chapterIndex)
        .filter((item) => item.subjectId === chapter.subjectId)
        .reduce((sum, item) => sum + item.lectures.length, 0);
      return chapter.lectures.map((lecture, index): [string, string] => {
        // এই ক্লাসটা সবসময় এখন চলছে (রুটিনের `live_class_now`)
        if (lecture.id === "ssc-phy-l7") return [lecture.id, new Date(Date.now() - 5 * 60_000).toISOString()];
        const time = physicsClassTimes[lecture.id] ?? [(before + index - released) * 2 + 1, clock];
        return [lecture.id, at(...time)];
      });
    })
  );
}

/** সিলেবাস থেকে রুটিন (D-95): লেকচার প্রকাশ বা লাইভ ক্লাসের তারিখ। আসল তারিখ Admin দেবেন। */
function buildLectureRoutine(detail: CourseDetail, kind: RoutineItem["kind"]): CourseRoutine | null {
  const times = getMockLectureTimes(detail);
  if (times.size === 0) return null;
  return {
    updatedAt: at(-10, "10:00"),
    pdfUrl: null,
    items: detail.chapters
      .flatMap((chapter) => chapter.lectures)
      .map((lecture) => ({
        id: `release-${lecture.id}`,
        startsAt: times.get(lecture.id) ?? "",
        title: lecture.title,
        kind,
      }))
      .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt)),
  };
}

/**
 * এইচএসসি পদার্থ ১ম পত্রের (লাইভ) নমুনা রুটিন, আজকের দিন ধরে তৈরি (যেদিনই দেখা হোক, কিছু আগের আর
 * কিছু সামনের ক্লাস থাকে)। আসল রুটিন Admin দেবেন।
 */
function buildMockRoutine(): CourseRoutine {
  const item = (id: string, offset: number, time: string, title: LocalizedText, kind: RoutineItem["kind"] = "live-class"): RoutineItem => ({
    id,
    startsAt: at(offset, time),
    title,
    kind,
  });
  return {
    updatedAt: at(-1, "21:30"),
    pdfUrl: "/mock/routines/hsc-physics-1st-paper.pdf",
    items: [
      item("rt1", -5, "19:00", { bn: "ভেক্টর · ভেক্টরের যোগ", en: "Vectors · Vector addition" }),
      item("rt2", -3, "19:00", { bn: "ভেক্টর · ডট ও ক্রস গুণন", en: "Vectors · Dot and cross products" }),
      item("rt3", -3, "21:00", { bn: "ভেক্টর অধ্যায় পরীক্ষা", en: "Vectors chapter exam" }, "live-exam"),
      item("rt4", 0, "19:00", { bn: "নিউটনিয়ান বলবিদ্যা · বল ও ভরবেগ", en: "Newtonian mechanics · Force and momentum" }),
      item("rt5", 2, "19:00", { bn: "নিউটনিয়ান বলবিদ্যা · ঘূর্ণন গতি", en: "Newtonian mechanics · Rotational motion" }),
      item("rt6", 2, "21:00", { bn: "নিউটনিয়ান বলবিদ্যা অধ্যায় পরীক্ষা", en: "Newtonian mechanics chapter exam" }, "live-exam"),
      item("rt7", 4, "19:00", { bn: "কাজ, শক্তি ও ক্ষমতা · কাজ", en: "Work, energy and power · Work" }),
      item("rt8", 7, "19:00", { bn: "কাজ, শক্তি ও ক্ষমতা · শক্তির সংরক্ষণ", en: "Work, energy and power · Conservation of energy" }),
    ],
  };
}

/** Slug দিয়ে course আর তার বিস্তারিত; না পেলে null (page তখন 404 দেখায়) */
export function getMockCourseDetail(
  slug: string
): { course: Course; detail: CourseDetail } | null {
  const course = getMockCourses().find((item) => item.slug === slug);
  if (!course) return null;
  const extra = detailedCourses[slug] ?? buildGenericDetail(course);
  return { course, detail: { courseSlug: slug, ...extra } };
}

/** ফ্রি লেকচারের ভিডিওর ID (সবার একই নমুনা); অন্য লেকচারে null */
export function getMockLectureVideo(lectureId: string): string | null {
  const isFree = getMockCourses().some(({ slug }) =>
    getMockCourseDetail(slug)?.detail.chapters.some(({ lectures }) => lectures.some((item) => item.id === lectureId && item.isFree))
  );
  return isFree ? getYouTubeId(SAMPLE_VIDEO_URL) : null;
}

/**
 * "এই শ্রেণির আরো কোর্স" (P3-6): একই শ্রেণির অন্য course, এই course বাদে, তালিকার ক্রমে।
 * আসল API-তে আলাদা আসবে (যেমন `/courses/:slug/related`), তাই `CourseDetail`-এর বাইরে।
 */
export function getMockRelatedCourses(course: Course, limit: number): Course[] {
  return getMockCourses()
    .filter((item) => item.gradeSlug === course.gradeSlug && item.slug !== course.slug)
    .slice(0, limit);
}

/**
 * Course-এর রুটিন (আলাদা, D-96)। আজকের দিন ধরে তৈরি বলে এখনকার সময় পড়ে — তাই শুধু page-এর
 * `await connection()`-এর পরে ডাকতে হবে (নইলে Next.js-এর "Blocking Route … Date.now()")।
 * লাইভ: ক্লাস/পরীক্ষা; রেকর্ডেড: লেকচার প্রকাশের তারিখ (D-95)।
 */
export function getMockCourseRoutine(detail: CourseDetail): CourseRoutine | null {
  // ক্রম ধরে খোলা কোর্সে তারিখ নেই
  if (detail.layout === 2) return null;
  if (detail.courseSlug === "hsc-physics-1st-paper") return buildMockRoutine();
  return buildLectureRoutine(detail, detail.layout === 4 ? "live-class" : "lecture-release");
}
