// Site-এর সব setting এক জায়গায়: route, logo, link, খোলা প্রশ্নের অস্থায়ী মান।
// কোনো link বা নম্বর বদলাতে হলে শুধু এই file বদলালেই হবে।

import type { AuthStatus, LocalizedText, NavItem, PortalNavKey, QuestionKind, QuickAction, SiteDisplay } from "@/lib/types";

// ---------- Route (Screen Inventory-র ID সহ) ----------
// নিচের সব route-এর page বানানো আছে (mock data দিয়ে)।
export const routes = {
  home: "/", //                                  P-01
  courses: "/courses", //                        P-02
  courseDetail: (slug: string) => `/courses/${slug}`, // P-03
  mentors: "/mentors", //                        P-04
  mentorDetail: (slug: string) => `/mentors/${slug}`, // P-12
  ebooks: "/ebooks", //                          P-13 ই-বুক
  ebookReader: (slug: string) => `/ebooks/${slug}`, // P-13 ই-বুক পড়া
  cart: "/cart", //                              C-01
  checkout: "/checkout", //                      C-02 চেকআউট
  manualPayment: (orderId?: string) => `/checkout/manual${orderId ? `?order=${orderId}` : ""}`, // C-03; মেলেনি হলে একই অর্ডারে আবার তথ্য
  paymentResult: (orderId: string) => `/payment/${orderId}`, // C-04 পেমেন্টের ফল ও অবস্থা
  dashboard: "/dashboard", //                    D-01
  enrolledCourses: "/dashboard/courses", //      D-02
  courseLearn: (slug: string, subjectId?: string) =>
    `/dashboard/courses/${slug}${subjectId ? `?subject=${subjectId}` : ""}`, // D-09 কোর্সের ভেতরের page
  courseArchive: (slug: string, subjectId: string, chapterId?: string) =>
    `/dashboard/courses/${slug}?subject=${subjectId}&view=archive${chapterId ? `&chapter=${chapterId}#${chapterId}` : ""}`, // D-09-এর আর্কাইভ tab (D-243)
  courseSubjects: (slug: string) => `/dashboard/courses/${slug}/subjects`, // D-11 বিষয়ের তালিকা
  lecture: (slug: string, lectureId: string, startAt = 0) =>
    `/dashboard/courses/${slug}/lectures/${lectureId}${startAt > 0 ? `?t=${startAt}` : ""}`, // D-10 লেকচার দেখা
  lectureProgressApi: "/api/mock/lecture-progress", // D-10: দেখার অবস্থান save (mock; backend এলে API-র URL)
  liveClass: (slug: string, lectureId: string) => `/dashboard/courses/${slug}/live/${lectureId}`, // D-15 লাইভ ক্লাসের screen
  routine: "/dashboard/routine", //              D-03
  exams: "/dashboard/exams", //                  D-04
  practiceExams: "/dashboard/exams?tab=practice", // D-04-এর প্র্যাকটিস tab (D-B22)
  liveExams: "/dashboard/exams?tab=live", //     D-04-এর লাইভ tab ("পরীক্ষা দাও", D-B06)
  takeExam: (examId: string) => `/dashboard/exams/${examId}`, // D-08 পরীক্ষা দেওয়া
  takePractice: (practiceId: string) => `/dashboard/exams/practice/${practiceId}`, // D-08, প্র্যাকটিস
  newPractice: (query: string) => `/dashboard/exams/practice/new?${query}`, // D-08, নিজে বাছা প্র্যাকটিস
  practiceSolution: (practiceId: string) => `/dashboard/exams/practice/${practiceId}/solution`, // D-08 প্র্যাকটিসের সমাধান (XM-7)
  homework: "/dashboard/homework", //            D-05
  homeworkScript: (id: string) => `/dashboard/homework/${id}/script`, // D-16 দাগানো খাতা
  results: "/dashboard/results", //              D-06
  marksheet: (examId: string) => `/dashboard/results/${examId}`, // D-06 মার্কশিট
  solution: (examId: string) => `/dashboard/results/${examId}/solution`, // D-08 সমাধান (RS-B07, XM-B16)
  answerScript: (examId: string) => `/dashboard/results/${examId}/script`, // D-16 দাগানো খাতা
  submittedScript: (examId: string) => `/dashboard/exams/${examId}/script`, // জমা দেওয়া CQ খাতা, দাগ ছাড়া (D-205)
  leaderboard: "/dashboard/leaderboard", //      D-07
  progress: "/dashboard/progress", //            D-18 আমার অগ্রগতি
  mistakes: "/dashboard/mistakes", //            D-19 ভুলের খাতা
  examMistakes: (examId: string) => `/dashboard/mistakes?exam=${examId}`, // D-19, শুধু এই পরীক্ষার ভুল
  examLeaderboard: (examId: string) => `/dashboard/leaderboard?exam=${examId}`, // D-07, সেই পরীক্ষা বাছাই করা
  // নোটিশ এখন নোটিফিকেশনের ভেতরে (spec 11 Dec): "সব নোটিশ" = নোটিফিকেশনের তালিকা, একটা নোটিশ = তার পুরো পাতা
  notices: "/dashboard/notifications", //        D-13
  notice: (id: string) => `/dashboard/notifications/${id}`, // D-13-এর ভেতরে নোটিশের পুরো পাতা (আগের D-14)
  notifications: "/dashboard/notifications", //  D-13 ঘণ্টার তালিকা (D-B14)
  profile: "/dashboard/profile", //              D-12 আমার প্রোফাইল (student, portal-এর ভেতরে)
  accountProfile: "/profile", //                 D-12, কোর্স না কেনা user (public header-footer, PF-B09)
  payments: "/payments", //                      C-04 আমার পেমেন্ট (কোর্স না থাকা user-ও দেখে, তাই public, D-178)
  privacyPolicy: "/privacy-policy", //           নীতিমালা (footer)
  refundPolicy: "/refund-policy", //             নীতিমালা (footer)
  terms: "/terms", //                            নীতিমালা (footer)
  contact: "/contact", //                        P-17 যোগাযোগ
  faq: "/#faq-heading", //                       Home-এর সাধারণ জিজ্ঞাসা
  // Admin (staff): API ছাড়া খোলে না
  staffCourses: "/staff/courses", //             G-22 কোর্সের তালিকা
  staffCourse: (id: string) => `/staff/courses/${id}`, // G-23 একটা কোর্স (`?part=`)
  staffCoursePreview: (id: string) => `/staff/course-preview/${id}`, // G-23 "যেমন দেখাবে"
  staffGrades: "/staff/grades", //               G-08 শ্রেণি ও বিষয়
  staffMentors: "/staff/mentors", //             G-24 মেন্টরের তালিকা
  staffMentor: (id: string) => `/staff/mentors/${id}`, // G-24 একজন মেন্টর
  staffSite: "/staff/site", //                   G-25 সাইটের লেখা (`?tab=`)
  staffPayments: "/staff/payments", //           G-26 যাচাই করতে হবে
  staffPaymentsDone: "/staff/payments/done", //  G-27 পেমেন্ট হয়ে গেছে
  staffStudents: "/staff/students", //           G-31 সব শিক্ষার্থী
  staffStudent: (id: string) => `/staff/students/${id}`, // G-32 একজন শিক্ষার্থী
  staffMembers: "/staff/members", //             G-28 সব staff
  staffMember: (id: string) => `/staff/members/${id}`, // G-29 একজন staff
  staffHistory: "/staff/members/history", //     G-30 ইতিহাস
  // প্রশ্নব্যাংক (staff; Q-01–Q-08)
  questionBank: "/staff/question-bank", //       Q-01 ড্যাশবোর্ড
  qbQuestions: "/staff/question-bank/questions", // Q-02 সব প্রশ্ন
  qbOrder: "/staff/question-bank/questions/order", // Q-02 টপিকের ভেতরে প্রশ্নের ক্রম (?topic=)
  qbWrite: "/staff/question-bank/write", //      Q-03 হাতে লিখুন
  qbApprovals: "/staff/question-bank/approvals", // Q-04 অনুমোদন
  qbApprovalBatch: "/staff/question-bank/approvals/batch", // Q-04 AI ব্যাচ (`?id=`)
  qbReports: "/staff/question-bank/reports", //  Q-05 শিক্ষার্থীদের বলা ভুল প্রশ্ন
  qbAiImport: "/staff/question-bank/ai-import", // Q-06 AI দিয়ে প্রশ্ন যোগ (`?via=pdf|scan`, কাজ `?job=`, স্টুডিও `&view=studio`)
  qbAiUsage: "/staff/question-bank/ai-import/usage", // Q-06 AI-এর ব্যবহার (Super Admin)
  qbExcel: "/staff/question-bank/ai-import/excel", // Q-06 Excel থেকে যোগ (AI ছাড়া)
  qbPapers: "/staff/question-bank/papers", //    Q-07 প্রশ্নপত্র
  qbTopics: "/staff/question-bank/topics", //    Q-08 অধ্যায়, টপিক ও প্রশ্নের ধরন
} as const;

// ---------- Brand ও যোগাযোগ ----------
export const siteConfig = {
  name: "Academic Classes",
  logo: {
    light: "/brand/logo-light.png", // light mode: কালো লেখা
    dark: "/brand/logo-dark.png", //   dark mode: সাদা লেখা
    white: "/brand/logo-white.png", // রঙিন পটভূমির জন্য
    width: 600,
    height: 219,
  },
  contact: {
    // TODO: client-এর আসল WhatsApp নম্বর (দেশের code সহ, + ছাড়া)
    whatsappNumber: "8801000000000",
    // TODO: footer-এর যোগাযোগের সব তথ্য client দেবেন (নিচের সবই placeholder)
    /** দেখানোর রূপ */
    phoneDisplay: "+880 1000-000000",
    /** tel: link-এর জন্য, ফাঁকা বা dash ছাড়া */
    phoneHref: "tel:+8801000000000",
    email: "info@example.com",
    address: {
      bn: "[প্রতিষ্ঠানের ঠিকানা]",
      en: "[Organization address]",
    } satisfies LocalizedText,
    tradeLicenseNumber: "[নম্বর]",
  },
  externalLinks: {
    // TODO: client-এর বই ও স্টেশনারির website-এর URL
    booksAndStationery: "#",
  },
} as const;

export function whatsappUrl(number: string = siteConfig.contact.whatsappNumber) {
  return `https://wa.me/${number}`;
}

/** সোশ্যাল মিডিয়ার icon (`layout/social-icon`) */
export type SocialKey = "facebook" | "youtube" | "whatsapp";

// © সালের জন্য। Render-এর সময় new Date() পড়লে cacheComponents চালু থাকায় Next.js
// "current time" নিয়ে আপত্তি করতে পারে, তাই এখানে লেখা; বছর বদলালে এক জায়গায় বদল (D-48)।
export const COPYRIGHT_YEAR = 2026;

// ---------- Header menu (Client, 15 Nov: শুধু কোর্সসমূহ ও মেন্টর) ----------
export const mainNav: NavItem[] = [
  { labelKey: "courses", href: routes.courses },
  { labelKey: "mentors", href: routes.mentors },
];

// ---------- খোলা প্রশ্নের অস্থায়ী মান (D-06) ----------
export const openQuestionConfig = {
  /** D-08: CQ থাকলে শেষ কত মিনিটে "খাতার ছবি তোলা শুরু করো" (XM-B07, spec-এ [১০]) */
  examCqPhotoWarningMinutes: 10,
  // UI-20: "এক্সাম ও লিডারবোর্ড" কোথায় যাবে এখনো ঠিক হয়নি
  examLeaderboardHref: "#",
  // OI-01: কেনার পরে কতদিন দেখা যাবে, যেমন { bn: "পরীক্ষা পর্যন্ত দেখা যাবে" }। Client না জানানো পর্যন্ত null, তখন লেখা নেই (D-291)
  courseAccessNote: null as LocalizedText | null,
  // P-03 (spec 3.4): ম্যানুয়াল পেমেন্ট কত ঘণ্টায় যাচাই হয় — client জানাবেন
  paymentReviewHours: 24,
  // P-03-এর "পেমেন্টের অবস্থা দেখো" কোথায় যাবে — C-04 আমার পেমেন্ট (D-178)
  paymentStatusHref: routes.payments,
  // UI-69: হোমওয়ার্কে কয়টা file আর প্রতিটা কত MB পর্যন্ত
  homeworkMaxFiles: 20,
  homeworkMaxFileMb: 20,
  // D-08 XM-B06: পরীক্ষার CQ খাতায় সর্বোচ্চ কয়টি পাতা/file, প্রতিটি কত MB (spec-এ নেই)
  examScriptMaxPages: 20,
  examScriptMaxFileMb: 10,
  // UI-84: ম্যানুয়াল পেমেন্ট কোন নম্বরে, কোন app-এ, Send Money না Payment — client জানাবেন (Admin panel থেকে বদলাবে)
  manualPaymentNumber: "01700000000",
  manualPaymentApps: "bKash / Nagad",
  // P-17: অফিসের সময়, ইমেইলের উত্তর কত ঘণ্টায়, ম্যাপের link — client জানাবেন
  contactOfficeHours: { bn: "সকাল ১০টা – রাত ৮টা", en: "10 AM – 8 PM" } satisfies LocalizedText as LocalizedText,
  contactReplyHours: 24,
  // Google Map-এর embed URL (client ঠিকানা দিলে); null হলে ম্যাপের জায়গায় ঠিকানাসহ সাধারণ box
  mapEmbedUrl: null as string | null,
  // P-13: প্রথমে কয়টা ই-বুক, বাকি "আরো ই-বুক দেখুন"-এ
  ebooksInitialCount: 8,
  /** D-16: পুরোনো খাতা কত বছর রাখা হয় (CR-03 hold; spec-এর অস্থায়ী [১ বছর]) */
  scriptKeepYears: 1,
  /** D-16: desktop-এ বড় করার ধাপ (%) */
  scriptZoomSteps: [100, 125, 150, 200, 300],
  /** D-17: কয়টা লেকচার শেষ করলে রিভিউ দেওয়া যায় (RV-B02 প্রস্তাব [৩]; কোর্সে কম থাকলে সবগুলো) */
  reviewMinLectures: 3,
  /** D-17: রিভিউয়ের লেখা সর্বোচ্চ কয় অক্ষর (RV-B03) */
  reviewMaxLength: 500,
} as const;

// ---------- Mobile-এর ভাসমান ৩টি button (Spec 2.4) ----------
// Visitor-এর ৩য় button (কার্ট) পরে Admin বদলাতে পারবেন (CR-05)।
export const quickActions: Record<AuthStatus, QuickAction[]> = {
  visitor: [
    { key: "login", href: null, emphasis: "primary", opensLogin: true }, // A-03 popup
    { key: "courses", href: routes.courses, emphasis: "outline" },
    // login ছাড়া cart → popup (DEC-01), login-এর পর cart-এ (A-B03)
    { key: "cart", href: null, emphasis: "outline", opensLogin: true, afterLoginHref: routes.cart },
  ],
  // UI-16 খোলা (login করা কিন্তু কোর্স নেই — কোন button): অস্থায়ীভাবে কোর্সসমূহ আর কার্ট (D-115)
  user: [
    { key: "courses", href: routes.courses, emphasis: "primary" },
    { key: "cart", href: routes.cart, emphasis: "outline" },
  ],
  student: [
    { key: "dashboard", href: routes.dashboard, emphasis: "primary" },
    { key: "enrolledCourses", href: routes.enrolledCourses, emphasis: "outline" },
    { key: "examLeaderboard", href: openQuestionConfig.examLeaderboardHref, emphasis: "outline" },
  ],
};

// ---------- "যা দেখাবে" (G-25, D-291) ----------
/** Admin-এর কোনো সুইচ বদলানো না থাকলে, API ছাড়া (demo), আর API থেকে আনা না গেলে। Page-এ পড়ার পথ `getDisplay()`। */
export const displayDefaults: SiteDisplay = {
  everyPage: {
    showMentorsLink: true,
    showBooksLink: true,
    showEbooksLink: true,
    showWhatsappButton: true,
    showBottomBar: true,
    showFooterIntro: true,
    showLanguageSwitch: true,
    showThemeSwitch: true,
  },
  home: {
    showBanners: true,
    showHeroTexts: true,
    showGradeDescriptions: true,
    showStudentCount: true,
    showCourseCount: true,
    showMentorCount: true,
    showLectureCount: true,
    showMentors: true,
    showReviews: true,
    showReviewPhotos: true,
    showFaqs: true,
  },
  courseList: {
    showGradeTag: true,
    showPriceBadge: true,
    showLectureCount: true,
    showRating: true,
    showEnrolledCount: true,
    showDeliveryType: false,
    showBanners: true,
    showResultCount: true,
    showShareButton: true,
  },
  course: {
    showGradeTag: true,
    showPriceBadge: true,
    showRating: true,
    showEnrolledCount: true,
    showFeatures: true,
    showLectureCount: true,
    showLectureMinutes: true,
    showLectureTopics: true,
    showMentors: true,
    showRoutine: true,
    showRoutinePdf: true,
    showFaqs: true,
    showBuyingVideo: true,
    showMoreCourses: true,
  },
  mentor: {
    showUniversity: true,
    showYearsOfTeaching: true,
    showCourseCount: true,
    showBio: true,
    showIntroVideo: true,
    showEducation: true,
    showExperience: true,
    showSocialLinks: true,
    showCourses: true,
    showMoreMentors: true,
    showSubjectFilter: true,
  },
  contact: { showForm: true, showMap: true, showOfficeHours: true },
};

// ---------- Course details (P-03) ----------
export const courseDetailSettings = {
  /** মেন্টর আর রিভিউ tab-এ শুরুতে কয়টা (C-B15, C-B18); বাকিরা "সব দেখুন (+N)"-এ */
  mentorPreview: { mobile: 2, desktop: 4 },
  reviewPreview: { mobile: 2, desktop: 2 },
  /** "এই শ্রেণির আরো কোর্স"-এ কয়টা card (wireframe: desktop-এ ৪, mobile-এ পাশে scroll) */
  relatedCourseLimit: 4,
  /**
   * "কীভাবে কিনবেন? ভিডিও দেখো"-র ভিডিও (সব পেইড course-এ একই; Admin দেবেন, spec 3.3)। null হলে link নেই।
   * TODO: আসল YouTube link। এখন নমুনা: Blender-এর "Big Buck Bunny" (CC-BY)।
   */
  howToBuyVideoUrl: "https://www.youtube.com/watch?v=YE7VzlLtp-4" as string | null,
};

// ---------- Student portal (D-01, D-02) ----------
/** D-18 আমার অগ্রগতি (D-241): অধ্যায়ের তালিকা স্থির, বাকি admin-এর */
export const progressSettings = {
  enabled: true,
  /** "সবচেয়ে ভালো" আর "আরো পড়া দরকার" দুই card */
  showHighlights: true,
  /** নম্বরের গ্রাফ */
  showTrend: true,
  /** গ্রাফে সবার গড় */
  showClassAverage: true,
  /** "এই অধ্যায়টা আবার দেখো" */
  showWatchAgain: true,
  /** "প্র্যাকটিস করো", ১০টা MCQ */
  showPractice: true,
  practiceCount: 10,
  /** এর কম % হলে "দুর্বল", এই বা বেশি হলে "ভালো" (প্রস্তাব) */
  weakBelow: 60,
  strongFrom: 80,
} as const;

/** D-19 ভুলের খাতা (D-242): প্রশ্ন আর আবার উত্তর দেওয়া স্থির */
export const mistakesSettings = {
  enabled: true,
  /** বিষয়ের filter button */
  showSubjectFilter: true,
  /** "অধ্যায় ১–২ MCQ পরীক্ষা" — প্রশ্নটা কোথা থেকে */
  showSource: true,
  /** সঠিক উত্তরের পরে ব্যাখ্যা */
  showExplanation: true,
  /** "উত্তর দেখো" */
  allowReveal: true,
} as const;

/** প্রশ্নে ভুল থাকলে student জানাতে পারে (FR-QB-19, D-237): সমাধান আর ভুলের খাতায় */
export const questionReportSettings = {
  enabled: true,
  noteMaxLength: 300,
} as const;

/** D-06 মার্কশিট (D-238): নম্বর, সঠিক/ভুলের টেবিল স্থির */
export const marksheetSettings = {
  /** নম্বরের গোল চাকা */
  showScoreRing: true,
  /** সঠিক/ভুল/উত্তর দাওনি-র রঙিন দাগ */
  showAnswerBar: true,
  /** "সবার গড়"-এর সাথে তুলনা */
  showClassAverage: true,
  /** "ভুল ২টা আবার করো" */
  showRetryMistakes: true,
} as const;

/** D-07 লিডারবোর্ড (D-239) */
export const leaderboardSettings = {
  /** অন্যদের পুরো নাম; বন্ধ থাকলে "রা. হাসান"। শিক্ষার্থীরা বেশিরভাগ অপ্রাপ্তবয়স্ক, তাই শুরুতে বন্ধ (D-293) */
  showFullNames: false,
  /** সেরা ৩ জনের মঞ্চ */
  showPodium: true,
  /** "২৫তম হতে আর ৪ নম্বর" */
  showNextStep: true,
} as const;

/** D-03 রুটিন (D-240): সপ্তাহের ৭ দিনের সারি */
export const routineSettings = {
  showWeekStrip: true,
} as const;

// Desktop sidebar-এর ক্রম (D-B02); mobile-এর নিচের tab bar আর "আরো" sheet এখান থেকেই বাছাই করে (D-B15)।
// "আমার অগ্রগতি" আর "ভুলের খাতা" admin বন্ধ রাখতে পারেন (D-204): তখন menu-তেও নেই, page-ও 404।
export const portalNav: { key: PortalNavKey; href: string }[] = [
  { key: "dashboard", href: routes.dashboard },
  { key: "courses", href: routes.enrolledCourses },
  { key: "routine", href: routes.routine },
  { key: "exams", href: routes.exams },
  { key: "homework", href: routes.homework },
  { key: "results", href: routes.results },
  ...(progressSettings.enabled ? [{ key: "progress" as const, href: routes.progress }] : []),
  ...(mistakesSettings.enabled ? [{ key: "mistakes" as const, href: routes.mistakes }] : []),
  { key: "leaderboard", href: routes.leaderboard },
];
/** যে page-এর তথ্য API-তে আছে; বাকিগুলো যার যার API এলে এখানে যোগ, ততদিন শুধু demo-তে */
export const portalKeysWithApi: PortalNavKey[] = ["dashboard", "courses"];
/** Mobile tab bar-এর মাঝের তিনটা (হোম আর "আরো"-র মাঝে); বাকিগুলো "আরো" sheet-এ (D-B15)। হোমওয়ার্কের জায়গায় "তোমার কোর্স" (D-236) */
export const portalTabKeys: PortalNavKey[] = ["courses", "routine", "exams"];
export const portalMoreKeys: PortalNavKey[] = ["homework", "results", "progress", "mistakes", "leaderboard"];

// Spec-এর সংখ্যাগুলো এক জায়গায়; পরে Admin বদলাতে চাইলে এখান থেকে।
export const dashboardSettings = {
  /** "আজকের কাজ" (D-240) */
  showTodayTasks: true,
  /** নোটিশ box-এ সবচেয়ে নতুন কয়টা (D-B18) */
  noticeLimit: 3,
  /** D-13: নোটিফিকেশনের page-এ প্রথমে কয়টা, "আরো দেখো" চাপলে আরো কয়টা */
  notificationPageSize: 10,
  /** D-13: ঘণ্টার ছোট তালিকায় সব না-পড়া, তারপর শেষের কয়টা পড়া; মোট সর্বোচ্চ কয়টা */
  bellReadCount: 2,
  bellMaxItems: 6,
  /** "আসন্ন ক্লাস ও পরীক্ষা"-য় সবচেয়ে কাছের কয়টা (D-B23) */
  upcomingLimit: 2,
  /** "চালিয়ে যাও"-তে প্রথম কয়টা কোর্স, বেশি হলে "সব কোর্স দেখো →" (D-B04) */
  continueLimit: 3,
  /** "সাম্প্রতিক কার্যক্রম"-এ সর্বশেষ কয়টা (D-B10) */
  activityLimit: 5,
  /** আমার কোর্স-এর "এই শ্রেণির আরো কোর্স"-এ কয়টা (MC-B08: desktop-এ ৪টি এক সারিতে) */
  moreCoursesLimit: 4,
} as const;

// D-04 ও D-05: শুরুতে কয়টা দেখায়, আর "আরো দেখো" চাপলে আরো কয়টা
export const examSettings = {
  /** আসন্ন tab: কয় দিনের পরীক্ষা (EX-B04) */
  upcomingDays: 3,
  /** দেওয়া প্র্যাকটিস আর নিজে করা প্র্যাকটিস (EX-B05) */
  practiceRows: 2,
} as const;

// D-08 পরীক্ষা দেওয়ার "শুরুর আগে" page (XM-B02)। এখানে নেই মানে বন্ধ করা যায় না (D-292): সময়সীমা, প্রশ্ন, নম্বর, সময়,
// ভুলে কত কাটা, নিয়ম। না জেনে পরীক্ষায় বসলে অন্যায় হয়।
export const examStartSettings = {
  /** "● লাইভ" আর MCQ / CQ tag */
  showTags: true,
  /** বিষয় · কোর্সের নাম */
  showSubject: true,
} as const;

// D-08 পরীক্ষা চলার সময় (D-204): প্রশ্ন, option, "পরে দেখব", প্রশ্নের তালিকা, সময়, "উত্তর সেভ হয়েছে" (D-292), "জমা দাও" স্থির।
export const examTakeSettings = {
  /** প্রতিটি প্রশ্নের পাশে "[১] নম্বর" */
  showQuestionMarks: true,
} as const;

/** D-08 জমার পরের page (XM-B12, B13): "জমা হয়েছে", সময় আর ফেরার পথ স্থির; বাকি admin-এর (D-204) */
export const examSubmittedSettings = {
  /** MCQ-এর নম্বর সাথে সাথে */
  showScore: true,
  /** সঠিক/ভুল/উত্তর দাওনি */
  showBreakdown: true,
  /** CQ-র নম্বর কত দিনে */
  showCqDays: true,
  /** "সমাধান … পরে দেখা যাবে" / "notification পাবে" */
  showResultNote: true,
} as const;

// D-08 সমাধান (XM-B16)। প্রশ্ন, সঠিক উত্তর, নিজের উত্তর স্থির।
export const solutionSettings = {
  /** উপরে "১৭/২৫ পেয়েছ" */
  showScore: true,
  /** সব/সঠিক/ভুল/উত্তর দাওনি */
  showFilter: true,
  /** প্রশ্নের উপরের চিহ্নে "+১" / "−০.২৫" */
  showMarks: true,
  /** শিক্ষকের লেখা ব্যাখ্যা */
  showExplanation: true,
} as const;

// D-08 প্র্যাকটিসের ফল (XM-B14) আর নিজে প্র্যাকটিস (XM-B15)। নম্বর, "আবার দাও", ফেরা স্থির।
export const practiceResultSettings = {
  /** "নতুন সর্বোচ্চ! আগের সর্বোচ্চ ছিল …" */
  showBestCompare: true,
  /** সঠিক/ভুল/উত্তর দাওনি */
  showBreakdown: true,
  /** "সমাধান দেখো" (সাথে সাথে খোলে) */
  showSolution: true,
  /** নিজে প্র্যাকটিসে "নমুনা উত্তর দেখো" */
  showSampleAnswers: true,
  /** প্রশ্নের উপরে "সময়ের বাধা নেই…" / "খাতায় লিখে নিজে মিলিয়ে নাও…" */
  showNotice: true,
} as const;

// D-04 "নিজে প্র্যাকটিস করো" (D-207): প্রশ্নের ধরনের "কয়টি" ঘরের বাঁয়ে তিনটা সাজেশন। Admin বদলাতে/বন্ধ করতে পারবেন।
export const selfPracticeSettings = {
  showCountSuggestions: true,
  countSuggestions: {
    creative: [3, 5, 7],
    mcq: [20, 25, 30],
    short: [7, 10, 15],
    knowledge: [5, 10, 15],
    comprehension: [5, 8, 10],
    math: [3, 5, 7],
  },
} as const satisfies { showCountSuggestions: boolean; countSuggestions: Record<QuestionKind, readonly number[]> };
export const HOMEWORK_PAGE_SIZE = 3;

// Home-এ কোর্সসমূহ section-এ কয়টা card (Spec 2.3): mobile-এ ২, desktop-এ ৪
export const HOME_COURSE_LIMIT = 4;

// P-02 Course list: প্রথমে কয়টা, আর "আরো কোর্স দেখাও" চাপলে আরো কয়টা (L-B05, প্রস্তাব, UI-36)
export const COURSE_LIST_PAGE_SIZE = 12;

// Home-এ "আমাদের মেন্টর" section-এ কয়টা card (Spec 2.3 #8): mobile ও desktop দুটোতেই ৪
export const HOME_MENTOR_LIMIT = 4;

// P-04 মেন্টর তালিকা: প্রথমে কয়জন, বাকিরা "আরো মেন্টর দেখুন"-এ একসাথে (ML-B04, প্রস্তাব)
export const MENTOR_LIST_PAGE_SIZE = 8;
// P-12-এর নিচে "আরো মেন্টর" (MD-B07)
export const MORE_MENTORS_LIMIT = 4;

// Home-এ "শিক্ষার্থীরা যা বলছে" section-এ কয়টা: desktop-এ ৩টা পাশাপাশি, mobile-এ একই ৩টা পাশে টানা সারিতে (D-42)
export const HOME_TESTIMONIAL_LIMIT = 3;

// D-15 লাইভ ক্লাস (spec-এর [ ] মান, প্রস্তাব): ক্লাসের কত মিনিট আগে ঢোকা যায় (LC-B03), চ্যাটে কত অক্ষর আর
// কত সেকেন্ড পরপর একটা মেসেজ (LC-B10)
/** আর্কাইভ, মানে আগের বছরের ক্লাস (D-243): অধ্যায় আর ক্লাসের নাম স্থির, বাকি admin-এর */
export const archiveSettings = {
  /** পুরো আর্কাইভ */
  enabled: true,
  /** কোন সালের ক্লাস */
  showYear: true,
  /** নতুন কোর্সের শুরু না হওয়া অধ্যায়ের নিচে "আগের বছরের ক্লাস দেখো" */
  showChapterLink: true,
  /** আর্কাইভের ক্লাসে মন্তব্য (পুরোনো ক্লাসে শিক্ষক উত্তর দেবেন কিনা ঠিক নেই, তাই শুরুতে বন্ধ) */
  showComments: false,
} as const;

/** D-10 লেকচার দেখা: যা না থাকলেও page চলে, admin চাইলে বন্ধ (D-204) */
export const lectureSettings = {
  /** উপরের বারে কোর্সের অগ্রগতি ("১২/৩৪ শেষ") */
  showCourseProgress: true,
  /** অধ্যায়ের তালিকায় লেকচারের নিচের লেখা (মিনিট, প্র্যাকটিস নম্বর, কবে খুলবে) */
  showLectureMeta: true,
  /** পাঁচ button-এর ডানের ছোট বিবরণ ("PDF · ২৪ পাতা", প্রশ্ন, শেষ সময়) */
  showFileMeta: true,
  /** PDF preview-তে ডাউনলোড button */
  allowFileDownload: true,
  /** দেখার অবস্থান কত সেকেন্ড পরপর save (থামালে বা page ছাড়লেও হয়) */
  saveEverySeconds: 10,
  /** "আমার নোট": ভিডিওর মুহূর্ত ধরে নিজের নোট (D-240) */
  showNotes: true,
  noteMaxLength: 300,
  /** মন্তব্যের পুরো অংশ */
  showComments: true,
  /** মন্তব্যের নিচে "উত্তর দাও" */
  allowReplies: true,
  /** একটা মন্তব্যে সর্বোচ্চ অক্ষর (প্রস্তাব, রিভিউয়ের সমান) */
  commentMaxLength: 500,
  /** শুরুতে আর "আরো মন্তব্য দেখো"-তে কয়টা করে */
  commentsPerStep: 3,
  /** মন্তব্যের পাশে like/dislike */
  showReactions: true,
} as const;

export const liveClassConfig = {
  earlyEntryMinutes: 15,
  chatMaxLength: 300,
  chatGapSeconds: 3,
} as const;

// Q-01 Super Admin-এর ড্যাশবোর্ড (spec ৩.২, D-204): শিরোনাম আর মূল বোতাম স্থির; প্রতিটা card admin চাইলে বন্ধ করবেন।
// Backend এলে admin panel-এর settings API থেকে আসবে।
export const qbOverviewSettings = {
  /** সংখ্যার ৪টা card */
  showPending: true,
  showReports: true,
  showApproved: true,
  showAddedThisMonth: true,
  /** AI সাবস্ক্রিপশনের meter */
  showAiUsage: true,
  /** প্রশ্নপত্র ও পরীক্ষা */
  showPapers: true,
  /** বিষয় ধরে প্রশ্ন (bar) */
  showBySubject: true,
  /** কম প্রশ্ন আছে এমন অধ্যায় */
  showLowChapters: true,
  /** নতুন প্রশ্ন যোগ হয়েছে (কে কয়টা) */
  showContributors: true,
  /** কীভাবে যোগ হলো */
  showSources: true,
  /** কম প্রশ্ন ধরা হবে এর নিচে হলে */
  lowChapterLimit: 25,
  /** AI ব্যবহারের এই % পার হলে Super Admin-কে notification (meter-এ দাগ) */
  aiWarnPercent: 80,
} as const;

// Q-03 হাতে লিখুন (spec §৫, D-204): প্রশ্ন, উত্তর, ধরন, "কোথায় থাকবে" আর মূল বোতাম স্থির; সাহায্যের লেখা admin চাইলে বন্ধ।
export const qbWriteSettings = {
  /** শিরোনামের নিচে "প্রতিটা ঘরে সমীকরণ, গ্রাফ, ছবি বসানো যায়" */
  showHint: true,
  /** "আরও ধরন" মেনুতে প্রতিটা ধরনের ছোট বর্ণনা ("এক উত্তর, ৪ অপশন") */
  showTypeHints: true,
  /** সালের তালিকা কত বছর পেছন পর্যন্ত (এ বছর থেকে) */
  yearsBack: 15,
  // ছাঁচের মাপ (Q3-2)। বোর্ডের নিয়ম থেকে শুরুর মান; backend এলে ধরনের table থেকে (Q-08)।
  /** সৃজনশীলের ক, খ, গ, ঘ-এর শুরুর নম্বর (বোর্ড: ১ + ২ + ৩ + ৪ = ১০) */
  cqMarks: [1, 2, 3, 4],
  /** MCQ/বহুপদীতে সবচেয়ে বেশি কয়টা অপশন ("অপশন যোগ করুন"-এর সীমা) */
  maxOptions: 6,
  /** বহুপদীতে সবচেয়ে বেশি কয়টা বাক্য (i … iv) */
  maxStatements: 4,
  /** অভিন্ন তথ্যভিত্তিকে শুরুতে কয়টা প্রশ্ন, আর সবচেয়ে বেশি কয়টা */
  sharedItems: 2,
  maxSharedItems: 6,
  /** গাণিতিক সমস্যায় সবচেয়ে বেশি কয়টা ধাপ */
  maxSteps: 12,
  /**
   * ঘরের toolbar-এর ফন্টের তালিকা (Q3-3, wireframe Q03-MCQ)। প্রথমটা সাইটের নিজের ফন্ট (কিছু বসে না)।
   * বাকিগুলোর CSS `globals.css`-এর `.qb-rich [data-font=…]`-এ; ফন্টটা computer-এ না থাকলে কাছাকাছিটা দেখায়।
   * নতুন ফন্ট যোগ করলে দুই জায়গাতেই (backend এলে admin-এর তালিকা থেকে, ফন্ট file সহ)।
   */
  fonts: [
    { id: "", label: "হিন্দ শিলিগুড়ি" },
    { id: "kalpurush", label: "কালপুরুষ" },
    { id: "solaiman", label: "সোলাইমান লিপি" },
    { id: "times", label: "Times New Roman" },
  ],
  // ছবি বা গ্রাফ (Q3-5, wireframe Q03-Graph)। ছবি আনা, কাটা, "ছবি না এলে" লেখা আর "প্রশ্নে বসান" স্থির।
  /** "কাগজের দাগ ও ছায়া মুছুন" আর "বাঁকা থাকলে সোজা করুন" টিক (বন্ধ হলে দুটোই চালু ধরে কাজ হয়) */
  showFigureCleanup: true,
  /** নিচের ছোট লেখা "গ্রাফ বইয়ে যেমন আছে, হুবহু তেমনই বসবে। নতুন করে আঁকা হয় না।" */
  showFigureNote: true,
  /** আনা ছবির বড় দিক এর বেশি হলে ছোট করা হয় (px) — বইয়ের পুরো পাতার ছবিও হালকা থাকে */
  figureMaxSide: 2000,
  // Q3-6 (wireframe Q03-MCQ / Q03-Pin / Q03-Duplicate)। স্থির: একই রকম প্রশ্নের সতর্কতা, ঘরে নিবিড়, নিবিড়ের বদল রাখা/ফেরানো।
  /** ডান কলামে "শিক্ষার্থী যেমন দেখবে" */
  showPreview: true,
  /** নিবিড়ের লেখা সমাধানের পাশে "AI সলিউশন" চিহ্ন, শিক্ষার্থীর দিকেও (D-247) */
  showAiSolutionMark: true,
  /** "নিবিড়কে সমাধান লিখতে বলুন" বোতাম */
  showAskSolution: true,
  /** লেখার সময় নিবিড়ের নিজে থেকে প্রস্তাব ("সমাধানে ধাপ কম। ২টা ধাপ যোগ করব?") */
  showNibirSuggestions: true,
  /** সমাধান এর চেয়ে ছোট হলে (অক্ষর, ট্যাগ বাদে) নিবিড় ধাপ যোগের প্রস্তাব দেয় */
  shortSolution: 60,
  /** একই রকম প্রশ্ন ধরার সীমা: লেখার শব্দ-জোড়ার মিল (০–১) এর বেশি হলে সতর্কতা */
  duplicateThreshold: 0.6,
} as const;

// Q-02 সব প্রশ্ন (spec §৪, D-204): প্রশ্নের লেখা, খোঁজা, filter আর পাতা ভাগ স্থির; সারির বাকি তথ্য admin চাইলে বন্ধ।
export const qbListSettings = {
  /** এক পাতায় কয়টা প্রশ্ন */
  pageSize: 10,
  /** সারিতে "টপিক · ঢাকা বোর্ড ২০২৩" */
  showBoardYear: true,
  showType: true,
  showDifficulty: true,
  /** কে যোগ করেছেন */
  showAddedBy: true,
  /** অনুমোদিত / অপেক্ষায় / খসড়া … */
  showStatus: true,
  /** খোলা সারির তথ্য: কীভাবে যোগ হয়েছে (AI / হাতে / Excel) */
  showSource: true,
  /** খোলা সারির তথ্য: কে কবে অনুমোদন করেছেন */
  showApprovedBy: true,
  /** খোলা সারির তথ্য: কয়টা পরীক্ষায় ব্যবহার হয়েছে */
  showUsage: true,
} as const;

/**
 * Q-04 অনুমোদন (wireframe Q04-*, D-204)। স্থির: প্রশ্ন, অপশন, উত্তর/ব্যাখ্যা, অনুমোদন/ফেরত/ঠিক করার বোতাম,
 * বদলানো প্রশ্নের আগে-পরে, ফেরতের "কী ঠিক করতে হবে", ব্যাচের টিক আর আসল পাতা।
 */
export const qbReviewSettings = {
  /** শিরোনামের পাশে বিষয় দিয়ে বাছা */
  showSubjectFilter: true,
  /** সারিতে ধরন (MCQ, জ্ঞানমূলক …) */
  showType: true,
  /** সারিতে কে পাঠিয়েছেন আর কবে */
  showSentBy: true,
  /** খোলা সারির তথ্য (বিষয়, অধ্যায়, বোর্ড, কঠিনতা, কে যোগ করেছেন) */
  showInfo: true,
  /** বদলানো প্রশ্নে "কী বদলেছে" আর "কে বদলেছেন" */
  showChangeDetails: true,
  /** ফেরতের কারণের chip ("উত্তর ভুল" …); লেখার ঘর সবসময় */
  showReturnReasons: true,
  /** ব্যাচে "AI যা মিলিয়ে দেখেছে" */
  showBatchChecks: true,
  /** ব্যাচে টপিক / বোর্ড / সাল / কঠিনতা */
  showBatchInfo: true,
} as const;

/**
 * Q-06 AI দিয়ে প্রশ্ন যোগ আর Excel (D-204: পাতা দেওয়া, "AI দিয়ে পড়ান", স্টুডিওর প্রশ্ন আর সেভ বোতাম স্থির;
 * বাকি তথ্য admin চাইলে বন্ধ)। Backend এলে admin panel-এর settings API থেকে; সীমার হিসাব AI provider-এর subscription থেকে।
 */
export const qbAiSettings = {
  /** উপরে ধাপের সারি (পাতা দিন → AI পড়ছে → দেখে ঠিক করুন → সেভ) */
  showSteps: true,
  /** "জানা থাকলে বেছে দিন" (শ্রেণি, বিষয়, অধ্যায়, টপিক) */
  showKnownFields: true,
  /** "কখন লাগবে" (তাড়া নেই / এখনই) */
  showUrgency: true,
  /** "AI সীমার কতটা লাগবে" */
  showLimitEstimate: true,
  /** "ফোন দিয়ে স্ক্যান" */
  showScan: true,
  /** "আগের কাজ" তালিকা */
  showPreviousJobs: true,
  /** আগের কাজের সারিতে কে দিয়েছেন */
  showJobBy: true,
  /** AI পড়ার সময় পাতা ধরে তালিকা */
  showPageList: true,
  /** স্টুডিও: "AI যা মিলিয়ে দেখেছে" */
  showChecks: true,
  /** স্টুডিও: প্রশ্নের টপিক / বোর্ড / সাল / কঠিনতা */
  showQuestionInfo: true,
  /** স্টুডিও: "নিবিড়ের কাজ" card */
  showNibirTasks: true,
  /** নিবিড়কে মুখে বলা (মাইক) */
  showVoice: true,
  /** স্টুডিও: "ঠিক আছে"-র তালিকায় প্রথমে কয়টা সারি */
  okRowsFirst: 4,
  /** একবারে সর্বোচ্চ কয়টা ছবি */
  maxImages: 20,
  /** এক পাতা পড়াতে এ মাসের সীমার কত % ("তাড়া নেই"-এ অর্ধেক, "এখনই"-তে দ্বিগুণ) — mock, আসলে provider-এর দাম থেকে */
  percentPerPage: 0.32,
  /** এত % পার হলে Super Admin-কে নোটিফিকেশন */
  warnPercent: 80,
  /** Mock: AI এক পাতা পড়তে কত সেকেন্ড নেয় ("এখনই"-তে অর্ধেক) */
  mockSecondsPerPage: 4,
  /** Excel: একবারে সর্বোচ্চ কয়টা প্রশ্ন */
  excelMaxRows: 500,
  /** Excel যাচাইয়ের এক পাতায় কয়টা সারি */
  excelRowsPerPage: 10,
} as const;

/**
 * Q-05 শিক্ষার্থীদের বলা ভুল প্রশ্ন (D-204: প্রশ্ন, ভাগ, "ভুল নেই"/"প্রশ্ন ঠিক করুন", শিক্ষার্থীরা কী ভুল বলেছে আর কখন স্থির)।
 * Backend এলে admin panel-এর settings API থেকে।
 */
export const qbReportSettings = {
  /** শিরোনামের পাশে বিষয় দিয়ে বাছা */
  showSubjectFilter: true,
  /** সারিতে ধরন (MCQ, জ্ঞানমূলক …) */
  showType: true,
  /** সারিতে "৫ জন জানিয়েছে" */
  showReportCount: true,
  /** সারিতে কার দায়িত্বে */
  showOwner: true,
  /** খোলা সারিতে শিক্ষার্থীর ID আর যা লিখেছে (spec showReporterDetails) */
  showReporterDetails: true,
  /** খোলা সারিতে প্রথমে কয়জনের কথা, বাকি "বাকি …টি দেখুন" চাপলে */
  reportsShownFirst: 3,
  /** "নিবিড়কে বলুন" বোতাম */
  showNibir: true,
} as const;

/**
 * Q-07 প্রশ্নপত্র (spec §৯): কী দেখাবে আর শুরুর মান। স্থির (না থাকলে page চলে না): কোথা থেকে, কেমন প্রশ্ন,
 * প্রশ্নপত্রের তালিকা, প্রিভিউ, প্রিন্ট, অনলাইন পরীক্ষার তারিখ-সময়। Backend এলে admin-এর settings API থেকে।
 */
export const qbPaperSettings = {
  /** নিয়মের পাতায় টপিক বাছা (শুধু অধ্যায় দিয়েও চলে) */
  showTopicNote: true,
  /** "কঠিনতার ভাগ" বার */
  showDifficultyMix: true,
  /** ডানের সারাংশে "bank-এ আছে MCQ …টি" */
  showBankCount: true,
  /** সারিতে অধ্যায় আর কঠিনতা */
  showQuestionMeta: true,
  /** সারিতে বোর্ডের নাম-সাল */
  showBoardTag: true,
  /** "শেষে উত্তরপত্র" টিক */
  showAnswerKey: true,
  /** "প্রশ্নের ক্রম শিক্ষার্থীভেদে আলাদা (সেট ক, খ)" টিক */
  showSets: true,
  /** Word / PDF বোতাম */
  showWord: true,
  showPdf: true,
  /** প্রিভিউয়ের প্রশ্নে নিবিড় বসানো */
  showNibir: true,
  /** একটা অংশে প্রথমে কয়টা সারি, বাকি "আরও …টি দেখুন" চাপলে */
  rowsShownFirst: 5,
  /** পরীক্ষার সময়ের হিসাব (মিনিট): MCQ প্রতিটা, সৃজনশীল উত্তর দিতে হবে এমন প্রতিটা, বাকিগুলো প্রতিটা (বোর্ডের নিয়মে MCQ ২৫ মিনিট, সৃজনশীল ২ ঘণ্টা ১০ মিনিট) */
  minutes: { mcq: 1, cq: 26, other: 5 },
  /** নতুন প্রশ্নপত্রের শুরুর নিয়ম */
  defaultTypes: [
    { type: "mcq", count: 25, marks: 1, answer: null },
    { type: "cq", count: 8, marks: 10, answer: 5 },
  ],
  defaultMix: { easy: 30, medium: 50, hard: 20 },
  /** "ধরন যোগ করুন"-এ যে ধরন যোগ করা যায় */
  addableTypes: ["mcq", "cq", "short", "knowledge", "comprehension"],
  /** অনলাইন পরীক্ষা: শুরুর সময়ের ঘর (প্রতি ৩০ মিনিট), পরীক্ষার সময় আর দেরিতে শুরুর বাছাই (মিনিট) */
  examStartFrom: "08:00",
  examStartTo: "21:00",
  examDurations: [30, 45, 60, 90, 120, 150, 180, 210],
  examLateOptions: [5, 10, 15, 30, 60],
  examLateDefault: 15,
  examStartDefault: "10:00",
  /** অনলাইন পরীক্ষার টিকগুলো দেখাবে কি না */
  showNegativeMarking: true,
  showShuffle: true,
  showScriptUpload: true,
  /** ভুল উত্তরে কত কাটা যাবে */
  negativeMark: 0.25,
} as const;

/**
 * Q-08 অধ্যায়, টপিক ও প্রশ্নের ধরন (Super Admin; spec §১০, D-259)। স্থির: নাম, মুছুন, যোগ, চালু/বন্ধ।
 * Backend এলে admin panel-এর settings থেকে।
 */
export const qbTopicSettings = {
  /** অধ্যায়ের সারিতে "৫টি টপিক · ২১০টি প্রশ্ন", টপিকের সারিতে প্রশ্নের সংখ্যা */
  showCounts: true,
  /** ধরনের তালিকায় ছাঁচ (যেমন "এক উত্তর, ৪ অপশন") */
  showTemplates: true,
  /** পার্মানেন্টলি ডিলিটে "কয়টা পরীক্ষায় ব্যবহার হয়েছে" */
  showUsedInExams: true,
} as const;
