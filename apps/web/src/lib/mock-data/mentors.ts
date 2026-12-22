// Mock মেন্টর: Admin panel আর API আসা পর্যন্ত। নাম কাল্পনিক; ছবি public/mock/mentors/-এ নকল
// (বাস্তব কোনো মানুষের ছবি না; ৫টা ছবি ঘুরে ঘুরে)। ১২ জন প্রকাশিত + ১ জন লুকানো, যাতে দেখা যায়:
// Home-এ প্রথম ৪ জন, P-04-এ প্রথম ৮ জন আর "আরো মেন্টর দেখুন (+৪)", লুকানো জন কোথাও নেই (P-12 "পাওয়া যায়নি")।
// P-12-এর পুরো তথ্য শুধু তানভীর ও নুসরাতের; শফিকুলের শুধু নাম-বিষয়-বিশ্ববিদ্যালয়, কোনো কোর্স নেই (MD-B08)।
// কে কোন কোর্সে পড়ান তা কোর্সের দিক থেকে (`CourseDetail.mentorSlugs`), কারণ মেন্টর Teacher account-এর সাথে
// যুক্ত ধরা হয়েছে (UI-24, অস্থায়ী)।

import type { LocalizedText, Mentor } from "@/lib/types";

const SAMPLE_INTRO_VIDEO = "https://www.youtube.com/watch?v=YE7VzlLtp-4";

const subjects = {
  physics: { bn: "পদার্থবিজ্ঞান", en: "Physics" },
  "higher-math": { bn: "উচ্চতর গণিত", en: "Higher Math" },
  chemistry: { bn: "রসায়ন", en: "Chemistry" },
  biology: { bn: "জীববিজ্ঞান", en: "Biology" },
  english: { bn: "ইংরেজি", en: "English" },
} satisfies Record<string, LocalizedText>;

type SubjectSlug = keyof typeof subjects;

function mentor(
  sortOrder: number,
  slug: string,
  name: LocalizedText,
  subjectSlug: SubjectSlug,
  university: LocalizedText,
  extra: Partial<Mentor> = {}
): Mentor {
  return {
    id: `mentor_${slug.split("-")[0]}`,
    slug,
    name,
    subject: subjects[subjectSlug],
    subjectSlug,
    university,
    photoUrl: `/mock/mentors/mentor-${((sortOrder - 1) % 5) + 1}.jpg`,
    sortOrder,
    ...extra,
  };
}

const mockMentors: Mentor[] = [
  mentor(1, "tanvir-hasan", { bn: "তানভীর হাসান", en: "Tanvir Hasan" }, "physics", { bn: "বুয়েট", en: "BUET" }, {
    bio: {
      bn: "আট বছর ধরে এসএসসি ও এইচএসসির পদার্থবিজ্ঞান পড়াচ্ছেন। কঠিন বিষয় দৈনন্দিন উদাহরণ দিয়ে সহজ করে বোঝান। প্রতিটি ক্লাসের শেষে প্রশ্নের উত্তর দেন, আর নিয়মিত পরীক্ষা নিয়ে কে কোথায় পিছিয়ে আছে দেখেন। তাঁর ক্লাসে সূত্র মুখস্থের চেয়ে কেন সূত্রটা এমন, সেটা বোঝানোয় জোর বেশি।",
      en: "Has taught SSC and HSC Physics for eight years. Makes hard topics simple with everyday examples. Answers questions at the end of every class and uses regular exams to see who is falling behind. His classes focus more on why a formula works than on memorising it.",
    },
    yearsExperience: 8,
    education: [
      { bn: "বিএসসি, তড়িৎ কৌশল, বুয়েট", en: "BSc, Electrical Engineering, BUET" },
      { bn: "এইচএসসি, নটর ডেম কলেজ", en: "HSC, Notre Dame College" },
    ],
    experience: [
      { bn: "৮ বছর পদার্থবিজ্ঞান পড়াচ্ছেন", en: "Teaching Physics for 8 years" },
      { bn: "৩টি পদার্থবিজ্ঞান বইয়ের লেখক", en: "Author of 3 Physics books" },
    ],
    introVideoUrl: SAMPLE_INTRO_VIDEO,
    facebookUrl: "https://www.facebook.com/",
    youtubeUrl: "https://www.youtube.com/",
  }),
  mentor(2, "nusrat-jahan", { bn: "নুসরাত জাহান", en: "Nusrat Jahan" }, "higher-math", { bn: "ঢাকা বিশ্ববিদ্যালয়", en: "University of Dhaka" }, {
    bio: {
      bn: "ছয় বছর ধরে উচ্চতর গণিত পড়াচ্ছেন। প্রতিটি অধ্যায় ধাপে ধাপে, বোর্ড প্রশ্ন ধরে।",
      en: "Has taught Higher Math for six years, chapter by chapter, using board questions.",
    },
    yearsExperience: 6,
    education: [{ bn: "এমএসসি, গণিত, ঢাকা বিশ্ববিদ্যালয়", en: "MSc, Mathematics, University of Dhaka" }],
    youtubeUrl: "https://www.youtube.com/",
  }),
  mentor(3, "ariful-islam", { bn: "আরিফুল ইসলাম", en: "Ariful Islam" }, "chemistry", { bn: "চট্টগ্রাম বিশ্ববিদ্যালয়", en: "University of Chittagong" }, { yearsExperience: 5 }),
  mentor(4, "sadia-rahman", { bn: "সাদিয়া রহমান", en: "Sadia Rahman" }, "biology", { bn: "রাজশাহী বিশ্ববিদ্যালয়", en: "University of Rajshahi" }),
  mentor(5, "mahmudul-karim", { bn: "মাহমুদুল করিম", en: "Mahmudul Karim" }, "english", { bn: "জাহাঙ্গীরনগর বিশ্ববিদ্যালয়", en: "Jahangirnagar University" }),
  mentor(6, "farhana-akter", { bn: "ফারহানা আক্তার", en: "Farhana Akter" }, "physics", { bn: "শাহজালাল বিজ্ঞান ও প্রযুক্তি বিশ্ববিদ্যালয়", en: "SUST" }),
  mentor(7, "rakib-hossain", { bn: "রাকিব হোসেন", en: "Rakib Hossain" }, "chemistry", { bn: "বুয়েট", en: "BUET" }),
  mentor(8, "tasnim-ahmed", { bn: "তাসনিম আহমেদ", en: "Tasnim Ahmed" }, "higher-math", { bn: "কুয়েট", en: "KUET" }),
  mentor(9, "imran-kabir", { bn: "ইমরান কবির", en: "Imran Kabir" }, "biology", { bn: "ঢাকা বিশ্ববিদ্যালয়", en: "University of Dhaka" }),
  mentor(10, "nabila-chowdhury", { bn: "নাবিলা চৌধুরী", en: "Nabila Chowdhury" }, "english", { bn: "ঢাকা বিশ্ববিদ্যালয়", en: "University of Dhaka" }),
  mentor(11, "shafiqul-alam", { bn: "শফিকুল আলম", en: "Shafiqul Alam" }, "physics", { bn: "রুয়েট", en: "RUET" }),
  mentor(12, "mehjabin-sultana", { bn: "মেহজাবিন সুলতানা", en: "Mehjabin Sultana" }, "chemistry", { bn: "জগন্নাথ বিশ্ববিদ্যালয়", en: "Jagannath University" }),
  // লুকানো (Admin hide করেছেন): তালিকায় নেই, সরাসরি URL-এ "পাওয়া যায়নি"
  mentor(13, "hidden-mentor", { bn: "লুকানো মেন্টর", en: "Hidden Mentor" }, "physics", { bn: "বুয়েট", en: "BUET" }, { hidden: true }),
];

/** প্রকাশিত মেন্টর, Admin-এর ক্রমে (Home, P-04, P-03) */
export function getMockMentors(): Mentor[] {
  return mockMentors.filter((item) => !item.hidden).sort((a, b) => a.sortOrder - b.sortOrder);
}

/** একজন প্রকাশিত মেন্টর; না থাকলে বা লুকানো হলে null (MD-B09) */
export function getMockMentor(slug: string): Mentor | null {
  return getMockMentors().find((item) => item.slug === slug) ?? null;
}
