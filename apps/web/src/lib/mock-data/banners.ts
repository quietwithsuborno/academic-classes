// Mock banner: Admin panel আর API আসা পর্যন্ত।
// ছবিগুলো public/mock/banners/-এ রাখা নকল ছবি (1600×900)।

import { routes } from "@/config/site";
import type { Banner } from "@/lib/types";

const mockBanners: Banner[] = [
  {
    id: "banner_1",
    imageUrl: "/mock/banners/banner-1.jpg",
    alt: "এসএসসি ২০২৭ ব্যাচে ভর্তি চলছে",
    href: routes.courses,
  },
  {
    id: "banner_2",
    imageUrl: "/mock/banners/banner-2.jpg",
    alt: "এইচএসসি পদার্থবিজ্ঞান ফুল কোর্স",
    href: routes.courses,
  },
  {
    id: "banner_3",
    imageUrl: "/mock/banners/banner-3.jpg",
    alt: "ফ্রি ক্লাস: গণিতের ভিত্তি",
    href: null,
  },
];

// Backend এলে এখানে API call বসবে; component একই থাকবে (D-16)।
export function getMockBanners(): Banner[] {
  return mockBanners;
}

// ---------- Course list (P-02)-এর banner (L-B09, L-B12) ----------
// Home-এর banner থেকে আলাদা তালিকা; অনুপাত 16:7, প্রস্তাবিত মাপ 1600×700।
// ছবিগুলো public/mock/course-banners/-এ নকল।
const mockCourseListBanners: Banner[] = [
  {
    id: "course_banner_1",
    imageUrl: "/mock/course-banners/course-banner-1.jpg",
    alt: "এসএসসি ২০২৭ ব্যাচে ভর্তি চলছে",
    href: null,
  },
  {
    id: "course_banner_2",
    imageUrl: "/mock/course-banners/course-banner-2.jpg",
    alt: "এইচএসসি পদার্থবিজ্ঞান ফুল কোর্স",
    href: routes.courseDetail("hsc-physics-1st-paper"),
  },
  {
    id: "course_banner_3",
    imageUrl: "/mock/course-banners/course-banner-3.jpg",
    alt: "ফ্রি কোর্সে আজই শুরু করো",
    href: null,
  },
];

export function getMockCourseListBanners(): Banner[] {
  return mockCourseListBanners;
}
