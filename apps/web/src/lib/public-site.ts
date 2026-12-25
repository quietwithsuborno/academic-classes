import type {
  Banner,
  Course,
  CourseChapter,
  CourseDetail,
  CourseRoutine,
  FaqItem,
  Grade,
  HeroContent,
  LocalizedText,
  Mentor,
  PolicyDocument,
  PolicyKey,
  SiteDisplay,
  Stat,
} from "@/lib/types";
import type { Locale } from "@/i18n/config";
import { displayDefaults, openQuestionConfig, routes, siteConfig, type SocialKey, whatsappUrl } from "@/config/site";
import { deliveryOf } from "@/lib/display";
import { localize } from "@/lib/localized";
import { loadPublic, type Loaded } from "./api/public";
import type { paths } from "./api/schema";
import { usesApi } from "./api/session";
import { getMockBanners, getMockCourseListBanners } from "./mock-data/banners";
import { getMockCourseDetail, getMockCourseRoutine, getMockRelatedCourses } from "./mock-data/course-details";
import { getMockCourses } from "./mock-data/courses";
import { getMockFaqs } from "./mock-data/faqs";
import { getMockGrades } from "./mock-data/grades";
import { getMockHeroContent } from "./mock-data/hero";
import { getMockMentor, getMockMentors } from "./mock-data/mentors";
import { getMockPolicy } from "./mock-data/policies";
import { getMockStats } from "./mock-data/stats";

// Public site-এর page-গুলোর একমাত্র দরজা (ধাপ ২-৪): `API_ORIGIN` থাকলে আসল তথ্য, না থাকলে (Vercel-এর demo) mock।
// তালিকা null = API থেকে আনা যায়নি; ফাঁকা তালিকা = সত্যিই কিছু নেই। Page দুটোকে আলাদা দেখায়।

type ApiCourse = paths["/api/v1/courses"]["get"]["responses"]["200"]["content"]["application/json"]["courses"][number];
type ApiMentor = paths["/api/v1/mentors"]["get"]["responses"]["200"]["content"]["application/json"]["mentors"][number];
export type ApiCourseDetail =
  paths["/api/v1/courses/{slug}"]["get"]["responses"]["200"]["content"]["application/json"];
export type ApiSyllabus =
  paths["/api/v1/courses/{slug}/syllabus"]["get"]["responses"]["200"]["content"]["application/json"];

const dataOf = <T>(loaded: Loaded<T>): T | null => (loaded.state === "ok" ? loaded.data : null);

/** শিক্ষার্থীর রিভিউ আর মতামত API-তে আসে ধাপ ৬-এ; ততদিন আসল site-এ বানানো রিভিউ দেখানো যায় না */
export const showsReviews = () => !usesApi();

/** কেনা এখনো mock (ধাপ ৩), আর সে চেনে শুধু নমুনার কোর্সগুলো; Admin-এর নতুন কোর্স এখনো কেনা যায় না */
export const canBuy = (courseSlug: string) =>
  !usesApi() || getMockCourses().some((course) => course.slug === courseSlug);

// ---------- "যা দেখাবে" ----------

/** Admin কী দেখাতে চান (G-25)। যে অংশ এই file থেকেই আসে (banner, সংখ্যা, প্রশ্নোত্তর…) তার সুইচ এখানেই মানা হয়। */
export async function getDisplay(): Promise<SiteDisplay> {
  if (!usesApi()) return displayDefaults;
  return dataOf(await loadPublic("/api/v1/site"))?.display ?? displayDefaults;
}

// ---------- শ্রেণি আর কোর্স ----------

export async function getGrades(): Promise<Grade[] | null> {
  if (!usesApi()) return getMockGrades();
  const answer = dataOf(await loadPublic("/api/v1/grades"));
  return answer && answer.grades.map(({ icon, ...grade }, sortOrder) => ({ ...grade, iconUrl: icon?.url ?? null, sortOrder }));
}

const toCourse = (course: ApiCourse, lectureCount: number, layout: ApiSyllabus["layout"] | undefined): Course => ({
  id: course.id,
  slug: course.slug,
  gradeSlug: course.grade.slug,
  gradeName: course.grade.name,
  title: course.title,
  imageUrl: course.image.url,
  price: course.priceTaka,
  lectureCount,
  deliveryType: layout && deliveryOf(layout),
  rating: 0,
  enrolledCount: 0,
});

async function loadCourses() {
  const [courses, totals] = await Promise.all([loadPublic("/api/v1/courses"), loadPublic("/api/v1/course-totals")]);
  const answer = dataOf(courses);
  if (!answer) return null;
  const totalOf = new Map(dataOf(totals)?.courses.map((total) => [total.courseId, total]));
  return answer.courses.map((course) => {
    const total = totalOf.get(course.id);
    return { course: toCourse(course, total?.lectures ?? 0, total?.layout), mentorIds: course.mentorIds };
  });
}

export async function getCourses(): Promise<Course[] | null> {
  if (!usesApi()) return getMockCourses();
  return (await loadCourses())?.map(({ course }) => course) ?? null;
}

export async function getCoursesOfMentor(mentor: Mentor): Promise<Course[] | null> {
  if (!usesApi())
    return getMockCourses().filter((course) => getMockCourseDetail(course.slug)?.detail.mentorSlugs.includes(mentor.slug));
  const courses = await loadCourses();
  return courses && courses.filter(({ mentorIds }) => mentorIds.includes(mentor.id)).map(({ course }) => course);
}

export async function getRelatedCourses(course: Course, limit: number): Promise<Course[]> {
  if (!usesApi()) return getMockRelatedCourses(course, limit);
  const courses = (await getCourses()) ?? [];
  return courses.filter((item) => item.gradeSlug === course.gradeSlug && item.id !== course.id).slice(0, limit);
}

export type CoursePageData = {
  /** `course.slug` সবসময় এখনকার ঠিকানা; পুরোনো ঠিকানায় এলে page সেখানে পাঠায় */
  course: Course;
  detail: CourseDetail;
  /** সময় পড়তে পারে, তাই `await connection()`-এর পরে ডাকা */
  getRoutine: () => CourseRoutine | null;
  /** সিলেবাস আলাদা আসে; না এলে বাকি page তবু চলে */
  syllabusFailed: boolean;
};

export async function getCoursePage(slug: string): Promise<Loaded<CoursePageData>> {
  if (!usesApi()) {
    const found = getMockCourseDetail(slug);
    if (!found) return { state: "missing" };
    return { state: "ok", data: { ...found, getRoutine: () => getMockCourseRoutine(found.detail), syllabusFailed: false } };
  }

  const [answer, syllabusAnswer, mentors] = await Promise.all([
    loadPublic("/api/v1/courses/{slug}", slug),
    loadPublic("/api/v1/courses/{slug}/syllabus", slug),
    getMentors(),
  ]);
  if (answer.state !== "ok") return answer;
  return { state: "ok", data: toCoursePage(answer.data, dataOf(syllabusAnswer), mentors) };
}

/** API-র উত্তর থেকে page-এর তথ্য; admin-এর "যেমন দেখাবে"-ও এটা দিয়ে, তাই দুটো একই রকম। */
export function toCoursePage(course: ApiCourseDetail, syllabus: ApiSyllabus | null, mentors: Mentor[] | null): CoursePageData {
  const { description, image, overviewVideoId, features, faqs, display, mentorIds } = course;
  const chapters = syllabus ? toChapters(syllabus) : [];
  const slugOf = new Map(mentors?.map((mentor) => [mentor.id, mentor.slug]));
  return {
    course: toCourse(course, chapters.reduce((sum, chapter) => sum + chapter.lectures.length, 0), syllabus?.layout),
    detail: {
      courseSlug: course.slug,
      description,
      bannerUrl: image.url,
      overviewVideoUrl: overviewVideoId,
      deliveryType: deliveryOf(syllabus?.layout ?? 1),
      layout: syllabus?.layout ?? 1,
      features,
      reviewCount: 0,
      chapters,
      mentorSlugs: mentorIds.flatMap((id) => slugOf.get(id) ?? []),
      ratingBreakdown: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
      reviews: [],
      faqs: faqs.map((faq, sortOrder) => ({ ...faq, id: `faq-${sortOrder + 1}`, sortOrder })),
      display,
    },
    getRoutine: () => syllabus && toRoutine(syllabus),
    syllabusFailed: !syllabus,
  };
}

const toChapters = ({ subjects }: ApiSyllabus): CourseChapter[] =>
  subjects.flatMap((subject) =>
    subject.chapters.map((chapter) => ({
      id: chapter.id,
      subjectId: subject.id,
      title: chapter.title,
      lectures: chapter.lectures.map(({ id, title, isFree, parts, durationSeconds, topics }) => ({
        id,
        title,
        isFree,
        topics,
        partCount: parts,
        durationMinutes: durationSeconds && Math.max(1, Math.round(durationSeconds / 60)),
        hasPracticeExam: false,
      })),
    }))
  );

/** তারিখ ধরে খোলা কোর্সে কোন লেকচার কবে। লাইভ ক্লাসের রুটিন আসে ক্লাসের সাথে, পরের ধাপে। */
function toRoutine({ subjects }: ApiSyllabus): CourseRoutine | null {
  const items = subjects.flatMap(({ chapters }) =>
    chapters.flatMap(({ lectures }) =>
      lectures.flatMap(({ id, title, opensAt }) =>
        opensAt ? [{ id, title, startsAt: opensAt, kind: "lecture-release" as const }] : []
      )
    )
  );
  return items.length > 0 ? { updatedAt: null, pdfUrl: null, items } : null;
}

// ---------- মেন্টর ----------

const toMentor = (mentor: ApiMentor, sortOrder: number): Mentor => ({
  id: mentor.id,
  slug: mentor.slug,
  name: mentor.name,
  subject: mentor.subject.name,
  subjectSlug: mentor.subject.slug,
  university: mentor.university,
  photoUrl: mentor.photo.url,
  sortOrder,
});

/** যাঁরা লুকানো নন, Admin-এর ক্রমে */
export async function getMentors(): Promise<Mentor[] | null> {
  if (!usesApi()) return getMockMentors();
  return dataOf(await loadPublic("/api/v1/mentors"))?.mentors.map(toMentor) ?? null;
}

export async function getMentor(slug: string): Promise<Loaded<Mentor>> {
  if (!usesApi()) {
    const mentor = getMockMentor(slug);
    return mentor ? { state: "ok", data: mentor } : { state: "missing" };
  }
  const answer = await loadPublic("/api/v1/mentors/{slug}", slug);
  if (answer.state !== "ok") return answer;
  const { bio, teachingSince, introVideoId, facebookUrl, youtubeUrl, education, experience } = answer.data;
  return {
    state: "ok",
    data: {
      ...toMentor(answer.data, 0),
      bio: bio ?? undefined,
      teachingSince: teachingSince ?? undefined,
      introVideoUrl: introVideoId ?? undefined,
      facebookUrl: facebookUrl ?? undefined,
      youtubeUrl: youtubeUrl ?? undefined,
      education,
      experience,
    },
  };
}

// ---------- Home-এর বাকি অংশ ----------

/** Admin এখনো না লিখলে, বা আনা না গেলে, site-এর শুরুর লেখা */
export async function getHero(): Promise<HeroContent> {
  const { home } = await getDisplay();
  const saved = usesApi() ? dataOf(await loadPublic("/api/v1/site"))?.hero : null;
  const hero = saved ?? getMockHeroContent();
  return home.showHeroTexts ? hero : { ...hero, eyebrow: null, subtitle: null };
}

/** কোর্সের banner-এ লেখা আর link কোর্সের নিজের; কোর্সটা site-এ না থাকলে banner-ও না */
export async function getBanners(placement: "home" | "courseList", locale: Locale): Promise<Banner[]> {
  const { home, courseList } = await getDisplay();
  if (!(placement === "home" ? home.showBanners : courseList.showBanners)) return [];
  if (!usesApi()) return placement === "home" ? getMockBanners() : getMockCourseListBanners();
  const [site, courses] = await Promise.all([loadPublic("/api/v1/site"), loadPublic("/api/v1/courses")]);
  const courseOf = new Map(dataOf(courses)?.courses.map((course) => [course.id, course]));
  return (dataOf(site)?.banners ?? [])
    .filter((banner) => banner.placement === placement)
    .flatMap(({ id, image, courseId, alt, href }) => {
      if (courseId === null) return [{ id, imageUrl: image.url, alt: alt ?? "", href }];
      const course = courseOf.get(courseId);
      if (!course) return [];
      return [{ id, imageUrl: image.url, alt: localize(course.title, locale), href: routes.courseDetail(course.slug) }];
    });
}

export async function getFaqs(): Promise<FaqItem[]> {
  const { home } = await getDisplay();
  if (!home.showFaqs) return [];
  if (!usesApi()) return getMockFaqs();
  return (dataOf(await loadPublic("/api/v1/site"))?.faqs ?? []).map((faq, sortOrder) => ({ ...faq, sortOrder }));
}

/** যা এখন সত্যি গোনা যায়; শিক্ষার্থীর সংখ্যা ভর্তির সাথে আসবে (ধাপ ৩)। শূন্য বা অজানা সংখ্যা দেখানো হয় না। */
export async function getStats(): Promise<Stat[]> {
  const { home } = await getDisplay();
  const isShown: Record<Stat["key"], boolean> = {
    students: home.showStudentCount,
    courses: home.showCourseCount,
    mentors: home.showMentorCount,
    videoLectures: home.showLectureCount,
  };
  return (await countStats()).filter(({ key, value }) => value > 0 && isShown[key]);
}

async function countStats(): Promise<Stat[]> {
  if (!usesApi()) return getMockStats();
  const [courses, totals, mentors] = await Promise.all([
    loadPublic("/api/v1/courses"),
    loadPublic("/api/v1/course-totals"),
    loadPublic("/api/v1/mentors"),
  ]);
  return [
    { key: "courses", value: dataOf(courses)?.courses.length ?? 0 },
    { key: "mentors", value: dataOf(mentors)?.mentors.length ?? 0 },
    { key: "videoLectures", value: dataOf(totals)?.courses.reduce((sum, { lectures }) => sum + lectures, 0) ?? 0 },
  ];
}

// ---------- যোগাযোগ আর বাইরের link ----------

export type SiteContact = {
  whatsapp: { number: string; href: string } | null;
  phone: { number: string; href: string } | null;
  email: string | null;
  address: LocalizedText | null;
  officeHours: LocalizedText | null;
  tradeLicenseNumber: string | null;
  /** সব নতুন tab-এ খোলে */
  socialLinks: { id: string; icon: SocialKey; label: LocalizedText; href: string }[];
  /** বই ও স্টেশনারির আলাদা website */
  booksHref: string | null;
};

const social = {
  facebookPage: { icon: "facebook", label: { bn: "Facebook" } },
  facebookGroup: { icon: "facebook", label: { bn: "Facebook গ্রুপ", en: "Facebook group" } },
  youtube: { icon: "youtube", label: { bn: "YouTube" } },
  whatsapp: { icon: "whatsapp", label: { bn: "WhatsApp" } },
} as const satisfies Record<string, Pick<SiteContact["socialLinks"][number], "icon" | "label">>;

const toSocialLinks = (hrefs: Record<keyof typeof social, string | null | undefined>): SiteContact["socialLinks"] =>
  (Object.keys(social) as (keyof typeof social)[]).flatMap((id) => {
    const href = hrefs[id];
    return href ? [{ id, ...social[id], href }] : [];
  });

/** Admin যা দেননি, বা "যা দেখাবে"-তে বন্ধ রেখেছেন, তা null; সাইটে দেখানো হয় না। পুরোটা null: API থেকে আনা যায়নি। */
export async function getSiteContact(): Promise<SiteContact | null> {
  const [contact, display] = await Promise.all([loadContact(), getDisplay()]);
  return (
    contact && {
      ...contact,
      officeHours: display.contact.showOfficeHours ? contact.officeHours : null,
      booksHref: display.everyPage.showBooksLink ? contact.booksHref : null,
    }
  );
}

async function loadContact(): Promise<SiteContact | null> {
  if (!usesApi()) {
    const { contact, externalLinks } = siteConfig;
    const whatsapp = { number: contact.phoneDisplay, href: whatsappUrl() };
    return {
      whatsapp,
      phone: { number: contact.phoneDisplay, href: contact.phoneHref },
      email: contact.email,
      address: contact.address,
      officeHours: openQuestionConfig.contactOfficeHours,
      tradeLicenseNumber: contact.tradeLicenseNumber,
      socialLinks: toSocialLinks({ facebookPage: "#", facebookGroup: null, youtube: "#", whatsapp: whatsapp.href }),
      booksHref: externalLinks.booksAndStationery,
    };
  }
  const site = dataOf(await loadPublic("/api/v1/site"));
  if (!site) return null;
  const { whatsapp, phone, ...contact } = site.contact;
  // API-তে "01712345678"; wa.me দেশের code চায়
  const whatsappHref = whatsapp && whatsappUrl(`88${whatsapp}`);
  return {
    ...contact,
    whatsapp: whatsapp && whatsappHref ? { number: whatsapp, href: whatsappHref } : null,
    phone: phone ? { number: phone, href: `tel:${phone}` } : null,
    socialLinks: toSocialLinks({ ...site.socialLinks, whatsapp: whatsappHref }),
    booksHref: site.externalLinks.booksAndStationery,
  };
}

/** শুধু WhatsApp-এর link; নম্বর না থাকলে null, তখন button-টাই থাকে না */
export const getWhatsappHref = async () => (await getSiteContact())?.whatsapp?.href ?? null;

// ---------- নীতিমালা ----------

/** প্রকাশ না হলে `missing`: page "শিগগিরই আসছে" দেখায় */
export async function getPolicy(key: PolicyKey, mock: { refundPublished: boolean }): Promise<Loaded<Omit<PolicyDocument, "key" | "published">>> {
  if (usesApi()) return loadPublic("/api/v1/policies/{key}", key);
  const policy = getMockPolicy(key, mock);
  return policy.published ? { state: "ok", data: policy } : { state: "missing" };
}
