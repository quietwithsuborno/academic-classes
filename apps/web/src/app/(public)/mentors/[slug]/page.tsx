import { Suspense } from "react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { getLocale, getTranslations } from "next-intl/server";
import { BookOpenIcon, CheckIcon, ChevronLeftIcon, ClockIcon, GraduationCapIcon, PlayCircleIcon } from "lucide-react";
import { buildCourseCards, getGradeNames } from "@/components/course/course-card-data";
import { CourseCard } from "@/components/course/course-card";
import { FloatingActions } from "@/components/layout/floating-actions";
import { SocialIcon } from "@/components/layout/social-icon";
import { MentorCard } from "@/components/mentor/mentor-card";
import { toMentorCard } from "@/components/mentor/mentor-card-data";
import { MentorBio } from "@/components/mentor-detail/mentor-bio";
import { VideoButton, VideoDialogProvider } from "@/components/video/video-dialog";
import { MORE_MENTORS_LIMIT, routes, siteConfig } from "@/config/site";
import { defaultLocale, isLocale } from "@/i18n/config";
import { formatNumber } from "@/lib/format";
import { currentYear } from "@/lib/schedule-format";
import { localize } from "@/lib/localized";
import { getMockAuth } from "@/lib/mock-data/auth";
import { getMockCourseAccess } from "@/lib/mock-data/course-access";
import { getCoursesOfMentor, getDisplay, getGrades, getMentor, getMentors } from "@/lib/public-site";
import { getYouTubeId } from "@/lib/youtube";
import { outlineButton } from "@/components/common/buttons";
import { LoadFailed } from "@/components/common/load-failed";

/**
 * ঠিকানা আসলে আছে কি না জেনে তবে উত্তর পাঠানো হয় (আসল 404 আর redirect), তাই আগেভাগে ফাঁকা কাঠামো পাঠানো যায় না।
 * তথ্য ৬০ সেকেন্ডের cache থেকে আসে, অপেক্ষা সামান্য।
 */
export const instant = false;

type Props = { params: Promise<{ slug: string }> };

/** এর বেশি অক্ষর হলে পরিচিতি ছোট করে "আরো দেখুন" (MD-B02; ~৩ লাইন) */
const BIO_SHORT_LIMIT = 180;

async function getLocaleSafe() {
  const rawLocale = await getLocale();
  return isLocale(rawLocale) ? rawLocale : defaultLocale;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const mentor = await getMentor(slug);
  // Page-এর লেখা পাঠানো শুরুর আগে, তাই browser আসল 404 status পায় (P-03-এর মতো)
  if (mentor.state === "missing") notFound();
  // noindex না: নইলে API কয়েক মিনিট বন্ধ থাকলে Google আসল page-টা বাদ দিত
  if (mentor.state === "failed") return { title: siteConfig.name };
  return { title: `${localize(mentor.data.name, await getLocaleSafe())} | ${siteConfig.name}` };
}

// P-12 মেন্টরের বিস্তারিত (spec 27, CR-07; canvas 07–18)। ধূসর পটভূমিতে ছবি আর পরিচয়, তারপর যোগ্যতা ও
// অভিজ্ঞতার card, "যে কোর্সগুলোতে পড়ান", "আরো মেন্টর"। ঐচ্ছিক তথ্য না থাকলে সেই অংশ নেই (MD-B08)।
// URL-এর slug পড়া অংশ Suspense-এ (cacheComponents, D-78)।
export default function MentorDetailPage({ params }: Props) {
  return (
    <>
      <Suspense fallback={<main aria-busy="true" className="min-h-[70vh] bg-muted" />}>
        <MentorDetailContent params={params} />
      </Suspense>
      <FloatingActions />
    </>
  );
}

async function MentorDetailContent({ params }: Props) {
  const { slug } = await params;
  const loaded = await getMentor(slug);
  if (loaded.state === "missing") notFound();
  if (loaded.state === "failed")
    return (
      <main className="mx-auto max-w-page px-4 py-10 lg:px-6 lg:py-16">
        <LoadFailed />
      </main>
    );
  const mentor = loaded.data;
  await connection(); // অভিজ্ঞতার বছর এখনকার সাল থেকে গোনা (cacheComponents)
  const years = mentor.teachingSince ? currentYear() - mentor.teachingSince : mentor.yearsExperience;

  const locale = await getLocaleSafe();
  const t = await getTranslations("MentorDetail");
  const tc = await getTranslations("Courses");
  const tf = await getTranslations("Footer");
  const n = (value: number) => formatNumber(value, locale);
  const name = localize(mentor.name, locale);

  // যে কোর্সে পড়ান: কোর্সের মেন্টর-তালিকা থেকে (Teacher account-এর সাথে যুক্ত ধরা, UI-24)
  const [loadedCourses, grades, mentors, display] = await Promise.all([
    getCoursesOfMentor(mentor),
    getGrades(),
    getMentors(),
    getDisplay(),
  ]);
  const shown = display.mentor;
  const courses = loadedCourses ?? [];
  const cards = await buildCourseCards(courses, getGradeNames(grades ?? [], locale), locale);
  const enrolled = await Promise.all(courses.map(async (course) => (await getMockCourseAccess(course.slug)).enrolled));

  const moreMentors = (shown.showMoreMentors && mentors ? mentors : [])
    .filter((item) => item.slug !== mentor.slug)
    .slice(0, MORE_MENTORS_LIMIT);

  const bio = shown.showBio && mentor.bio ? localize(mentor.bio, locale) : null;
  const videoId = shown.showIntroVideo ? getYouTubeId(mentor.introVideoUrl) : null;
  const socials = [
    shown.showSocialLinks && mentor.facebookUrl && { key: "facebook" as const, href: mentor.facebookUrl, label: "Facebook" },
    shown.showSocialLinks && mentor.youtubeUrl && { key: "youtube" as const, href: mentor.youtubeUrl, label: "YouTube" },
  ].filter((item) => !!item);
  const education = (shown.showEducation && mentor.education) || [];
  const experience = (shown.showExperience && mentor.experience) || [];

  const chips = [
    shown.showUniversity ? { key: "university", icon: GraduationCapIcon, text: localize(mentor.university, locale) } : null,
    shown.showYearsOfTeaching && years
      ? { key: "years", icon: ClockIcon, text: t("years", { count: n(years) }) }
      : null,
    shown.showCourseCount && courses.length > 0 ? { key: "courses", icon: BookOpenIcon, text: t("courseCount", { count: n(courses.length) }) } : null,
  ].filter((item) => item !== null);

  const listCard = (id: string, title: string, items: string[], icon: "education" | "experience") => (
    <section aria-labelledby={id} className="rounded-[10px] border bg-card p-5">
      <h2 id={id} className="text-lg font-bold">
        {title}
      </h2>
      <ul className="mt-3 flex flex-col gap-2.5">
        {items.map((item) => (
          <li key={item} className="flex items-start gap-2.5 text-[15px]">
            {icon === "education" ? (
              <GraduationCapIcon aria-hidden="true" className="mt-0.5 size-[18px] shrink-0 text-primary" />
            ) : (
              <CheckIcon aria-hidden="true" className="mt-0.5 size-[18px] shrink-0 text-primary" />
            )}
            {item}
          </li>
        ))}
      </ul>
    </section>
  );

  const sectionTitle = "text-[22px] font-bold lg:text-[26px]";

  return (
    <VideoDialogProvider isLoggedIn={(await getMockAuth()).status !== "visitor"} labels={{ close: t("video.close") }}>
      <main className="pb-10 lg:pb-16">
        {/* ---------- পরিচয় (MD-B01–B04) ---------- */}
        <section aria-labelledby="mentor-name" className="border-b bg-muted">
          <div className="mx-auto max-w-page px-4 pt-4 pb-6 lg:px-6 lg:pt-6 lg:pb-10">
            <Link
              href={routes.mentors}
              className="-ml-1 inline-flex min-h-11 items-center gap-0.5 rounded-md px-1 text-[15px] font-semibold text-primary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-primary"
            >
              <ChevronLeftIcon aria-hidden="true" className="size-4" />
              {t("allMentors")}
            </Link>
            <div className="mt-2 flex flex-col items-center gap-5 md:flex-row md:items-start md:gap-8 lg:gap-10">
              <div className="relative aspect-square w-[180px] shrink-0 overflow-hidden rounded-[10px] border bg-card md:w-[240px] lg:w-[300px]">
                <Image src={mentor.photoUrl} alt="" fill priority sizes="(min-width: 1024px) 300px, (min-width: 768px) 240px, 180px" className="object-cover" />
              </div>
              <div className="flex w-full min-w-0 flex-col items-center gap-3 text-center md:items-start md:text-left">
                <div>
                  <h1 id="mentor-name" className="text-[26px] leading-tight font-bold lg:text-[34px]">
                    {name}
                  </h1>
                  <p className="mt-1 text-lg font-semibold text-primary">{localize(mentor.subject, locale)}</p>
                </div>
                <ul className="flex flex-wrap justify-center gap-2 empty:hidden md:justify-start">
                  {chips.map((chip) => (
                    <li key={chip.key} className="flex min-h-9 items-center gap-1.5 rounded-full border bg-card px-3.5 text-sm">
                      <chip.icon aria-hidden="true" className="size-4 text-primary" />
                      {chip.text}
                    </li>
                  ))}
                </ul>
                {bio && (
                  <div className="w-full text-left">
                    <MentorBio text={bio} long={bio.length > BIO_SHORT_LIMIT} labels={{ more: t("bioMore"), less: t("bioLess") }} />
                  </div>
                )}
                {(videoId || socials.length > 0) && (
                  <div className="flex w-full flex-wrap items-center gap-2.5">
                    {videoId && (
                      <VideoButton
                        video={{ videoId, title: t("video.title", { name }) }}
                        className="flex h-12 items-center gap-2 rounded-lg bg-primary px-5 font-semibold text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary max-md:flex-1 max-md:justify-center"
                      >
                        <PlayCircleIcon aria-hidden="true" className="size-5" />
                        {t("video.button")}
                      </VideoButton>
                    )}
                    {socials.map((social) => (
                      <a
                        key={social.key}
                        href={social.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`${social.label} ${tf("opensNewTab")}`}
                        title={social.label}
                        className="flex size-12 items-center justify-center rounded-lg border bg-card transition-colors hover:border-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                      >
                        <SocialIcon name={social.key} className="size-6" />
                      </a>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>

        <div className="mx-auto flex max-w-page flex-col gap-8 px-4 pt-6 empty:hidden lg:gap-10 lg:px-6 lg:pt-8">
          {/* ---------- যোগ্যতা ও অভিজ্ঞতা (MD-B05) ---------- */}
          {(education.length > 0 || experience.length > 0) && (
            <div className="grid gap-4 md:grid-cols-2 lg:gap-5">
              {education.length > 0 &&
                listCard("mentor-education", t("education"), education.map((item) => localize(item, locale)), "education")}
              {experience.length > 0 &&
                listCard("mentor-experience", t("experience"), experience.map((item) => localize(item, locale)), "experience")}
            </div>
          )}

          {/* ---------- যে কোর্সগুলোতে পড়ান (MD-B06) ---------- */}
          {shown.showCourses && (
            <section aria-labelledby="mentor-courses">
              <h2 id="mentor-courses" className={sectionTitle}>
                {t("courses")}
              </h2>
              {loadedCourses === null ? (
                <LoadFailed className="mt-4" />
              ) : cards.length > 0 ? (
                <ul className="mt-4 grid gap-4 md:grid-cols-2 lg:grid-cols-4 lg:gap-5">
                  {cards.map((card, index) => (
                    <li key={card.id} className="flex">
                      <CourseCard
                        className="w-full"
                        // কেনা কোর্সে দাম না, সরাসরি ক্লাসে (D-09)
                        course={enrolled[index] ? { ...card, priceText: "", href: routes.courseLearn(courses[index].slug) } : card}
                        detailsLabel={enrolled[index] ? t("goToClass") : tc("details")}
                      />
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="mt-4 flex flex-col items-start gap-3 rounded-[10px] border bg-card p-5">
                  <p className="text-[15px] text-muted-foreground">{t("noCourses")}</p>
                  <Link
                    href={routes.courses}
                    className={outlineButton}
                  >
                    {t("allCourses")}
                  </Link>
                </div>
              )}
            </section>
          )}

          {/* ---------- আরো মেন্টর (MD-B07) ---------- */}
          {moreMentors.length > 0 && (
            <section aria-labelledby="more-mentors">
              <div className="flex flex-wrap items-baseline justify-between gap-3">
                <h2 id="more-mentors" className={sectionTitle}>
                  {t("moreMentors")}
                </h2>
                <Link
                  href={routes.mentors}
                  className="flex min-h-11 items-center font-semibold text-primary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-primary"
                >
                  {t("viewAllMentors")}
                </Link>
              </div>
              <ul className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-5">
                {moreMentors.map((item) => (
                  <li key={item.id}>
                    <MentorCard mentor={toMentorCard(item, locale, display)} />
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </main>
    </VideoDialogProvider>
  );
}
