// পুরো project-এ ব্যবহার হওয়া shared TypeScript type।
// Backend (NestJS) এলে API-র response এই type-এর সাথে মিলিয়ে নেওয়া হবে।

import type { Locale } from "@/i18n/config";
import type { paths } from "./api/schema";

export type { Locale };

// ---------- Login অবস্থা ----------

/**
 * কোন ধরনের user page দেখছে (D-115, spec D-B17):
 * visitor = login নেই; user = login করা, কোনো কোর্স নেই; student = অন্তত একটা কোর্স আছে।
 */
export type AuthStatus = "visitor" | "user" | "student";
export type LoggedInStatus = Exclude<AuthStatus, "visitor">;

/** শিক্ষার্থীর বাছা চরিত্র (D-304) */
export type Mascot = "boy" | "girl";

export interface AuthUser {
  id: string;
  name: string;
  /** ছবি না থাকলে null; তখন নামের প্রথম অক্ষর দেখানো হবে */
  avatarUrl: string | null;
  /** null = এখনো বাছেনি; তখন দুজনকেই দেখায় */
  mascot: Mascot | null;
}

export type AuthState =
  | { status: "visitor" }
  | { status: LoggedInStatus; user: AuthUser };

// ---------- Device limit (A-05) ----------

export type DeviceKind = "phone" | "laptop";

/** Account-এর সাথে নিবন্ধিত device (spec A-B21: প্রতি device-এ একটা session); backend-এর data */
export interface RegisteredDevice {
  id: string;
  kind: DeviceKind;
  /** "Android", "Windows" — browser-এর তথ্য থেকে */
  os: string;
  browser: string;
  /** ISO সময় */
  lastUsedAt: string;
}

/** A-05 popup-এর একটা সারি: লেখা server-এ চালু ভাষায় তৈরি (D-32) */
export interface DeviceLimitItem {
  id: string;
  kind: DeviceKind;
  /** "Android ফোন · Chrome" */
  name: string;
  /** "শেষ ব্যবহার: আজ, সকাল ১০:২০" */
  lastUsed: string;
  /** "লগআউট করো" button-এর পড়ার নাম (কোন device, তা-সহ) */
  logoutLabel: string;
}

/** তৃতীয় device-এ login আটকালে popup-এর data (A-B17, A-B22) */
export interface DeviceLimitPrompt {
  /** "তুমি ২টা ডিভাইসে লগইন করা আছো" */
  title: string;
  devices: DeviceLimitItem[];
  /** পুরো সময়ে মোট কতবার device বদলানো যায় (২) */
  changeLimit: number;
  /** আর কতবার বাকি; ০ হলে "লগআউট করো" ধূসর (A-B24) */
  changesLeft: number;
  /** বাকির লাইন: "…তোমার বাকি আছে ২ বার" / "…তোমার বাকি নেই; WhatsApp-এ যোগাযোগ করো" */
  changesText: string;
}

/** Google login-এর ফল: login হয়েছে, নাকি device-এর সীমায় আটকে A-05 popup */
export type LoginResult =
  /** `staffHome`: staff হলে সাধারণ login-এর পর যে page খোলে */
  | { status: LoggedInStatus; profilePending: boolean; staffHome?: string }
  | { status: "device-limit"; prompt: DeviceLimitPrompt };

// ---------- Navigation ----------

/**
 * লেখা সরাসরি না রেখে messages/*.json-এর key রাখা হয়,
 * যাতে একই data দিয়ে বাংলা ও English দুটোই দেখানো যায়।
 */
export type NavLabelKey = "courses" | "mentors";

export interface NavItem {
  labelKey: NavLabelKey;
  href: string;
}

// ---------- Mobile-এর ভাসমান button (Spec 2.4) ----------

export type QuickActionKey =
  | "login"
  | "courses"
  | "cart"
  | "dashboard"
  | "enrolledCourses"
  | "examLeaderboard"
  // P-03-এর ভাসমান button (spec 3.4)
  | "buyNow"
  | "howToBuyGuide"
  | "freeClass"
  | "freeEnroll"
  | "viewCart"
  | "startClass"
  | "paymentStatus";

export interface QuickAction {
  key: QuickActionKey;
  /** null মানে link না, button */
  href: string | null;
  /** true = চাপলে login popup (A-03) খোলে */
  opensLogin?: boolean;
  /** Login-এর পর যে page-এ যাবে (যেমন cart); না দিলে সাধারণ login (D-118) */
  afterLoginHref?: string;
  /** primary = গাঢ় রঙের (প্রথম button), outline = বাকি দুটো */
  emphasis: "primary" | "outline";
}

// ---------- Banner slider (Spec section 2, FR-WEB-05) ----------

export interface Banner {
  id: string;
  /** ছবি Admin upload করবেন; home-এর hero-তে 16:9, course list-এ 16:7 (L-B12) */
  imageUrl: string;
  /** ছবির বর্ণনা (screen reader-এর জন্য); Admin-এর লেখা, যে ভাষায় লেখা সেভাবেই দেখায় */
  alt: string;
  /** Banner চাপলে কোথায় যাবে (যেমন কোনো course); না থাকলে null */
  href: string | null;
}

// ---------- সংখ্যার সারি (Spec section 5) ----------

export type StatKey = "students" | "courses" | "mentors" | "videoLectures";

export interface Stat {
  key: StatKey;
  /** System নিজে গুনবে, দিনে একবার হালনাগাদ (Spec section 5) */
  value: number;
}

// ---------- দুই ভাষার লেখা (D-30) ----------

/**
 * Admin-এর লেখা যে content দুই ভাষায় রাখা হয়।
 * `en` ঐচ্ছিক: Admin English না লিখলে English mode-এও বাংলাটা দেখায়।
 */
export interface LocalizedText {
  bn: string;
  en?: string;
}

// ---------- শ্রেণি (Spec section 6, D-04) ----------

export interface Grade {
  id: string;
  /** URL ও filter-এ ব্যবহারের ছোট নাম, যেমন "ssc" */
  slug: string;
  /** Admin-এর লেখা নাম, দুই ভাষায় (D-30) */
  name: LocalizedText;
  /** এক লাইনের ছোট বর্ণনা, দুই ভাষায় (D-30) */
  description: LocalizedText;
  /** Admin-এর upload করা icon; না থাকলে সাধারণ icon দেখানো হয় */
  iconUrl: string | null;
  /** ছোট সংখ্যা আগে দেখায় */
  sortOrder: number;
  /** A-04-এর শেষ ঘর "স্কুলের নাম" না "কলেজের নাম" (A-B14, A-B15) */
  institution: "school" | "college";
  /** বিভাগ (বিজ্ঞান/মানবিক/ব্যবসায় শিক্ষা) বাছতে হয় কি না, যেমন এসএসসি-এইচএসসি হ্যাঁ, ৬ষ্ঠ–৮ম না (A-B14) */
  hasGroups: boolean;
}

/** বিভাগ: Admin-এর তালিকা থেকে, শ্রেণির মতোই (A-B15) */
export interface StudentGroup {
  id: string;
  slug: string;
  name: LocalizedText;
  sortOrder: number;
}

// ---------- Student-এর তথ্য (A-04, spec 5.5) ----------

/** A-04 popup-এর ঘরগুলো; সব ঐচ্ছিক, না দিলে null। নম্বর English সংখ্যায় (A-B16) */
export interface StudentProfile {
  fullName: string | null;
  mobile: string | null;
  guardianMobile: string | null;
  address: string | null;
  /** Grade.slug */
  gradeSlug: string | null;
  /** StudentGroup.slug; শুধু বিভাগওয়ালা শ্রেণিতে */
  groupSlug: string | null;
  /** স্কুল বা কলেজের নাম */
  institutionName: string | null;
}

export type ProfileField = keyof StudentProfile;

// ---------- কোর্স (Spec 2.3, 2.5) ----------

export interface Course {
  id: string;
  slug: string;
  /** কোন শ্রেণির (Grade.slug) */
  gradeSlug: string;
  /** শ্রেণিটা site-এ লুকানো থাকলেও কোর্সের card-এ তার নাম লাগে; না থাকলে `getGrades`-এর তালিকা থেকে */
  gradeName?: LocalizedText;
  /** Admin-এর লেখা নাম, দুই ভাষায় (D-30; client-এর সিদ্ধান্ত বাকি) */
  title: LocalizedText;
  imageUrl: string;
  /** টাকায়; ০ মানে ফ্রি কোর্স */
  price: number;
  /** ০ = জানা নেই বা এখনো নেই; তখন দেখায় না (নিচের দুটোও) */
  lectureCount: number;
  /** জানা না থাকলে নেই */
  deliveryType?: CourseDeliveryType;
  /** ৫-এর মধ্যে, যেমন 4.8 */
  rating: number;
  enrolledCount: number;
}

// ---------- মেন্টর (Spec 2.3 #8, FR-WEB-02) ----------

export interface Mentor {
  id: string;
  /** Mentor Details page-এর (P-12) URL-এ ব্যবহারের ছোট নাম */
  slug: string;
  /** Admin-এর লেখা, দুই ভাষায় (D-30) */
  name: LocalizedText;
  /** কোন বিষয় পড়ান */
  subject: LocalizedText;
  /** কোন বিশ্ববিদ্যালয় থেকে graduation */
  university: LocalizedText;
  /** ছবি Admin upload করবেন; ১:১ অনুপাত */
  photoUrl: string;
  /** Home-এ ছোট সংখ্যা আগে দেখায় (কোন ৪ জন: খোলা প্রশ্ন UI-19) */
  sortOrder: number;
  /** P-04-এর বিষয়ের button-এ বাছাইয়ের জন্য (ML-B03); একই বিষয়ের সবার একই slug */
  subjectSlug: string;
  /** Admin লুকালে কোথাও দেখায় না, P-12 "পাওয়া যায়নি" (MD-B09) */
  hidden?: boolean;
  // ----- P-12-এর ঐচ্ছিক তথ্য (MD-B08): না থাকলে সেই অংশ নেই -----
  /** পরিচিতি; বড় হলে "আরো দেখুন" (MD-B02) */
  bio?: LocalizedText;
  /** কত বছর পড়াচ্ছেন (mock) */
  yearsExperience?: number;
  /** কোন সাল থেকে পড়াচ্ছেন (API); বছরের সংখ্যা page হিসাব করে */
  teachingSince?: number;
  /** শিক্ষাগত যোগ্যতা, এক লাইনে একটা (MD-B05) */
  education?: LocalizedText[];
  /** অভিজ্ঞতা, এক লাইনে একটা */
  experience?: LocalizedText[];
  /** পরিচিতি ভিডিও (YouTube link, MD-B03) */
  introVideoUrl?: string;
  /** নতুন tab-এ খোলে; phone/email কখনো না (MD-B04) */
  facebookUrl?: string;
  youtubeUrl?: string;
}

// ---------- শিক্ষার্থীদের মতামত (Spec 2.3 #9, FR-REV-01) ----------

/**
 * Course review থেকে Admin-এর বাছাই করা মতামত।
 * রিভিউয়ের লেখা আর নাম শিক্ষার্থী যেভাবে লিখেছে সেভাবেই থাকে (অনুবাদ হয় না)।
 */
export interface Testimonial {
  id: string;
  /** ১ থেকে ৫, পূর্ণসংখ্যা */
  rating: number;
  text: string;
  studentName: string;
  /** ছবি না থাকলে null; তখন নামের প্রথম অক্ষর দেখায় */
  studentAvatarUrl: string | null;
  /** কোন কোর্সের review (Course.slug); কোর্সের নাম সেখান থেকে চালু ভাষায় আসে */
  courseSlug: string;
}

// ---------- সাধারণ জিজ্ঞাসা (Spec 2.3 #10) ----------

export interface FaqItem {
  id: string;
  /** Admin-এর লেখা, দুই ভাষায় (D-30) */
  question: LocalizedText;
  answer: LocalizedText;
  /** ছোট সংখ্যা আগে; প্রথমটা page খোলার সময় খোলা থাকে */
  sortOrder: number;
}

// ---------- Hero-র লেখা (D-61) ----------

/**
 * Hero-র বাম পাশের লেখা। পরে Admin বদলাবেন, তাই code-এ না, data-তে।
 * `null` দিলে সেই অংশ দেখায় না (শুধু শিরোনাম বাধ্যতামূলক)।
 */
export interface HeroContent {
  /** শিরোনামের উপরের ছোট pill, যেমন "এসএসসি ও এইচএসসি" */
  eyebrow: LocalizedText | null;
  /** মূল শিরোনাম (page-এর h1) */
  title: LocalizedText;
  /**
   * শিরোনামের যে অংশ pink রঙে দেখাবে। শিরোনামের ভেতরে হুবহু থাকতে হবে;
   * না মিললে পুরো শিরোনাম সাধারণ রঙে দেখায়, ভাঙে না।
   */
  highlight: LocalizedText | null;
  /** শিরোনামের নিচের এক-দুই লাইনের বর্ণনা */
  subtitle: LocalizedText | null;
}

// ---------- কোর্সের বিস্তারিত (P-03) ----------

/** রেকর্ডেড (যেকোনো সময় দেখা) নাকি লাইভ/তারিখ ধরে খোলা (রুটিন tab শুধু লাইভে, C-B09) */
export type CourseDeliveryType = "recorded" | "live";

/**
 * লেকচার কীভাবে খোলে, Admin প্রতি কোর্সে ঠিক করেন (FR-LEC-05, CC-B06):
 * ১ = সব খোলা; ২ = আগেরটা শেষ হলে পরেরটা; ৩ = নির্দিষ্ট তারিখে; ৪ = লাইভ ক্লাস, পরে রেকর্ডিং।
 */
export type CourseLayout = 1 | 2 | 3 | 4;

/**
 * Course details page-এর বাড়তি তথ্য। তালিকার card-এর তথ্য `Course`-এ, এখানে শুধু বাকিটা;
 * backend-এ সম্ভবত `GET /courses/:slug` একসাথে দুটোই দেবে।
 * সিলেবাস, মেন্টর, রুটিন, রিভিউ, FAQ, ভিডিও পরের ধাপে (P3-3 থেকে) এখানে যোগ হবে।
 */
export interface CourseDetail {
  courseSlug: string;
  /** Admin-এর লেখা বিস্তারিত বর্ণনা; ৩ লাইনের পর কেটে "আরো দেখুন" (C-B19) */
  description: LocalizedText;
  /** কেনার card-এর ১৬:৯ ব্যানার; overview ভিডিও থাকলে এটাই তার thumbnail (C-B12) */
  bannerUrl: string;
  /** Overview ভিডিওর YouTube link (Admin); null হলে ব্যানারে play icon নেই, শুধু ছবি (C-B12) */
  overviewVideoUrl: string | null;
  deliveryType: CourseDeliveryType;
  layout: CourseLayout;
  /** "কোর্সে যা থাকছে": প্রতিটা course-এর নিজের তালিকা, Admin বদলাবেন; ফাঁকা হলে অংশটাই লুকায় (C-B11) */
  features: LocalizedText[];
  /** মোট রিভিউ; ০ হলে কেনার card-এ রেটিং দেখায় না (3.3 #2) */
  reviewCount: number;
  /** সিলেবাস: অধ্যায় → লেকচার (C-B14); ফাঁকা হলে "শীঘ্রই যোগ হবে" */
  chapters: CourseChapter[];
  /** যারা ক্লাস নেন (Mentor-এর slug, Admin-এর ক্রমে); ফাঁকা হলে মেন্টর tab নেই (C-B09, C-B15) */
  mentorSlugs: string[];
  /** ৫ থেকে ১ তারার প্রতিটায় কয়টা রিভিউ (C-B18-এর bar); যোগফল = reviewCount */
  ratingBreakdown: Record<1 | 2 | 3 | 4 | 5, number>;
  /** দেখানোর রিভিউ (নতুন আগে); আসল API-তে পাতা ধরে আসবে */
  reviews: CourseReview[];
  /** এই course-এর নিজের প্রশ্নোত্তর (Admin-এর ক্রমে); ফাঁকা হলে "সাধারণ জিজ্ঞাসা" section নেই (C-B09, P3-6) */
  faqs: FaqItem[];
  /** এই course-এর page সাইটের সাধারণ নিয়ম থেকে যেখানে আলাদা (D-91) */
  display?: Partial<SiteDisplay["course"]>;
}

/** "যা দেখাবে" (G-25): page ধরে কোন জিনিস দেখাবে। যা সবসময় থাকে তার নাম এখানে নেই, তাই বন্ধও করা যায় না (D-291)। */
export type SiteDisplay = paths["/api/v1/site"]["get"]["responses"]["200"]["content"]["application/json"]["display"];

/**
 * ক্লাস রুটিন (C-B16): লাইভ course-এ ক্লাস/পরীক্ষার সময়, রেকর্ডেড course-এ কোন লেকচার কবে প্রকাশ হবে
 * (D-95)। `CourseDetail`-এর বাইরে আলাদা আসে (D-96): এটা সময়-নির্ভর, আলাদা API (`/courses/:slug/routine`)।
 * Admin না দিলে null → রুটিন tab নেই।
 */
export interface CourseRoutine {
  /** Admin শেষ কবে বদলেছেন (ISO); ৭ দিনের মধ্যে হলে উপরে নোটিশ। null = জানা নেই */
  updatedAt: string | null;
  /** পুরো রুটিনের PDF; না থাকলে PDF button নেই */
  pdfUrl: string | null;
  items: RoutineItem[];
}

export interface RoutineItem {
  id: string;
  /** শুরুর সময় (ISO, বাংলাদেশের সময়সহ) */
  startsAt: string;
  /** "[বিষয়] · [টপিক]", "[অধ্যায়] পরীক্ষা" বা প্রকাশ হওয়া লেকচারের নাম */
  title: LocalizedText;
  /** লাইভ ক্লাস, লাইভ পরীক্ষা, বা রেকর্ডেড লেকচার প্রকাশ (D-95) */
  kind: "live-class" | "live-exam" | "lecture-release";
}

export interface CourseReview {
  id: string;
  studentName: string;
  avatarUrl: string | null;
  /** শিক্ষার্থীর শ্রেণি (যেমন "ssc"); না জানা থাকলে null */
  gradeSlug: string | null;
  /** কবে লেখা (ISO); "৩ দিন আগে" দেখানোর জন্য */
  createdAt: string;
  rating: 1 | 2 | 3 | 4 | 5;
  /** শিক্ষার্থীর নিজের ভাষায়, অনুবাদ হয় না (D-40) */
  text: string;
}

export interface CourseChapter {
  id: string;
  /** কোন বিষয়ের অধ্যায় (CR-14); না থাকলে কোর্সের প্রথম বিষয় */
  subjectId?: string;
  title: LocalizedText;
  lectures: CourseLecture[];
}

export interface CourseLecture {
  id: string;
  title: LocalizedText;
  /** মোট সময় (মিনিট); না জানা থাকলে null */
  durationMinutes: number | null;
  /** একটা লেকচার কয়েকটা ভিডিওতে ভাগ হলে (১ হলে দেখায় না) */
  partCount: number;
  hasPracticeExam: boolean;
  /** Admin-এর বাছা ফ্রি লেকচার: কেনা ছাড়াই দেখা যায় (C-B05)। ভিডিও আসে চাপার পর, `getLectureVideo` দিয়ে */
  isFree: boolean;
  /** "এই লেকচারে যা পড়ানো হয়েছে" (ঐচ্ছিক; ফাঁকা হলে লেকচার খোলা যায় না) */
  topics: LocalizedText[];
}

/** লগইন করা শিক্ষার্থীর সাথে এই course-এর সম্পর্ক (P-03-এর অবস্থাভেদ, Spec 3.4) */
export interface CourseAccess {
  enrolled: boolean;
  inCart: boolean;
  /** ম্যানুয়াল পেমেন্ট জমা দেওয়া, Admin-এর যাচাই বাকি (FR-PAY-05, 06); তখন enrolled না */
  paymentPending: boolean;
  /** Enrolled হলে দেখা শেষ লেকচারগুলো (সিলেবাসে ✓) */
  watchedLectureIds: string[];
}

// ---------- Student portal: আমার কোর্স (D-02) আর Dashboard (D-01) ----------
// সব student-এর নিজের data (backend-এ `/me/...` API); course-এর নাম/ছবি আসে `Course` থেকে, slug দিয়ে।

/** Student যে কোর্সে ভর্তি (কেনা বা ফ্রি শুরু করা) — MC-B02, MC-B05 */
export interface EnrolledCourse {
  courseSlug: string;
  /** active = চলমান tab; old = পুরোনো tab (কোর্স আর active নয়, যেমন বছর শেষ; UI-64) */
  status: "active" | "old";
  /** দেখা লেকচারের শতাংশ (০–১০০) */
  progressPercent: number;
  /** শেষ কবে খোলা (ISO) — ক্রম: সবচেয়ে সম্প্রতি আগে (MC-B02, D-B04) */
  lastOpenedAt: string;
  /** পুরোনো কোর্স কবে শেষ হয়েছে (ISO); active-এ null */
  endedAt: string | null;
  /** পুরোনো কোর্স কবে পর্যন্ত দেখা যাবে (ISO, CC-B08); active-এ বা দেখার সময় শেষ হলে null */
  watchUntil: string | null;
  /** পুরোনো কোর্স এখনো দেখা যায় কি না — Admin প্রতি কোর্সে ঠিক করেন (MC-B05, OI-01); active-এ true */
  canWatch: boolean;
}

// ---------- কোর্সের ভেতরের page (D-09) আর বিষয়ের page (D-11) ----------

export interface LearningLecture extends CourseLecture {
  /** শেষ পর্যন্ত দেখেছে (CC-B04); লাইভ কোর্সে লাইভে বা পুরো রেকর্ডিং */
  completed: boolean;
  /** কোন সেকেন্ডে থেমেছিল; ০ = শুরু করেনি */
  resumeAtSeconds: number;
  /** Layout-3-এ কবে খোলে, Layout-4-এ ক্লাস কবে শুরু (ISO); Layout-1, 2-এ null */
  startsAt: string | null;
  /** Layout-4: ক্লাস কবে শেষ (ISO) */
  endsAt: string | null;
  mentorName: LocalizedText | null;
  practice: { questionCount: number; bestScore: number | null } | null;
  /** ভিডিও বা খোলার তারিখ এখনো নেই, তাই বন্ধ */
  isUndated?: boolean;
  /** শুধু আর্কাইভে (D-243): কোন সালের ক্লাস */
  recordedYear?: number;
}

export interface LearningChapter {
  id: string;
  /** বিষয়ের ভেতরে কততম */
  number: number;
  title: LocalizedText;
  lectures: LearningLecture[];
  /** শুধু আর্কাইভে (D-243): নতুন কোর্সের কোন অধ্যায়ের পুরোনো ক্লাস */
  forChapterId?: string | null;
}

export interface LearningSubject extends CourseSubject {
  chapters: LearningChapter[];
  /** এই বিষয়ে শেষ দেখা লেকচার; শুরু না করলে null */
  lastLectureId: string | null;
}

/** active = চলমান; old = পুরোনো, দেখা যায়; expired = দেখার সময় শেষ (CC-B08); payment-pending = যাচাই চলছে (CC-B09) */
export type LearningAccess = "active" | "old" | "expired" | "payment-pending";

/** Backend এলে `/me/courses/:slug` */
export interface CourseLearning {
  courseSlug: string;
  layout: CourseLayout;
  access: LearningAccess;
  /** কোনটা দেখা হয়েছে তার হিসাব আছে কি না; না থাকলে অগ্রগতির কিছু দেখানো হয় না */
  tracksProgress: boolean;
  /** কোর্স কবে পর্যন্ত চলবে, পুরোনো হলে কবে শেষ হয়েছে (ISO) */
  endsAt: string | null;
  watchUntil: string | null;
  mentorNames: LocalizedText[];
  /** Admin-এর ক্রমে (SD-B03) */
  subjects: LearningSubject[];
  /** শেষবার যে বিষয়ে পড়ছিল; শুরু না করলে null */
  lastSubjectId: string | null;
  /** আগের বছরের ক্লাস, Admin-এর সাজানো (D-243); যে বিষয়ে আছে শুধু সেগুলো। কোর্সের অগ্রগতিতে গোনা হয় না */
  archive: LearningSubject[];
}

// ---------- D-10 লেকচার দেখা ----------

/** লেকচারের সাথের PDF (ক্লাস লেকচার, ক্লাস নোট, হাতে লেখা নোট) — চাপলে page-এর উপরে preview */
export interface LectureFile {
  fileUrl: string;
  pageCount: number;
}

/** লেকচারের নিচের মন্তব্য; শিক্ষকের উত্তর `replies`-এ (এক ধাপ) */
export interface LectureComment {
  id: string;
  authorName: string;
  /** নামের পাশে "শিক্ষক" tag */
  isTeacher: boolean;
  postedAt: string;
  text: string;
  replies: LectureComment[];
}

/** লেকচার দেখার page-এর data (D-10)। অধ্যায়, অবস্থা, প্র্যাকটিস আসে `CourseLearning` থেকে। Backend এলে `/me/courses/:slug/lectures/:id` */
export interface LectureWatch {
  lectureId: string;
  /** YouTube link (D-101) */
  videoUrl: string;
  durationSeconds: number;
  files: { slides: LectureFile | null; classNote: LectureFile | null; handNote: LectureFile | null };
  /** এই লেকচারের হোমওয়ার্ক; না থাকলে button নেই */
  homework: { id: string; dueAt: string } | null;
  reactions: { likes: number; mine: "like" | "dislike" | null };
  /** উত্তরসহ মোট */
  commentCount: number;
  /** নতুনটা আগে; উত্তর পুরোনোটা আগে। Mock-এ সব একসাথে, backend এলে পাতা ধরে */
  comments: LectureComment[];
}

/** Dashboard-এর "চালিয়ে যাও": প্রতি চলমান কোর্সে শেষ দেখা লেকচার (D-B04, FR-LEC-05) */
export interface ContinueWatchingItem {
  courseSlug: string;
  chapterNumber: number;
  lectureId: string;
  lectureTitle: LocalizedText;
  /** কোর্সের অগ্রগতি (০–১০০) */
  progressPercent: number;
  /** লেকচারের কোন সেকেন্ড থেকে চলবে (০ = শুরু থেকে) */
  resumeAtSeconds: number;
}

/** সারাংশ card-এর সংখ্যা (D-B11, D-B20, D-B22); তথ্য না থাকলে null → "–" */
export interface DashboardSummary {
  activeCourseCount: number;
  homeworkPending: number;
  practiceExamsPending: number;
  averageScorePercent: number | null;
  leaderboard: { rank: number; total: number } | null;
}

/** Admin বা শিক্ষকের হাতে লেখা নোটিশ (D-B18, CR-13) */
export interface Notice {
  id: string;
  title: LocalizedText;
  /** কে দিয়েছেন: শিক্ষক (কোন কোর্সে) বা Admin */
  author: { kind: "teacher"; teacherName: LocalizedText; courseSlug: string } | { kind: "admin" };
  publishedAt: string;
  read: boolean;
}

/** লাইভ ক্লাস বা লাইভ পরীক্ষা — "এখন চলছে" আর "আসন্ন" দুই জায়গাতেই (D-B06, D-B23) */
export type LiveSession = {
  id: string;
  courseSlug: string;
  title: LocalizedText;
  startsAt: string;
  endsAt: string;
} & (
  | { kind: "class"; teacherName: LocalizedText }
  | { kind: "exam"; questionCount: number; durationMinutes: number }
);

/** "সাম্প্রতিক কার্যক্রম": student-এর নিজের অগ্রগতি (D-B10) */
export type DashboardActivity = {
  id: string;
  at: string;
  courseSlug: string;
} & (
  | { kind: "result"; examTitle: LocalizedText; score: number; total: number }
  /** শিক্ষকের মন্তব্য তাঁর নিজের ভাষায় (রিভিউর মতো, D-40) */
  | { kind: "homework-comment"; comment: string }
  | { kind: "lecture-complete"; lectureTitle: LocalizedText }
);

/** "আজকের কাজ"-এর একটা সারি (D-01, D-240) */
export interface TodayTaskItem {
  id: string;
  kind: "class" | "exam" | "homework" | "practice";
  courseSlug: string;
  title: LocalizedText;
  /** ক্লাস/পরীক্ষার শুরু বা হোমওয়ার্কের শেষ সময়; প্র্যাকটিসে null */
  at: string | null;
  done: boolean;
}

/** Student portal-এর menu-র page (D-B02); লেখা `Portal.nav.<key>` */
export type PortalNavKey = "dashboard" | "courses" | "routine" | "exams" | "homework" | "results" | "progress" | "mistakes" | "leaderboard";

/**
 * Student portal-এর রুটিন (D-03, RT-B01): Admin backend-এ লেখেন, প্রতি লাইনে তারিখ-সময়, বিষয়, অধ্যায়, টপিক,
 * সময়কাল, মেন্টর, ধরন। শুধু লাইভ/তারিখ ধরে চলা কোর্সের (RT-B02)। Backend এলে `/me/routines`।
 */
export type RoutineEntry = {
  id: string;
  courseSlug: string;
  /** শুরুর সময় (ISO) */
  startsAt: string;
  /** ক্লাস বা পরীক্ষা কতক্ষণ (RT-B03 "সময়কাল") */
  durationMinutes: number;
  /** "এই বিষয়ের রুটিন" filter (D-198) */
  subjectId: string;
  subject: LocalizedText;
  /** "অধ্যায় ৩", মডেল টেস্টে "অধ্যায় ১–৩" */
  chapter: LocalizedText;
  topic: LocalizedText;
  mentorName: LocalizedText;
} & (
  | { kind: "live-class" }
  | {
      kind: "live-exam";
      questionCount: number;
      /** পরীক্ষার window কত মিনিট খোলা (EX-B03); না দিলে পরীক্ষার সময়ের সমান */
      windowMinutes?: number;
      /** Student জমা দিয়ে থাকলে (ISO); তখন "পরীক্ষা দাও" আর আসে না */
      submittedAt?: string;
    }
);

/** "রুটিনের নোটিশ" (RT-B05): রুটিনে জরুরি বদল, Admin লেখেন, কোর্স ধরে */
export interface RoutineNotice {
  id: string;
  text: LocalizedText;
  publishedAt: string;
  read: boolean;
}

export interface StudentCourseRoutine {
  courseSlug: string;
  /** "রুটিন ডাউনলোড"-এর PDF (RT-B05): backend চাপার সময় data থেকে বানিয়ে দেবে; mock-এ নমুনা file */
  pdfUrl: string;
  notices: RoutineNotice[];
  entries: RoutineEntry[];
}

/** লাইভ পরীক্ষার ধরন: শুধু MCQ, শুধু CQ (লিখিত), নাকি দুটো মিলিয়ে */
export type ExamFormat = "mcq" | "cq" | "mcq-cq";

/**
 * রেজাল্টের তালিকার একটা লাইভ পরীক্ষা (D-06, RS-B03)। প্র্যাকটিস আর হোমওয়ার্ক এখানে নেই (RS-B02)।
 * MCQ + CQ-তে খাতা দেখা শেষ না হলে কোনো নম্বর আসে না (RS-B04)। Backend এলে `/me/results?course=`।
 */
export type LiveExamResult = {
  examId: string;
  courseSlug: string;
  /** কোন বিষয়ের পরীক্ষা ("এই বিষয়ের রেজাল্ট" filter, D-198) */
  subjectId: string;
  title: LocalizedText;
  format: ExamFormat;
  /** পরীক্ষা কবে হয়েছিল (ISO) */
  examDate: string;
} & (
  | {
      status: "published";
      score: number;
      totalMarks: number;
      rank: number;
      participants: number;
      /** নতুন প্রকাশ, student এখনো দেখেনি → "নতুন" tag ও highlight */
      isNew: boolean;
    }
  /** খাতা দেখা চলছে: MCQ-এর নম্বর সাথে সাথে (শুধু CQ হলে null), CQ-এর রেজাল্ট [১–২] দিনের মধ্যে (D-159) */
  | { status: "reviewing"; mcqScore: { score: number; total: number } | null; resultInDays: { min: number; max: number } }
  /** অংশ নাওনি: নম্বর ও মেধাক্রম "—", প্র্যাকটিস হিসেবে দেওয়া যায় (UI-67) */
  | { status: "absent" }
);

/** কোর্সের রেজাল্টের সারাংশ (RS-B01): লিডারবোর্ডে কততম (না থাকলে null) */
export interface CourseResultSummary {
  courseSlug: string;
  leaderboardRank: number | null;
}

/** মার্কশিট (RS-B05): শুধু প্রকাশিত পরীক্ষার। যে অংশ পরীক্ষায় নেই সেটা null। */
export interface Marksheet {
  examId: string;
  courseSlug: string;
  title: LocalizedText;
  format: ExamFormat;
  examDate: string;
  publishedAt: string;
  studentName: string;
  score: number;
  totalMarks: number;
  rank: number;
  participants: number;
  highestScore: number;
  /** যারা দিয়েছে তাদের গড় নম্বর ("সবার গড়", D-238) */
  averageScore: number;
  mcq: {
    questionCount: number;
    correct: number;
    wrong: number;
    skipped: number;
    /** প্রতিটি সঠিকে নম্বর */
    markPerCorrect: number;
    /** প্রতিটি ভুলে কাটা (Admin-এর setting, FR-EXM-03); ০ হলে কাটা নেই */
    negativePerWrong: number;
    score: number;
    totalMarks: number;
  } | null;
  cq: {
    questions: { number: number; score: number; totalMarks: number }[];
    score: number;
    totalMarks: number;
    /** শিক্ষকের নিজের ভাষায় (D-40) */
    teacherComment: string | null;
    /** শিক্ষকের দাগানো খাতা আছে কি না */
    hasAnnotatedScript: boolean;
  } | null;
}

// ---------- D-04 পরীক্ষা ----------

/** কোর্সের একটা বিষয়: D-04 ও D-05-এর filter (EX-B01, HW-B01) */
export interface CourseSubject {
  id: string;
  name: LocalizedText;
}

/** Admin-এর exam setting (EX-B02) */
export interface ExamSetup {
  format: ExamFormat;
  mcqCount: number;
  cqCount: number;
  totalMarks: number;
  durationMinutes: number;
  /** প্রতিটি ভুলে কাটা; ০ হলে "নেগেটিভ নেই" */
  negativePerWrong: number;
}

/** লাইভ পরীক্ষা যার window শেষ হয়নি: চলছে বা আসন্ন (EX-B03, EX-B04)। Backend এলে `/me/live-exams`। */
export interface LiveExam {
  examId: string;
  courseSlug: string;
  subjectId: string;
  title: LocalizedText;
  startsAt: string;
  endsAt: string;
  setup: ExamSetup;
  /** জমা দিলে; MCQ-এর নম্বর সাথে সাথে, CQ থাকলে বাকিটা `cqResultInDays`-এর মধ্যে */
  submission: {
    submittedAt: string;
    /** সময় শেষে নিজে জমা হয়েছে (XM-B11) */
    autoSubmitted: boolean;
    mcqScore: { score: number; total: number } | null;
    /** সঠিক/ভুল/দাওনি (XM-B12); পুরোনো জমায় না থাকতে পারে */
    mcqBreakdown: { correct: number; wrong: number; skipped: number; markPerCorrect: number; negativePerWrong: number } | null;
    cqResultInDays: { min: number; max: number } | null;
    /** CQ থাকলে খাতার কয়টি পাতা জমা (০ = খাতা দেয়নি); অজানা হলে null */
    cqPages: number | null;
  } | null;
}

/** পরীক্ষার একটা CQ (D-08, XM-B06): উদ্দীপক আর ক–ঘ, প্রতিটির নম্বর। Student খাতায় লিখে ছবি দেয়। */
export interface CqQuestion {
  id: string;
  stem: LocalizedText;
  parts: { text: LocalizedText; marks: number }[];
}

/** পরীক্ষার একটা MCQ (D-08, XM-B03)। সঠিক উত্তর এখানে নেই — জমার আগে student-এর কাছে যায় না, server-এ মেলানো হয়। */
export interface McqQuestion {
  id: string;
  text: LocalizedText;
  /** ৪টা option, ক–ঘ ক্রমে */
  options: LocalizedText[];
  marks: number;
  /** প্রশ্নের ছবি/চিত্র (mock-এ শুধু বর্ণনা, আসলে ছবির URL) */
  figure?: LocalizedText;
}

/** কোর্স থেকে দেওয়া প্র্যাকটিস পরীক্ষা, লেকচার ধরে (EX-B05); `bestScore` null = এখনো দেয়নি */
export interface PracticeExam {
  id: string;
  courseSlug: string;
  subjectId: string;
  chapterNumber: number;
  chapterTitle: LocalizedText;
  lectureNumber: number;
  lectureTitle: LocalizedText;
  questionCount: number;
  bestScore: number | null;
}

export type Difficulty = "easy" | "medium" | "hard";

/** Question Bank-এর প্রশ্নের ধরন (FR-QB-05) */
export type QuestionKind = "creative" | "mcq" | "short" | "knowledge" | "comprehension" | "math";

/** "নিজে প্র্যাকটিস করো"-র বাছাই (Smart Filter): বিষয় → অধ্যায় → টপিক */
export interface QuestionBankSubject extends CourseSubject {
  courseSlug: string;
  chapters: { id: string; number: number; title: LocalizedText; topics: { id: string; title: LocalizedText }[] }[];
  /** "বোর্ড পরীক্ষার কাঠামো"-য় কোন ধরনের কয়টি প্রশ্ন; Admin প্রতি বিষয়ে ঠিক করেন (D-207) */
  boardCounts: Record<BoardQuestionKind, number>;
}

/** বোর্ড কাঠামোয় যে ধরনগুলো student চাইলে বাদ দিতে পারে (D-207) */
export type BoardQuestionKind = "creative" | "short" | "mcq";

/** Student নিজে বেছে যে প্র্যাকটিস দিয়েছে (EX-B05 #৪) */
export interface SelfPractice {
  id: string;
  courseSlug: string;
  subjectId: string;
  chapterNumbers: number[];
  /** "board" = বোর্ড পরীক্ষার কাঠামো */
  questions: "board" | { kind: QuestionKind; count: number }[];
  difficulties: Difficulty[];
  takenAt: string;
  /** শুধু MCQ হলে নম্বর; নইলে null */
  score: { score: number; total: number } | null;
}

// ---------- D-05 হোমওয়ার্ক ----------

export interface HomeworkFile {
  name: string;
  sizeBytes: number;
}

/** একটা হোমওয়ার্ক আর student-এর জমা (HW-B03, HW-B05)। Backend এলে `/me/homework`। */
export interface Homework {
  id: string;
  courseSlug: string;
  subjectId: string;
  title: LocalizedText;
  totalMarks: number;
  dueAt: string;
  /** শিক্ষকের দেওয়া প্রশ্ন/নির্দেশ: লেখা, PDF বা দুটোই */
  question: { text: LocalizedText | null; pdfUrl: string | null };
  /** null আর সময় পার = "জমা দাওনি" */
  submission: {
    submittedAt: string;
    files: HomeworkFile[];
    /** খাতা দেখা শেষ হলে; null = দেখা হচ্ছে। মন্তব্য শিক্ষকের নিজের ভাষায় (D-40) */
    review: { score: number; comment: string | null; hasAnnotatedScript: boolean } | null;
  } | null;
}

// ---------- D-18 আমার অগ্রগতি, D-19 ভুলের খাতা ----------

/** ভুলের খাতার একটা MCQ। সঠিক উত্তর এখানে নেই, আবার উত্তর দিলে তবেই জানা যায়। Backend এলে `/me/mistakes`। */
export interface MistakeQuestion {
  id: string;
  courseSlug: string;
  subjectId: string;
  text: LocalizedText;
  options: LocalizedText[];
  figure: LocalizedText | null;
  /** শেষবার যে ভুল option দিয়েছিল */
  myAnswer: number;
  /** কোন কোন পরীক্ষা বা প্র্যাকটিসে ভুল হয়েছে; নিজে বাছা প্র্যাকটিসে `title` null */
  sources: { id: string; kind: "exam" | "practice"; title: LocalizedText | null }[];
}

/** প্রশ্নে কী ভুল (FR-QB-19) */
export type QuestionReportReason = "answer" | "question" | "explanation" | "other";

/** একটা অধ্যায়ে student কেমন: পরীক্ষা আর প্র্যাকটিসের নম্বর মিলিয়ে; কিছুই না দিলে `percent` null */
export interface ChapterProgress {
  number: number;
  title: LocalizedText;
  percent: number | null;
  /** কয়টা পরীক্ষা আর প্র্যাকটিসের উপর ভিত্তি করে */
  testCount: number;
  /** "এই অধ্যায়টা আবার দেখো": অধ্যায়ের প্রথম লেকচার */
  firstLectureId: string | null;
}

/** এক কোর্সের অগ্রগতি (D-18)। Backend এলে `/me/progress?course=`। */
export interface CourseProgress {
  courseSlug: string;
  subjects: (CourseSubject & { chapters: ChapterProgress[] })[];
  /** প্রকাশিত লাইভ পরীক্ষার নম্বর, পুরোনোটা আগে */
  trend: { examId: string; title: LocalizedText; examDate: string; percent: number; classAveragePercent: number }[];
}

// ---------- D-07 লিডারবোর্ড ----------

/** লিডারবোর্ডের এক সারি। সমান হলে একই rank (LB-B04)। */
export interface LeaderboardEntry {
  studentId: string;
  name: string;
  rank: number;
  /** পুরো কোর্স: মোট নম্বর; পরীক্ষা অনুযায়ী: ওই পরীক্ষার নম্বর */
  score: number;
  /** পুরো কোর্স: কয়টা পরীক্ষা দিয়েছে আর গড় % */
  examsTaken?: number;
  averagePercent?: number;
  /** পরীক্ষা অনুযায়ী: কত মিনিট লেগেছে */
  minutes?: number;
}

export interface ExamLeaderboard {
  examId: string;
  title: LocalizedText;
  examDate: string;
  totalMarks: number;
  highestScore: number;
  entries: LeaderboardEntry[];
}

/** একটা কোর্সের লিডারবোর্ড (LB-B01–B03): পুরো কোর্স আর প্রকাশিত পরীক্ষাগুলো, নতুনটা আগে */
export interface CourseLeaderboard {
  courseSlug: string;
  /** এই login করা student; তার সারি না থাকলে অংশ নেয়নি */
  studentId: string;
  publishedExamCount: number;
  entries: LeaderboardEntry[];
  exams: ExamLeaderboard[];
}

/** D-15 লাইভ ক্লাসের চ্যাট (LC-B07): me = নিজের মেসেজ (border), teacher = শিক্ষক (আলাদা রং, "শিক্ষক") */
export type LiveChatRole = "student" | "teacher" | "me";

/** Backend এলে Socket.IO-র মেসেজ; student-এর লেখা server-এ মোবাইল নম্বর ঢেকে আসবে (LC-B10) */
export interface LiveChatMessage {
  id: string;
  author: string;
  role: LiveChatRole;
  text: string;
  /** "শিক্ষককে প্রশ্ন" চালু করে পাঠানো (LC-B08) */
  question: boolean;
  /** কার মেসেজের উত্তর (নাম, "@নাম" দেখায়, LC-B09) */
  replyTo?: string;
}

/** C-02: bKash (সাথে সাথে) বা ম্যানুয়াল (Admin যাচাই করেন, FR-PAY-03) */
export type PaymentMethod = "bkash" | "manual";

/**
 * অর্ডারের অবস্থা (PU-B10–B15): checking = bKash-এর উত্তর এখনো আসেনি (ব্যর্থ দেখায় না); reviewing = ম্যানুয়াল
 * তথ্য জমা, Admin দেখছেন; paid = সফল; rejected = ম্যানুয়াল মেলেনি; failed = bKash-এ হয়নি; expired = সময় শেষ;
 * needsProof = অর্ডার হয়েছে, টাকার তথ্য বাকি; activating = টাকা মিলেছে, কোর্স কয়েক সেকেন্ডে চালু; cancelled = টাকা ভুল
 * করে মেলানো হয়েছিল, পরে বাতিল
 */
export type PaymentStatus =
  | "checking"
  | "reviewing"
  | "paid"
  | "rejected"
  | "failed"
  | "expired"
  | "needsProof"
  | "activating"
  | "cancelled";

/** ম্যানুয়াল পেমেন্টের প্রমাণ: তিনটার যেকোনো একটা (PU-B09) */
export type ManualProofKind = "transactionId" | "sender" | "lastDigits";

/** Mock-এর অর্ডার (cookie-তে)। Page যা দেখে তা `lib/buying.ts`-এর `StudentOrder`। */
export interface PaymentOrder {
  /** অর্ডার নম্বর, যেমন "AC-1024" */
  id: string;
  courseSlugs: string[];
  amount: number;
  method: PaymentMethod;
  status: PaymentStatus;
  /** ISO */
  createdAt: string;
  /** ম্যানুয়াল তথ্য শেষ কখন জমা (মেলেনি হলে আবার জমা দিলে বদলায়); ISO */
  submittedAt: string | null;
  /** bKash-এর Transaction ID (সফল হলে) */
  transactionId: string | null;
  proof: { kind: ManualProofKind; value: string } | null;
  /** Admin-এর লেখা, মেলেনি হলে (PU-B14) */
  rejectReason: LocalizedText | null;
}

// ---------- ই-বুক (P-13) ----------

/** "ফ্রি" = সবাই পড়ে (ডাউনলোডে login); "কোর্সের সাথে" = নির্দিষ্ট কোর্স কিনলে */
export type EbookAccess = "free" | "course";

/** Backend এলে `/ebooks`; Admin যোগ করেন (FR-WEB) */
export interface Ebook {
  id: string;
  slug: string;
  title: LocalizedText;
  gradeSlug: string;
  /** `ebookSubjects`-এর key */
  subjectKey: string;
  pageCount: number;
  access: EbookAccess;
  /** "কোর্সের সাথে" হলে কোন কোর্স কিনলে পাওয়া যায় */
  courseSlugs: string[];
  /** Admin ডাউনলোড বন্ধ রাখতে পারেন */
  downloadable: boolean;
  /** PDF-এর ঠিকানা (mock-এ একটা নমুনা) */
  pdfUrl: string;
}

// ---------- নীতিমালা (P-14–P-16) ----------

export type PolicyKey = "privacy" | "refund" | "terms";

/** একটা নীতির লেখা; Admin লেখেন। `published: false` হলে "শিগগিরই আসছে" */
export interface PolicyDocument {
  key: PolicyKey;
  published: boolean;
  /** ISO তারিখ */
  updatedAt: string;
  summary: LocalizedText[];
  /** `linkTo`: লাইনের শেষে আরেকটা নীতির link (যেমন শর্তাবলিতে "টাকা ফেরতের নিয়ম: রিফান্ড নীতি") */
  sections: { id: string; title: LocalizedText; points: (LocalizedText & { linkTo?: PolicyKey })[] }[];
}

// ---------- যোগাযোগ (P-17) ----------

export type ContactTopic = "course" | "payment" | "login" | "refund" | "other";

// ---------- নোটিফিকেশন (D-13; নোটিশ এখন এর ভেতরে, spec 11 Dec) ----------

export type NotificationKind =
  | "live-class"
  | "result"
  | "notice"
  | "homework-graded"
  | "homework-due"
  | "routine-change"
  | "payment"
  | "recording"
  | "new-exam";

/** নোটিশের পুরো পাতা (আগের D-14): লেখা, link, ছবি, ফাইল, জরুরি, বদলানোর সময় */
export interface NoticeContent {
  author: Notice["author"];
  body: LocalizedText;
  urgent: boolean;
  /** বদলানো হলে কখন (ISO) */
  editedAt: string | null;
  links: { label: LocalizedText; href: string }[];
  imageUrl: string | null;
  file: { name: string; sizeBytes: number; url: string } | null;
}

/** Backend এলে `/me/notifications`; student শুধু নিজের কোর্সের আর "সবার জন্য" নোটিশ পায় */
export interface AppNotification {
  id: string;
  kind: NotificationKind;
  title: LocalizedText;
  /** নিচের লাইন ("পদার্থবিজ্ঞান ১ম পত্র · ভেক্টর"); নোটিশে লেখক আর কোর্স থেকে UI বানায় */
  detail: LocalizedText | null;
  createdAt: string;
  read: boolean;
  /** চাপলে কোথায় (নোটিশে পুরো পাতা) */
  href: string;
  /** শুধু চলমান লাইভ ক্লাসে "ক্লাসে ঢোকো" */
  joinHref: string | null;
  notice: NoticeContent | null;
}

// ---------- D-16 দাগানো খাতা ----------

/** শিক্ষকের লাল দাগ; অবস্থান পাতার % (০–১০০), যাতে যেকোনো zoom-এ ঠিক জায়গায় থাকে */
export type ScriptMark =
  | { kind: "tick" | "cross"; x: number; y: number }
  | { kind: "underline"; x: number; y: number; width: number }
  | { kind: "circle"; x: number; y: number; width: number; height: number }
  | { kind: "score"; x: number; y: number; value: number };

/** নম্বর দেওয়া গোল চিহ্নের মন্তব্য; লেখা শিক্ষকের নিজের ভাষায় (D-40) */
export interface ScriptComment {
  number: number;
  x: number;
  y: number;
  text: string;
}

export interface ScriptPage {
  number: number;
  imageUrl: string;
  /** এই পাতায় কোন CQ প্রশ্নের উত্তর (পরীক্ষায় নম্বরের তালিকায় highlight) */
  questionNumber: number | null;
  marks: ScriptMark[];
  comments: ScriptComment[];
}

/** একটা খাতা: পরীক্ষার CQ বা হোমওয়ার্ক। Backend এলে `/me/scripts/:kind/:id`; শুধু যার খাতা সে পায় */
export interface MarkedScript {
  kind: "exam" | "homework";
  id: string;
  courseSlug: string;
  title: LocalizedText;
  /** "reviewed" = দাগ ও নম্বর আছে; "pending" = শুধু জমা দেওয়া খাতা; "gone" = পুরোনো খাতা মুছে গেছে (নম্বর থাকে) */
  status: "reviewed" | "pending" | "gone";
  submittedAt: string;
  reviewedAt: string | null;
  score: number | null;
  totalMarks: number;
  /** শুধু পরীক্ষায় */
  questions: { number: number; score: number; totalMarks: number }[] | null;
  teacherComment: string | null;
  teacherName: LocalizedText | null;
  pages: ScriptPage[];
  /** দাগসহ PDF */
  pdfUrl: string | null;
}

// ---------- D-17 কোর্সে রিভিউ ----------

/** Student-এর নিজের রিভিউ (প্রতি কোর্সে একটা, RV-B05)। Backend এলে `/me/courses/:slug/review` */
export interface MyCourseReview {
  courseSlug: string;
  rating: 1 | 2 | 3 | 4 | 5;
  /** ঐচ্ছিক, সর্বোচ্চ ৫০০ অক্ষর; নিজের ভাষায় (D-40) */
  text: string;
  /** "আমার নাম ও ছবি দেখিও না" → public page-এ "একজন শিক্ষার্থী" (RV-B04) */
  anonymous: boolean;
  /** শেষ কবে পাঠানো/বদলানো (ISO) */
  updatedAt: string;
}

// ---------- প্রশ্নব্যাংকের staff (Q-01–Q-08) ----------

/** Staff-এর role (SRS 2.7); Guardian role নেই। Student আলাদা (`AuthStatus`)। */
export type StaffRole = "superAdmin" | "subAdmin" | "teacher" | "editor";

/**
 * প্রশ্নব্যাংকের কোন কাজ করতে পারে (FR-ROLE-19–23)। Super Admin-এর সব; বাকিদের যেটা Super Admin দেন।
 * Permission না থাকলে sidebar-এ সেই menu লুকানো, page খুললে ড্যাশবোর্ডে ফেরত।
 */
export type QbPermission =
  | "addQuestion" //  হাতে লেখা, Excel থেকে যোগ, ফেরত আসা ঠিক করা
  | "aiImport" //     AI দিয়ে প্রশ্ন যোগ (Q-06)
  | "approve" //      অনুমোদন (Q-04)
  | "reports" //      শিক্ষার্থীদের বলা ভুল প্রশ্ন (Q-05)
  | "papers" //       প্রশ্নপত্র (Q-07)
  | "topics" //       অধ্যায়, টপিক, প্রশ্নের ধরন (Q-08)
  | "aiUsage"; //     AI-এর ব্যবহার (Q06-Cost)

export interface StaffUser extends Omit<AuthUser, "mascot"> {
  role: StaffRole;
  permissions: QbPermission[];
  /**
   * যে বিষয়গুলোতে কাজ করতে পারেন: Teacher-এর = তাঁকে দেওয়া course-এর বিষয় (client, 21 Dec: অন্য course-এর প্রশ্নে
   * তাঁর দরকার নেই)। না থাকলে সব বিষয়।
   */
  subjectIds?: string[];
}

/** Q-01 ড্যাশবোর্ডের সংখ্যার card (নিজের প্রশ্ন; Super Admin-এর আলাদা overview QB-5-এ) */
export interface QbMyCounts {
  /** অনুমোদনকারী ফেরত দিয়েছেন, ঠিক করা বাকি */
  returned: number;
  /** লেখা শেষ হয়নি */
  drafts: number;
  /** অনুমোদনের অপেক্ষায় */
  pending: number;
  /** শিক্ষার্থীরা ভুল জানিয়েছে (নিজের দায়িত্বে) */
  reports: number;
}

/** Q-06: বইয়ের পাতা কীভাবে এল — ছবি/স্ক্রিনশট, PDF, ফোনে স্ক্যান */
export type QbAiSource = "images" | "pdf" | "scan";

/** Q-06: AI যে পাতা পড়তে পারেনি, আর কেন */
export interface QbAiUnreadPage {
  page: number;
  reason: "blurry" | "noQuestions";
}

/** AI দিয়ে প্রশ্ন যোগের একটা কাজ (Q-06): এক ফাইল বা কয়েকটা ছবি */
export interface QbAiJob {
  id: string;
  source: QbAiSource;
  /** "[বইয়ের নাম].pdf"; ছবি বা স্ক্যান হলে খালি (নাম "৪টি স্ক্রিনশট" লেখা থেকে) */
  fileName: string;
  pageFrom: number;
  pageTo: number;
  /** কে দিয়েছেন */
  by: { id: string; name: string; role: StaffRole };
  /** কবে দিয়েছেন (ISO) */
  at: string;
  /** "এখনই" (সীমা দ্বিগুণ খরচ) */
  urgent: boolean;
  /**
   * reading = AI পড়ছে; review = পড়া শেষ, মানুষের দেখা বাকি;
   * saved = Super Admin সেভ করেছেন; sent = অনুমোদনে পাঠানো হয়েছে (Q-04)
   */
  status: "reading" | "review" | "saved" | "sent";
  /** পড়া শেষ হয়েছে কয় পাতা */
  pagesDone: number;
  /** এ পর্যন্ত কয়টা প্রশ্ন তৈরি */
  questionsMade: number;
  /** AI মিলিয়ে দেখেছে, সব ঠিক */
  okCount: number;
  /** সন্দেহ আছে, মানুষকে দেখতে হবে */
  checkCount: number;
  /** পড়া যায়নি এমন পাতা (নতুন ছবি দেওয়া বা বাদ দেওয়া বাকি) */
  unread: QbAiUnreadPage[];
  /** সেভ বা পাঠানো শেষ হলে: কয়টা গেল, কয়টা বাকি থাকল, কয়টা বাদ */
  result: { saved: number; left: number; removed: number } | null;
}

/** Q-06 AI-এর ব্যবহার (Super Admin, wireframe Q06-Cost): AI provider-এর subscription-এর সীমা থেকে, টাকায় না (D-251) */
export interface QbAiUsage {
  plan: string;
  /** নতুন মাস কবে শুরু (ISO) */
  resetsAt: string;
  /** এ মাসে সীমার কত % ব্যবহার হয়েছে */
  usedPercent: number;
  pagesRead: number;
  questionsMade: number;
  questionsSaved: number;
  people: { id: string; name: string; role: StaffRole; pages: number; questions: number; percent: number }[];
}

/** প্রশ্নের ধরন (ছাঁচ)। পরে Super Admin ধরন যোগ/বন্ধ করবেন (Q08-Types)। MCQ আর সৃজনশীল ছাড়া বাকিগুলো "প্রশ্ন + উত্তর"। */
/**
 * প্রশ্নের ধরন। প্রথম পাঁচটা আগে থেকে; Q-03 (Q3-1) থেকে আরও চারটা (wireframe Q03-Types):
 * multi = বহুপদী সমাপ্তিসূচক, shared = অভিন্ন তথ্যভিত্তিক, math = গাণিতিক সমস্যা, trueFalse = সত্য/মিথ্যা।
 * Backend-এ ধরন একটা table (Q-08-এ Super Admin চালু/বন্ধ করেন); এই নামগুলো তার id।
 */
export type QbQuestionType = "mcq" | "short" | "knowledge" | "comprehension" | "cq" | "multi" | "shared" | "math" | "trueFalse";

/** শ্রেণি → বিষয় → অধ্যায় → টপিক (Q-08-এ Super Admin সাজান) */
export interface QbCatalog {
  classes: { id: string; name: string }[];
  subjects: { id: string; classId: string; name: string; chapters: { id: string; name: string; topics: { id: string; name: string }[] }[] }[];
}

/** Q-08 প্রশ্নের ধরনের সারি। শুরুর ধরনে `name`/`template` null (UI-র লেখা থেকে); Super Admin-এর যোগ করায় নিজের লেখা */
export interface QbTypeRow {
  id: string;
  custom: boolean;
  name: string | null;
  template: string | null;
  enabled: boolean;
  /** এই ধরনে bank-এ কয়টা প্রশ্ন (থাকলে মোছা যায় না, শুধু বন্ধ) */
  count: number;
}

/** লেখা চলছে বা ফেরত আসা প্রশ্ন (এডিট করা যায় এমন রূপ; API-র প্রশ্নের খসড়া) */
export interface QbEditableQuestion {
  id: string;
  type: QbQuestionType;
  /** প্রশ্ন (সৃজনশীলে উদ্দীপক) */
  text: string;
  /** MCQ: ৪টা অপশন (ক–ঘ) */
  options: string[];
  /** MCQ: সঠিক অপশনের index; না বাছা হলে null */
  answer: number | null;
  /** MCQ-এ ব্যাখ্যা, সংক্ষিপ্তে উত্তর */
  explanation: string;
  /** সৃজনশীল: ক, খ, গ, ঘ অংশের প্রশ্ন */
  parts: string[];
  classId: string;
  subjectId: string;
  chapterId: string;
  /** টপিক বাছা না হলে null */
  topicId: string | null;
}

/** অনুমোদনকারী ফেরত দিয়েছেন (Q04-Return) */
export interface QbReturnedQuestion extends QbEditableQuestion {
  reason: string;
  returnedBy: { name: string; role: StaffRole };
  /** ISO */
  returnedAt: string;
}

/** লেখা শেষ হয়নি */
export interface QbDraftQuestion extends QbEditableQuestion {
  /** শেষ কবে লেখা (ISO) */
  updatedAt: string;
}

/** Q-01 Super Admin-এর overview (spec ৩.২); backend এলে `GET /qb/overview` */
export interface QbOverview {
  pending: number;
  reports: number;
  approved: number;
  addedThisMonth: number;
  aiUsage: { percent: number; /** নতুন মাস শুরু (ISO) */ resetsAt: string };
  papers: { papers: number; onlineExams: number; students: number; topChapter: string };
  bySubject: { subjectId: string; name: string; count: number }[];
  lowChapters: { chapterId: string; name: string; subject: string; count: number }[];
  contributors: { id: string; name: string; role: StaffRole; thisMonth: number; returned: number }[];
  /** এ মাসে যোগের ভাগ (%) */
  sources: { ai: number; manual: number; excel: number };
  /** অনুমোদনে গড় সময় (দিন) */
  avgApprovalDays: number;
  /** ফেরতের হার (%) */
  returnRate: number;
  /** শিক্ষার্থীদের বলা ভুল, খোলা */
  openReports: number;
}

export type QbDifficulty = "easy" | "medium" | "hard";
/** প্রশ্নের অবস্থা: অনুমোদিত, অপেক্ষায়, খসড়া, ফেরত এসেছে, শিক্ষার্থী ভুল জানিয়েছে */
export type QbStatus = "approved" | "pending" | "draft" | "returned" | "reported";
export type QbSource = "ai" | "manual" | "excel";

/** Q-02 সব প্রশ্ন: bank-এর একটা প্রশ্ন (API-র প্রশ্ন; `GET /qb/questions`) */
export interface QbBankQuestion extends QbEditableQuestion {
  /** বোর্ডের id; বোর্ডের প্রশ্ন না হলে null */
  board: string | null;
  year: number | null;
  difficulty: QbDifficulty;
  status: QbStatus;
  source: QbSource;
  addedBy: { id: string; name: string; role: StaffRole };
  /** ISO */
  addedAt: string;
  approvedBy: { name: string; role: StaffRole } | null;
  approvedAt: string | null;
  /** কয়টা পরীক্ষা/প্রশ্নপত্রে ব্যবহার হয়েছে */
  usedInExams: number;
  /** টপিকের ভেতরে ক্রম (Q02-Order) */
  order: number;
  /** Q-08-এর নিজের বানানো ধরনে লেখা হলে সেই ধরন (`type` তখন "short") */
  customType?: { id: string; name: string };
}

// ---------- Q-04 অনুমোদন ----------

/** অনুমোদনের প্রশ্নের যে ঘর বদলাতে পারে (বদলানো প্রশ্নে "কী বদলেছে") */
export type QbReviewField = "text" | "options" | "answer" | "explanation" | "parts";

/** প্রশ্নের লেখা অংশ (সব HTML, লেখার ঘরের মতো — `src/lib/qb-rich.ts`) */
export interface QbReviewContent {
  text: string;
  options: string[];
  answer: number | null;
  explanation: string;
  parts: string[];
}

/** Q-04: অনুমোদনের অপেক্ষায় একটা আলাদা প্রশ্ন (হাতে লেখা বা Q-01 থেকে পাঠানো) */
export interface QbReviewQuestion extends QbReviewContent {
  id: string;
  type: QbQuestionType;
  classId: string;
  subjectId: string;
  chapterId: string;
  topicId: string;
  board: string | null;
  year: number | null;
  difficulty: QbDifficulty;
  sentBy: { id: string; name: string; role: StaffRole };
  /** ISO */
  sentAt: string;
  /** আগে অনুমোদিত প্রশ্নের বদল হলে এখন যা চলছে (D-245: অনুমোদন পর্যন্ত শিক্ষার্থীরা এটাই দেখে); নতুন হলে null */
  before: (QbReviewContent & { changed: QbReviewField[] }) | null;
}

/** AI যা মিলিয়ে দেখেছে (Q04-Batch); `option` = কোন অপশন (০ = ক) */
export type QbBatchCheck =
  | { kind: "answerMatch"; ok: true }
  | { kind: "answerMismatch"; ok: false; option: number }
  | { kind: "solutionAi"; ok: false }
  | { kind: "solutionBook"; ok: true }
  | { kind: "notInBank"; ok: true }
  | { kind: "similarInBank"; ok: false }
  | { kind: "blurry"; ok: false; option: number };

/** AI ব্যাচের একটা প্রশ্ন (বই থেকে পড়া) */
export interface QbBatchItem extends QbReviewContent {
  id: string;
  /** বইয়ে প্রশ্নের নম্বর */
  no: number;
  /** বইয়ের কোন পাতায় */
  page: number;
  type: QbQuestionType;
  topicId: string;
  board: string | null;
  year: number | null;
  difficulty: QbDifficulty;
  /** সমাধান AI-এর লেখা (বইয়ে নেই) — "AI সলিউশন" চিহ্ন (D-247) */
  aiSolution: boolean;
  checks: QbBatchCheck[];
  /** bank-এ প্রায় একই প্রশ্ন */
  similar: { text: string; board: string | null; year: number | null; status: QbStatus; score: number } | null;
}

/** Q-04: AI ব্যাচ — এক ফাইলের কয়েক পাতা থেকে পড়া প্রশ্ন, একসাথে অনুমোদন (Q04-Batch) */
export interface QbReviewBatch {
  id: string;
  fileName: string;
  pageFrom: number;
  pageTo: number;
  classId: string;
  subjectId: string;
  chapterId: string;
  sentBy: { id: string; name: string; role: StaffRole };
  sentAt: string;
  items: QbBatchItem[];
}

// ---------- Q-05 শিক্ষার্থীদের বলা ভুল ----------

/** শিক্ষার্থী কী ভুল বলেছে (student-এর "ভুল জানাও"-এর বাছাই) */
export type QbReportKind = "answer" | "explanation" | "question" | "option" | "spelling" | "other";

/** একজন শিক্ষার্থীর জানানো ভুল (`POST /qb/questions/:id/reports`) */
export interface QbStudentReport {
  id: string;
  /** শিক্ষার্থীর ID (নাম না) */
  studentId: string;
  kind: QbReportKind;
  /** শিক্ষার্থী যা লিখেছে (না লিখলে খালি) */
  note: string;
  /** ISO */
  at: string;
}

/** কী হলো: নিজে ঠিক করা (বদলসহ), বা "ভুল নেই" (কারণ শিক্ষার্থীরা দেখে) */
export type QbReportResolution =
  | {
      kind: "fixed";
      by: { id: string; name: string; role: StaffRole };
      at: string;
      /** যারা জানিয়েছে তাদের notification গেছে কিনা */
      notified: boolean;
      /** Super Admin ছাড়া কেউ ঠিক করলে Q-04-এ অনুমোদনের অপেক্ষায় (ততক্ষণ আগেরটা চলে, D-245) */
      awaitingApproval: boolean;
      /** ঠিক করার আগের লেখা */
      before: QbReviewContent;
      changed: QbReviewField[];
    }
  | { kind: "noError"; by: { id: string; name: string; role: StaffRole }; at: string; note: string };

/** Q-05: শিক্ষার্থীরা ভুল জানিয়েছে এমন প্রশ্ন (`GET /qb/reports`); লেখা = এখনকার (ঠিক করা হলে নতুন) */
export interface QbReportedQuestion extends QbReviewContent {
  id: string;
  type: QbQuestionType;
  classId: string;
  subjectId: string;
  chapterId: string;
  topicId: string;
  addedBy: { id: string; name: string; role: StaffRole };
  /** নতুনটা আগে */
  reports: QbStudentReport[];
  /** ঠিক করার দায়িত্ব (শুরুতে যিনি যোগ করেছেন, D-245; বদলানো যায়) */
  owner: { id: string; name: string; role: StaffRole };
  /** null = ঠিক করা বাকি */
  resolution: QbReportResolution | null;
  /** আগের ঠিক করা Q-04 থেকে ফেরত এসেছে (আবার ঠিক করা বাকি): কারণের code, লেখা, কে, কবে; না হলে null */
  returned: { why: string[]; note: string; by: { name: string; role: StaffRole }; at: string } | null;
}

// ---------- Q-07 প্রশ্নপত্র ----------

/** এক ধরনের প্রশ্ন কয়টা (Q07-Rules-এর "কেমন প্রশ্ন"-এর একটা সারি) */
export interface QbPaperTypeRule {
  type: QbQuestionType;
  count: number;
  /** প্রতিটায় নম্বর */
  marks: number;
  /** সৃজনশীল: কয়টার উত্তর দিতে হবে (না হলে null = সবগুলো) */
  answer: number | null;
}

/** প্রশ্নপত্রের নিয়ম (`POST /qb/papers` — system bank থেকে বাছে) */
export interface QbPaperRules {
  classId: string;
  subjectId: string;
  chapterIds: string[];
  /** বাছা টপিক (খালি = বাছা অধ্যায়ের সব টপিক) */
  topicIds: string[];
  types: QbPaperTypeRule[];
  /** কঠিনতার ভাগ (%), যোগফল ১০০ */
  mix: { easy: number; medium: number; hard: number };
  /** আমার আগের পরীক্ষায় আসা প্রশ্ন বাদ */
  skipMine: boolean;
  /** বোর্ডের প্রশ্ন আগে */
  boardFirst: boolean;
  /** প্রতি টপিক থেকে অন্তত একটা */
  eachTopic: boolean;
}

/** প্রশ্নপত্রে যাওয়ার মতো bank-এর প্রশ্ন (অনুমোদিত; লেখা HTML) */
export interface QbPaperQuestion extends QbReviewContent {
  id: string;
  type: QbQuestionType;
  subjectId: string;
  chapterId: string;
  topicId: string;
  difficulty: QbDifficulty;
  board: string | null;
  year: number | null;
}

/** প্রশ্নপত্রের একটা অংশ (MCQ, সৃজনশীল …): বাছা প্রশ্নের id, ক্রমে */
export interface QbPaperSection {
  type: QbQuestionType;
  marks: number;
  answer: number | null;
  ids: string[];
  /** "বদলে দিন" বা নিবিড়ে বদলানো (চিহ্ন দেখায়) */
  replaced: string[];
}

/** অনলাইন পরীক্ষার ফল কখন */
export type QbExamResultWhen = "instant" | "afterEnd" | "manual";

/** অনলাইন পরীক্ষা (Q07-Publish); প্রকাশে প্রশ্নপত্রের কপি রাখা হয় (D-250) */
export interface QbOnlineExam {
  status: "draft" | "published";
  name: string;
  batchId: string;
  /** "2026-12-22" (বাংলাদেশের দিন) */
  date: string;
  /** "10:00" */
  start: string;
  /** মিনিট */
  duration: number;
  /** শুরুর কত মিনিট পর পর্যন্ত শুরু করা যায় */
  late: number;
  result: QbExamResultWhen;
  negative: boolean;
  shuffle: boolean;
  scriptUpload: boolean;
}

/** তৈরি প্রশ্নপত্র (mock-এ একটাই খসড়া; backend-এ `GET /qb/papers/:id`) */
export interface QbPaper {
  title: string;
  rules: QbPaperRules;
  sections: QbPaperSection[];
  answerKey: boolean;
  sets: boolean;
  exam: QbOnlineExam | null;
}

/** কোন ব্যাচের শিক্ষার্থীরা পরীক্ষা দেবে */
export interface QbExamBatch {
  id: string;
  name: string;
  students: number;
}
