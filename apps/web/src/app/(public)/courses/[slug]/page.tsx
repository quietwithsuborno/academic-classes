import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { getLocale, getTranslations } from "next-intl/server";
import { LoadFailed } from "@/components/common/load-failed";
import { buildCourseCards, getGradeName, getGradeNames } from "@/components/course/course-card-data";
import { CourseDescription } from "@/components/course-detail/course-description";
import { CourseFloatingDock } from "@/components/course-detail/course-floating-dock";
import { CoursePurchaseProvider } from "@/components/course-detail/course-purchase-state";
import { CourseFaq } from "@/components/course-detail/course-faq";
import { CourseMentors } from "@/components/course-detail/course-mentors";
import { CourseReviews, type CourseReviewsData } from "@/components/course-detail/course-reviews";
import { CourseRoutineView, type RoutineData } from "@/components/course-detail/course-routine";
import { CourseSyllabus, type LectureState, type SyllabusData } from "@/components/course-detail/course-syllabus";
import { CourseTabs, type CourseTab } from "@/components/course-detail/course-tabs";
import { PurchaseCard, type PurchaseCardData } from "@/components/course-detail/purchase-card";
import type { PurchaseActionsData } from "@/components/course-detail/purchase-actions";
import type { FloatingDockAction } from "@/components/layout/floating-dock";
import { RelatedCourses } from "@/components/course-detail/related-courses";
import { StickyPurchaseFrame } from "@/components/course-detail/sticky-purchase-frame";
import { VideoDialogProvider } from "@/components/video/video-dialog";
import { courseDetailSettings, openQuestionConfig, routes, siteConfig, whatsappUrl } from "@/config/site";
import { defaultLocale, isLocale } from "@/i18n/config";
import { courseListHref } from "@/lib/course-filters";
import { formatDecimal, formatNumber, formatPrice, getNumberLocale } from "@/lib/format";
import { localize } from "@/lib/localized";
import { daysAgo, daysFromToday, dayKey, formatClock, formatDateTime, formatWeekdayDate, isPast } from "@/lib/schedule-format";
import { formatTimeAgo } from "@/lib/time-ago";
import { getYouTubeId } from "@/lib/youtube";
import { getMockAuth } from "@/lib/mock-data/auth";
import { getMockCourseAccess } from "@/lib/mock-data/course-access";
import { getMockMyReview } from "@/lib/mock-data/reviews";
import { canBuy, getCoursePage, getGrades, getMentors, getRelatedCourses, showsReviews } from "@/lib/public-site";
import { hideContacts } from "@/lib/review-text";
import { getReviewLabels, ReviewStars } from "@/components/review/review-data";
import { ReviewManager } from "@/components/review/review-manager";
import type { CourseRoutine } from "@/lib/types";

/**
 * ঠিকানা আসলে আছে কি না জেনে তবে উত্তর পাঠানো হয় (আসল 404 আর redirect), তাই আগেভাগে ফাঁকা কাঠামো পাঠানো যায় না।
 * তথ্য ৬০ সেকেন্ডের cache থেকে আসে, অপেক্ষা সামান্য।
 */
export const instant = false;

type Props = { params: Promise<{ slug: string }> };

/** নামের প্রথম পুরো অক্ষর (বাংলা যুক্তাক্ষর/কার ভাঙে না), avatar-এর জন্য — testimonial-card-এর মতো */
function getInitial(name: string): string {
  const segments = new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(name.trim());
  const first = segments[Symbol.iterator]().next();
  return first.done ? "" : first.value.segment;
}

/**
 * নেই এমন কোর্সে 404, আর কোর্সের পুরোনো ঠিকানায় এলে এখনকারটায়। Redirect স্থায়ী (308) না: Admin আগের ঠিকানা ফিরিয়ে
 * আনলে browser মনে রাখা দুটো redirect-এ ঘুরতে থাকত। API-র উত্তর না এলে null।
 */
async function loadCourse(slug: string) {
  const loaded = await getCoursePage(slug);
  if (loaded.state === "failed") return null;
  if (loaded.state === "missing") notFound();
  if (loaded.data.course.slug !== slug) redirect(routes.courseDetail(loaded.data.course.slug));
  return loaded.data;
}

async function getLocaleSafe() {
  const rawLocale = await getLocale();
  return isLocale(rawLocale) ? rawLocale : defaultLocale;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  // Metadata page-এর লেখা পাঠানো শুরুর আগেই তৈরি হয়, তাই এখানে notFound() বা redirect() দিলে
  // browser আসল status পায় (page-এর ভেতরেরটা Suspense-এর পরে চলে)।
  const data = await loadCourse(slug);
  // noindex না: নইলে API কয়েক মিনিট বন্ধ থাকলে Google আসল page-টা বাদ দিত
  if (!data) return { title: siteConfig.name };
  const locale = await getLocaleSafe();
  return { title: `${localize(data.course.title, locale)} | ${siteConfig.name}` };
}

// P-03 Course details (Spec 3; wireframe P-03 desktop ও mobile)।
// Desktop (lg): বামে নাম + বর্ণনা (ধূসর পটভূমিতে), তার নিচে tab (P3-2); ডানে sticky কেনার card।
// Mobile/tablet: উপরে কেনার card (নাম তার ভেতরে), তার নিচে tab (P3-2)।
//
// URL-এর slug (`params`) পড়া অংশ Suspense-এর ভেতরে: `cacheComponents` চালু থাকায় Next.js চায়
// URL-নির্ভর অংশ Suspense-এ থাকুক, যাতে অন্য page থেকে আসার সময় সাথে সাথে কাঠামো (skeleton)
// দেখিয়ে বাকিটা পরে আনতে পারে (dev overlay-এর "URL data outside of Suspense", D-78)।
export default function CourseDetailPage({ params }: Props) {
  return (
    <Suspense fallback={<CourseDetailSkeleton />}>
      <CourseDetailContent params={params} />
    </Suspense>
  );
}

/** Data আসার আগের মুহূর্তের কাঠামো: একই মাপের ধূসর বাক্স, যাতে page লাফ না দেয় */
function CourseDetailSkeleton() {
  return (
    <main aria-busy="true" className="pb-12 lg:pb-16">
      <div className="mx-auto max-w-page px-4 pt-4 lg:grid lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-x-10 lg:px-6 lg:pt-0">
        <div className="hidden h-[200px] bg-muted [clip-path:inset(0_-100vmax)] [box-shadow:0_0_0_100vmax_var(--muted)] lg:block" />
        <div className="h-[560px] animate-pulse rounded-[10px] border bg-card motion-reduce:animate-none lg:mt-10" />
      </div>
    </main>
  );
}

async function CourseDetailContent({ params }: Props) {
  const { slug } = await params;
  const data = await loadCourse(slug);
  if (!data)
    return (
      <main className="mx-auto max-w-page px-4 py-10 lg:px-6 lg:py-16">
        <LoadFailed />
      </main>
    );
  const { course, detail, syllabusFailed } = data;

  // এরপরের কয়েকটা হিসাব এখনকার সময় পড়ে (রিভিউর "কত দিন আগে", রুটিন)। connection() Next.js-কে
  // জানায় page প্রতি request-এ তৈরি হবে; সময় পড়ার আগেই ডাকতে হয় (cacheComponents, D-93, D-96)।
  await connection();
  const routine = data.getRoutine();
  const [grades, allMentors, related] = await Promise.all([
    getGrades(),
    getMentors(),
    getRelatedCourses(course, courseDetailSettings.relatedCourseLimit),
  ]);

  const locale = await getLocaleSafe();
  const t = await getTranslations("CourseDetail");
  const tc = await getTranslations("Courses");
  const tq = await getTranslations("QuickActions");

  const title = localize(course.title, locale);
  const description = localize(detail.description, locale);
  const gradeNames = getGradeNames(grades ?? [], locale);
  const isFree = course.price === 0;

  // কেনার card-এর কোন অংশ দেখাবে: course-এর নিজের setting, না থাকলে সাধারণ setting (Admin, D-91)
  const display = { ...courseDetailSettings.display, ...detail.display };

  // ভিডিও (P3-7): Admin-এর link থেকে YouTube ID; link না থাকলে বা চেনা না গেলে সেই অংশ নেই
  const overviewVideoId = getYouTubeId(detail.overviewVideoUrl);
  const howToBuyVideoId = isFree ? null : getYouTubeId(courseDetailSettings.howToBuyVideoUrl);
  const howToBuyVideo = howToBuyVideoId ? { videoId: howToBuyVideoId, title: t("video.howToBuyTitle") } : null;

  // ---------- অবস্থা (spec 3.4): enrolled > পেমেন্ট যাচাই বাকি > ফ্রি > পেইড (cart-এ থাকুক বা না থাকুক) ----------
  const auth = await getMockAuth();
  // Login করা (user বা student, D-115) হলেই কিনতে/cart-এ নিতে পারে
  const isLoggedIn = auth.status !== "visitor";
  const access = await getMockCourseAccess(course.slug);
  const purchaseState = access.enrolled ? "enrolled" : access.paymentPending ? "pending" : !canBuy(course.slug) ? "soon" : isFree ? "free" : "paid";
  // শুরু করা থাকলে "ক্লাস চালিয়ে যাও" → D-09, শেষ দেখা লেকচার নিয়ে
  const startLabelKey = access.watchedLectureIds.length > 0 ? "continueClass" : "startClass";

  const actions: PurchaseActionsData =
    purchaseState === "enrolled"
      ? { kind: "enrolled", note: t("enrolledNote"), startLabel: t(startLabelKey), startHref: routes.courseLearn(course.slug) }
      : purchaseState === "pending"
        ? {
            kind: "pending",
            title: t("paymentPendingTitle"),
            text: t("paymentPendingText", { hours: formatNumber(openQuestionConfig.paymentReviewHours, locale) }),
            statusHref: openQuestionConfig.paymentStatusHref,
            statusLabel: t("paymentStatus"),
          }
        : purchaseState === "soon"
          ? { kind: "soon", text: t("buySoon") }
          : purchaseState === "free"
          ? { kind: "free", labels: { freeEnroll: t("freeEnroll") } }
          : {
              kind: "paid",
              buyNowHref: routes.checkout,
              cartHref: routes.cart,
              howToBuyVideo,
              labels: {
                buyNow: t("buyNow"),
                addToCart: t("addToCart"),
                inCart: t("inCart"),
                viewCart: t("viewCart"),
                howToBuy: t("howToBuy"),
              },
            };

  const card: PurchaseCardData = {
    title,
    bannerUrl: detail.bannerUrl,
    overviewVideo: overviewVideoId
      ? { videoId: overviewVideoId, title: t("video.overviewTitle", { title }), playLabel: t("video.overviewPlay") }
      : null,
    gradeName: display.showGradeTag ? getGradeName(course, gradeNames, locale) : null,
    isFree,
    badgeText: display.showPriceBadge ? (isFree ? tc("badgeFree") : tc("badgePaid")) : null,
    deliveryText: display.showDeliveryType && !syllabusFailed ? t(`delivery.${detail.deliveryType}`) : null,
    rating:
      display.showRating && detail.reviewCount > 0
        ? {
            value: formatDecimal(course.rating, locale),
            count: formatNumber(detail.reviewCount, locale),
            label: t("ratingLabel", {
              rating: formatDecimal(course.rating, locale),
              count: detail.reviewCount,
            }),
          }
        : null,
    priceText: isFree ? tc("priceFree") : formatPrice(course.price, locale),
    enrolledText: display.showEnrolledCount && course.enrolledCount > 0 ? tc("enrolled", { count: course.enrolledCount }) : null,
    featuresTitle: t("featuresTitle"),
    features: display.showFeatures ? detail.features.map((feature) => localize(feature, locale)) : [],
    actions,
    labels: { region: t("purchaseRegion") },
  };

  // ---------- সিলেবাস (C-B14) ----------
  const watched = new Set(access.watchedLectureIds);
  const lectureTotal = detail.chapters.reduce((sum, chapter) => sum + chapter.lectures.length, 0);
  const showLectureCount = display.showLectureCount;

  /** ৯৫ → "১ ঘণ্টা ৩৫ মিনিট", ৪২ → "৪২ মিনিট" */
  const duration = (minutes: number) => {
    const hours = Math.floor(minutes / 60);
    const rest = minutes % 60;
    const parts = [];
    if (hours > 0) parts.push(t("syllabus.hours", { count: hours }));
    if (rest > 0 || hours === 0) parts.push(t("syllabus.minutes", { count: rest }));
    return parts.join(" ");
  };

  // লেকচারের নম্বর পুরো course জুড়ে চলমান (অধ্যায় ২-এর প্রথমটা "লেকচার ৫", D-82):
  // প্রতিটা অধ্যায়ের আগে কয়টা লেকচার আছে, আগেই হিসাব (চলকে যোগ করতে থাকলে lint আপত্তি করে)
  const lecturesBefore = detail.chapters.map((_, index) =>
    detail.chapters.slice(0, index).reduce((sum, chapter) => sum + chapter.lectures.length, 0)
  );
  const syllabus: SyllabusData = {
    summary: [
      t("syllabus.chapterCount", { count: detail.chapters.length }),
      showLectureCount ? t("syllabus.lectureCount", { count: lectureTotal }) : null,
    ]
      .filter(Boolean)
      .join(" · "),
    chapters: detail.chapters.map((chapter, chapterIndex) => ({
      id: chapter.id,
      title: t("syllabus.chapterTitle", {
        number: formatNumber(chapterIndex + 1, locale),
        title: localize(chapter.title, locale),
      }),
      meta: showLectureCount ? t("syllabus.lectureCount", { count: chapter.lectures.length }) : null,
      lectures: chapter.lectures.map((lecture, lectureIndex) => {
        const lectureNumber = lecturesBefore[chapterIndex] + lectureIndex + 1;
        const state: LectureState = access.enrolled
          ? watched.has(lecture.id)
            ? "watched"
            : "open"
          : lecture.isFree
            ? "free"
            : "locked";
        const meta = [
          lecture.durationMinutes ? duration(lecture.durationMinutes) : null,
          lecture.partCount > 1 ? t("syllabus.partCount", { count: lecture.partCount }) : null,
          lecture.hasPracticeExam ? t("syllabus.hasPracticeExam") : null,
        ].filter(Boolean);
        return {
          id: lecture.id,
          title: t("syllabus.lectureTitle", {
            number: formatNumber(lectureNumber, locale),
            title: localize(lecture.title, locale),
          }),
          meta: meta.length > 0 ? meta.join(" · ") : null,
          state,
          canWatchFree: state === "free" && lecture.partCount > 0,
          topics: lecture.topics.map((topic) => localize(topic, locale)),
        };
      }),
    })),
    lockedNote:
      !access.enrolled && detail.chapters.some((chapter) => chapter.lectures.some((lecture) => !lecture.isFree))
        ? t("syllabus.lockedNote")
        : null,
    labels: {
      states: {
        free: t("syllabus.states.free"),
        locked: t("syllabus.states.locked"),
        watched: t("syllabus.states.watched"),
        open: t("syllabus.states.open"),
      },
      freeWatch: t("syllabus.freeWatch"),
      watch: t("syllabus.watch"),
      watched: t("syllabus.states.watched"),
      topicsTitle: t("syllabus.topicsTitle"),
    },
  };

  // ---------- Mobile-এর ভাসমান ৩ button (C-B04, spec 3.4) ----------
  // "ফ্রি ক্লাস দেখো" = সিলেবাসের প্রথম ফ্রি লেকচার, একই popup-এ (C-B05); visitor-এ আগে login-এর বার্তা
  const firstFreeLecture = syllabus.chapters
    .flatMap((chapter) => chapter.lectures)
    .find((lecture) => lecture.canWatchFree);
  const freeClassAction: FloatingDockAction[] =
    firstFreeLecture
      ? [
          {
            key: "freeClass",
            href: null,
            emphasis: "outline",
            label: tq("freeClass"),
            video: { lectureId: firstFreeLecture.id, title: firstFreeLecture.title },
          },
        ]
      : [];
  const dashboardActions: FloatingDockAction[] = [
    { key: "dashboard", href: routes.dashboard, emphasis: "outline", label: tq("dashboard") },
    { key: "examLeaderboard", href: openQuestionConfig.examLeaderboardHref, emphasis: "outline", label: tq("examLeaderboard") },
  ];
  const priceText = formatPrice(course.price, locale);
  const buyNowAction: FloatingDockAction = {
    key: "buyNow",
    // চাপলে কী হয় (cart-এ যোগ → কেনার ধাপ, visitor-এ আগে login) `CourseFloatingDock` বসায়
    href: null,
    emphasis: "primary",
    label: tq("buyNow"),
    priceText,
    ariaLabel: tq("buyNowLabel", { price: priceText }),
  };
  const dockActions: FloatingDockAction[] =
    purchaseState === "enrolled"
      ? [{ key: "startClass", href: routes.courseLearn(course.slug), emphasis: "primary", label: tq(startLabelKey) }, ...dashboardActions]
      : purchaseState === "pending"
        ? [
            { key: "paymentStatus", href: openQuestionConfig.paymentStatusHref, emphasis: "primary", label: tq("paymentStatus") },
            ...dashboardActions,
          ]
        : purchaseState === "soon"
          ? [{ key: "courses", href: routes.courses, emphasis: "primary", label: tq("courses") }, ...freeClassAction]
          : purchaseState === "free"
          ? [
              // চাপলে enroll (visitor-এ আগে login) — কাজটা `CourseFloatingDock` বসায় (D-121)
              { key: "freeEnroll", href: null, emphasis: "primary", label: tq("freeEnroll") },
              ...freeClassAction,
              { key: "courses", href: routes.courses, emphasis: "outline", label: tq("courses") },
            ]
          : [
              buyNowAction,
              ...(howToBuyVideo
                ? [{ key: "howToBuyGuide", href: null, emphasis: "outline", label: tq("howToBuyGuide"), video: howToBuyVideo } as const]
                : []),
              ...freeClassAction,
            ];
  // Cart-এ থাকলে ২য় button "কার্ট দেখো" (spec 3.4); card-এ "কার্টে যোগ" চাপলেও এটায় বদলায়
  const dockInCartActions: FloatingDockAction[] | null =
    purchaseState === "paid"
      ? [buyNowAction, { key: "viewCart", href: routes.cart, emphasis: "outline", label: tq("viewCart") }, ...freeClassAction]
      : null;

  // ---------- মেন্টর (C-B15) ----------
  const mentors = detail.mentorSlugs
    .map((mentorSlug) => allMentors?.find((mentor) => mentor.slug === mentorSlug))
    .filter((mentor) => mentor !== undefined)
    .map((mentor) => ({
      id: mentor.id,
      name: localize(mentor.name, locale),
      subject: localize(mentor.subject, locale),
      university: localize(mentor.university, locale),
      photoUrl: mentor.photoUrl,
      href: routes.mentorDetail(mentor.slug),
    }));
  const mentorPreview = courseDetailSettings.mentorPreview;

  // ---------- রিভিউ (C-B18) ----------
  const reviewPreview = courseDetailSettings.reviewPreview;
  // D-17: নিজের রিভিউ (ভর্তি হলে) গড়, সংখ্যা আর ভাগে ধরা, আর তালিকার আগে "বদলাও/মুছে ফেলো" সহ (RV-B06, B07)
  const myReview = access.enrolled ? await getMockMyReview(course.slug) : null;
  const reviewCount = detail.reviewCount + (myReview ? 1 : 0);
  const averageRating = myReview && reviewCount > 0 ? (course.rating * detail.reviewCount + myReview.rating) / reviewCount : course.rating;
  const ratingBreakdown = { ...detail.ratingBreakdown };
  if (myReview) ratingBreakdown[myReview.rating] += 1;
  const breakdownTotal = Object.values(ratingBreakdown).reduce((sum, value) => sum + value, 0);
  const tr = await getTranslations("Review");
  const myReviewNode = myReview && (
    <article aria-label={tr("mineTitle")} className="flex flex-col gap-2 rounded-[10px] border-[1.5px] border-primary bg-card p-3.5">
      <div className="flex items-center gap-2.5">
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-[15px] font-semibold">{tr("mineTitle")}</span>
          <span className="text-xs text-muted-foreground">
            {[myReview.anonymous ? tr("anonymousName") : auth.status === "visitor" ? null : auth.user.name, formatTimeAgo(myReview.updatedAt, locale)]
              .filter(Boolean)
              .join(" · ")}
          </span>
        </span>
        <ReviewStars count={myReview.rating} label={tr("starsLabel", { stars: myReview.rating })} />
      </div>
      {myReview.text && <p className="text-[15px] leading-relaxed whitespace-pre-line">{hideContacts(myReview.text)}</p>}
      <ReviewManager
        courseSlug={course.slug}
        mine={{ rating: myReview.rating, text: myReview.text, anonymous: myReview.anonymous }}
        tooEarlyText={null}
        variant="actions"
        viewHref={`${routes.courseDetail(course.slug)}#reviews`}
        maxLength={openQuestionConfig.reviewMaxLength}
        numberLocale={getNumberLocale(locale)}
        labels={await getReviewLabels()}
      />
    </article>
  );
  const reviewsData: CourseReviewsData = {
    average: formatDecimal(averageRating, locale),
    averageStars: Math.round(averageRating),
    countText: t("reviews.count", { count: reviewCount }),
    breakdown: ([5, 4, 3, 2, 1] as const).map((stars) => {
      const count = ratingBreakdown[stars];
      return {
        stars: formatNumber(stars, locale),
        percent: breakdownTotal > 0 ? Math.round((count / breakdownTotal) * 100) : 0,
        label: t("reviews.breakdownLabel", { stars, count }),
      };
    }),
    reviews: detail.reviews.map((review) => ({
      id: review.id,
      studentName: review.studentName,
      avatarUrl: review.avatarUrl,
      initial: getInitial(review.studentName),
      meta: [review.gradeSlug ? (gradeNames[review.gradeSlug] ?? null) : null, formatTimeAgo(review.createdAt, locale)]
        .filter(Boolean)
        .join(" · "),
      rating: review.rating,
      ratingLabel: t("reviews.starsLabel", { rating: review.rating }),
      text: hideContacts(review.text),
    })),
    labels: {
      summary: t("reviews.summaryLabel"),
      averageStars: t("reviews.starsLabel", { rating: Math.round(averageRating) }),
      onlyEnrolled: t("reviews.onlyEnrolled"),
      readMore: t("reviews.readMore"),
      readLess: t("readLess"),
      moreMobile: t("reviews.showAll", { count: Math.max(0, detail.reviews.length - reviewPreview.mobile) }),
      moreDesktop: t("reviews.showAll", { count: Math.max(0, detail.reviews.length - reviewPreview.desktop) }),
      less: t("showLess"),
    },
  };

  // ---------- রুটিন (C-B16): লাইভ course-এ ক্লাস, রেকর্ডেড course-এ লেকচার প্রকাশ (D-95) ----------
  // (চলক বদলানো এড়াতে function; lint-এর immutability নিয়ম, P3-3b)
  const buildRoutineData = (routine: CourseRoutine): RoutineData => {
    const sorted = [...routine.items].sort((a, b) => a.startsAt.localeCompare(b.startsAt));
    const upcoming = sorted.filter((item) => !isPast(item.startsAt));
    const past = sorted.filter((item) => isPast(item.startsAt)).reverse();
    const nextId = upcoming[0]?.id;

    /** একই দিনের ক্লাস একসাথে; শিরোনামে "আজ"/"আগামীকাল"/"গতকাল" + বার ও তারিখ */
    const groupByDay = (items: typeof sorted) => {
      const days: RoutineData["upcomingDays"] = [];
      for (const item of items) {
        const key = dayKey(item.startsAt);
        let day = days.find((entry) => entry.key === key);
        if (!day) {
          const offset = daysFromToday(item.startsAt);
          const relativeDay =
            offset === 0 ? t("routine.today") : offset === 1 ? t("routine.tomorrow") : offset === -1 ? t("routine.yesterday") : null;
          const date = formatWeekdayDate(item.startsAt, locale);
          day = { key, heading: relativeDay ? `${relativeDay} · ${date}` : date, items: [] };
          days.push(day);
        }
        day.items.push({
          id: item.id,
          time: formatClock(item.startsAt, locale),
          title: localize(item.title, locale),
          kindLabel: t(`routine.kind.${item.kind}`),
          isExam: item.kind === "live-exam",
          isNext: item.id === nextId,
          nextBadge:
            item.id === nextId ? t(item.kind === "lecture-release" ? "routine.nextLecture" : "routine.next") : null,
        });
      }
      return days;
    };

    return {
      updatedText: routine.updatedAt && t("routine.updated", { date: formatDateTime(routine.updatedAt, locale) }),
      // ৭ দিনের মধ্যে বদল হলে নোটিশ (C-B16)
      notice:
        routine.updatedAt && daysAgo(routine.updatedAt) < 7
          ? t("routine.notice", { date: formatWeekdayDate(routine.updatedAt, locale) })
          : null,
      pdf: routine.pdfUrl ? { href: routine.pdfUrl, label: t("routine.pdfLabel"), text: t("routine.pdf") } : null,
      upcomingDays: groupByDay(upcoming),
      pastDays: groupByDay(past),
      labels: {
        showPast: t("routine.showPast"),
        hidePast: t("routine.hidePast"),
        noUpcoming: t("routine.noUpcoming"),
      },
    };
  };
  const routineData = routine ? buildRoutineData(routine) : null;

  // ---------- এই শ্রেণির আরো কোর্স আর সাধারণ জিজ্ঞাসা (P3-6) ----------
  const relatedCourses = await buildCourseCards(related, gradeNames, locale);
  const faqItems = [...detail.faqs]
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((faq) => ({
      id: faq.id,
      question: localize(faq.question, locale),
      answer: localize(faq.answer, locale),
    }));

  const descriptionLabels = { more: t("readMore"), less: t("readLess") };
  /** Panel-এর শিরোনাম; ভেতরের অংশ নিজ নিজ ধাপে (P3-3 থেকে) আসবে */
  const panelTitle = (text: string) => (
    <h2 className="mb-1 text-[22px] font-bold lg:text-[26px]">{text}</h2>
  );

  const tabs: CourseTab[] = [
    {
      id: "details",
      label: t("tabs.details"),
      content: (
        <>
          {panelTitle(t("aboutTitle"))}
          <CourseDescription text={description} labels={descriptionLabels} className="mt-2" />
        </>
      ),
    },
    {
      id: "syllabus",
      label: t("tabs.syllabus"),
      content: (
        <>
          {panelTitle(t("syllabusTitle"))}
          {syllabusFailed ? (
            <LoadFailed className="mt-2" />
          ) : detail.chapters.length > 0 ? (
            <CourseSyllabus data={syllabus} />
          ) : (
            <p className="text-sm text-muted-foreground">{t("syllabus.empty")}</p>
          )}
        </>
      ),
    },
    // মেন্টর না থাকলে tab-ই নেই (C-B09)
    ...(mentors.length > 0
      ? [
          {
            id: "mentors" as const,
            label: t("tabs.mentors"),
            content: (
              <>
                {panelTitle(t("mentorsTitle"))}
                <CourseMentors
                  mentors={mentors}
                  countText={t("mentors.count", { count: mentors.length })}
                  labels={{
                    moreMobile: t("mentors.showAll", { count: Math.max(0, mentors.length - mentorPreview.mobile) }),
                    moreDesktop: t("mentors.showAll", { count: Math.max(0, mentors.length - mentorPreview.desktop) }),
                    less: t("showLess"),
                  }}
                />
              </>
            ),
          },
        ]
      : []),
    // রুটিন থাকলেই tab (লাইভ ও রেকর্ডেড দুটোতেই, D-95; spec C-B09-এর "শুধু লাইভ" developer বদলেছেন)
    ...(routineData
      ? [
          {
            id: "routine" as const,
            label: t("tabs.routine"),
            content: <CourseRoutineView data={routineData} heading={t("routineTitle")} />,
          },
        ]
      : []),
    ...(showsReviews()
      ? [
          {
            id: "reviews" as const,
            label: t("tabs.reviews"),
            content: (
              <>
                {panelTitle(t("reviewsTitle"))}
                {reviewCount > 0 && (detail.reviews.length > 0 || myReview) ? (
                  <div className="mt-2">
                    <CourseReviews data={reviewsData} mine={myReviewNode} />
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">{t("reviews.empty")}</p>
                )}
              </>
            ),
          },
        ]
      : []),
  ];

  return (
    // পুরো page-এ একটাই ভিডিও popup: কেনার card, সিলেবাস, ভাসমান button সবাই এটা খোলে (P3-7)।
    // Cart-এর অবস্থা আর "card পার হয়েছে কিনা" card ও ভাসমান button দুজনেই জানে (P3-8)।
    <VideoDialogProvider
      isLoggedIn={isLoggedIn}
      labels={{
        close: t("video.close"),
        lecture: { loading: t("video.loading"), failed: t("video.failed"), retry: t("video.retry") },
      }}
    >
      <CoursePurchaseProvider courseSlug={course.slug} initialInCart={access.inCart} isLoggedIn={isLoggedIn}>
        {/* overflow-x-clip: mobile-এ card-এর pink ঢেউ কিনারার বাইরে গেলে পাশের scroll তৈরি না হয়
            (clip, hidden না — hidden দিলে ভেতরের sticky কাজ করত না) */}
        {/* pb-28 (mobile): page-এর শেষ অংশ ভাসমান ৩ button-এর (~৯৮px) নিচে ঢাকা না পড়ে (P-03-এ footer নেই)।
            iPhone-এ dock safe area-র মাপে উঁচু হয়, তাই এখানেও সেটা যোগ (D-133)। */}
        <main className="overflow-x-clip pb-[calc(7rem+env(safe-area-inset-bottom))] lg:pb-16">
          {/* Desktop-এ ৩টা জায়গা grid-এ বাঁধা: নাম (১ম কলাম, ১ম সারি), tab (১ম কলাম, ২য় সারি),
              কেনার card (২য় কলাম, দুই সারি জুড়ে)। Card দুই সারি জুড়ে থাকায় sticky হয়ে tab-এর অংশ শেষ
              হওয়া পর্যন্ত পাশে থাকে, তারপর থামে (C-B03, C-B20)। আটকানোর হিসাব `StickyPurchaseFrame`-এ (D-85)। `grid-rows-[auto_1fr]`: card-এর
              উচ্চতা প্রথম সারিকে (ধূসর অংশ) লম্বা করে না, বাড়তি জায়গা ২য় সারিতে যায়। */}
          <div className="mx-auto max-w-page px-4 pt-4 lg:grid lg:grid-cols-[minmax(0,1fr)_380px] lg:grid-rows-[auto_1fr] lg:gap-x-10 lg:px-6 lg:pt-0">
            {/* নাম আর বর্ণনা (শুধু desktop; mobile-এ নাম card-এ, বর্ণনা "বিস্তারিত" tab-এ, P3-2)।
                ধূসর পটভূমি পুরো screen-এর চওড়ায় যায়: box-shadow ছড়িয়ে দুই পাশে, clip-path দিয়ে
                উপর-নিচে কাটা। Box-shadow page-কে চওড়া করে না, তাই পাশের scroll তৈরি হয় না। */}
            <section
              aria-labelledby="course-title"
              className="hidden bg-muted pt-10 pb-8 [clip-path:inset(0_-100vmax)] [box-shadow:0_0_0_100vmax_var(--muted)] lg:col-start-1 lg:row-start-1 lg:flex lg:flex-col lg:gap-3.5"
            >
              <h1 id="course-title" className="text-[34px] leading-[1.3] font-bold text-balance">
                {title}
              </h1>
              <CourseDescription text={description} labels={descriptionLabels} />
            </section>

            {/* Desktop-এ sticky মোড়ক: header ছুঁলেই আটকায়, আটকে থাকলে pink আভা ও ঢেউ (D-85) */}
            <StickyPurchaseFrame>
              <PurchaseCard data={card} />
            </StickyPurchaseFrame>

            {/* Tab (C-B02, C-B20): mobile-এ card-এর নিচে, desktop-এ নামের নিচে বাম কলামে */}
            <div className="min-w-0 lg:col-start-1 lg:row-start-2">
              <CourseTabs tabs={tabs} label={t("tabsLabel")} />
            </div>
          </div>

          {/* Tab-এর নিচে, যে tab-ই খোলা থাকুক (C-B02, C-B20): আরো কোর্স → সাধারণ জিজ্ঞাসা।
              Grid-এর বাইরে বলে desktop-এর sticky card এখানে পৌঁছানোর আগেই থামে (C-B03)। */}
          <div className="mt-8 lg:mt-12">
            <RelatedCourses
              courses={relatedCourses}
              viewAllHref={courseListHref(course.gradeSlug, "all")}
              labels={{
                title: t("related.title"),
                viewAll: tc("viewAll"),
                viewAllShort: t("related.viewAllShort"),
                details: tc("details"),
              }}
            />
            <CourseFaq title={t("faqTitle")} items={faqItems} />
          </div>
        </main>

        <CourseFloatingDock
          actions={dockActions}
          inCartActions={dockInCartActions}
          navLabel={tq("navLabel")}
          whatsapp={{ href: whatsappUrl(), label: tq("whatsapp") }}
        />
      </CoursePurchaseProvider>
    </VideoDialogProvider>
  );
}
