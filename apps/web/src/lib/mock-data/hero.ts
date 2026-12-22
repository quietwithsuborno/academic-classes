// Mock hero-র লেখা: Admin panel আর API আসা পর্যন্ত (D-61)।
// লেখা বদলাতে শুধু এই file-এর মান বদলালেই হবে; component বদলাতে হবে না।

import type { HeroContent } from "@/lib/types";

const mockHeroContent: HeroContent = {
  eyebrow: { bn: "এসএসসি ও এইচএসসি", en: "SSC & HSC" },
  title: {
    bn: "ঘরে বসেই প্রস্তুতি নাও সেরা মেন্টরদের সাথে",
    en: "Prepare from home with the best mentors",
  },
  // শিরোনামের ভেতরে হুবহু থাকতে হবে, তবেই pink হবে
  highlight: { bn: "সেরা মেন্টরদের", en: "the best mentors" },
  subtitle: {
    bn: "ভিডিও লেকচার, পরীক্ষা আর নোট, সব এক জায়গায়।",
    en: "Video lectures, exams and notes, all in one place.",
  },
};

// Backend এলে এখানে API call বসবে; component একই থাকবে (D-16)।
export function getMockHeroContent(): HeroContent {
  return mockHeroContent;
}
