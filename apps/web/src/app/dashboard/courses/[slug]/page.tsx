import { Suspense } from "react";
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { InfoIcon } from "lucide-react";
import { CourseReviewCard } from "@/components/review/review-data";
import { getMockMyReview, getMockReviewEligibility } from "@/lib/mock-data/reviews";
import { EmptyNote } from "@/components/common/empty-state";
import { ChapterList } from "@/components/course-learn/chapter-list";
import { CourseActions } from "@/components/course-learn/course-actions";
import { CourseBanner, CourseHeader } from "@/components/course-learn/course-header";
import { CourseLinkChips, CourseSide } from "@/components/course-learn/course-side";
import { LectureTabs } from "@/components/course-learn/lecture-tabs";
import { LoadFailed } from "@/components/common/load-failed";
import { loadCourse } from "@/components/course-learn/load-course";
import { RefreshAt } from "@/components/course-learn/refresh-at";
import { siteConfig } from "@/config/site";
import { defaultLocale, isLocale } from "@/i18n/config";
import { archiveLearning, nextChangeAt } from "@/lib/course-learning";
import { showsReviews } from "@/lib/public-site";
import { localize } from "@/lib/localized";
import { getStudyTitle } from "@/lib/study";

type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ subject?: string | string[]; view?: string | string[]; chapter?: string | string[] }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const t = await getTranslations("CourseLearn");
  const rawLocale = await getLocale();
  const title = await getStudyTitle(slug);
  const name = title ? localize(title, isLocale(rawLocale) ? rawLocale : defaultLocale) : t("pageTitle");
  return { title: `${name} | ${siteConfig.name}` };
}

// Portal-এর page-এর ভেতরের navigation-ও cookie-নির্ভর আর blocking (D-142)
export const instant = false;

// URL পড়া অংশ Suspense-এর ভেতরে (cacheComponents, D-78)
export default function CourseLearnPage(props: Props) {
  return (
    <Suspense
      fallback={<div aria-busy="true" className="h-[480px] animate-pulse rounded-[10px] border bg-card motion-reduce:animate-none" />}
    >
      <CourseLearnContent {...props} />
    </Suspense>
  );
}

// D-09 কোর্সের ভেতরের page (spec 13): উপরে কোর্সের box, নিচে এক বিষয়ের অধ্যায় ও লেকচার। কোন বিষয়: `?subject=` (D-11
// থেকে), না থাকলে শেষবার যেটায় পড়ছিল। সব লেখা server-এ।
async function CourseLearnContent({ params, searchParams }: Props) {
  const data = await loadCourse(params);
  if (!data) return <LoadFailed />;
  const { course, learning, now } = data;
  const t = await getTranslations("CourseLearn");
  const { subject: wanted, view, chapter } = await searchParams;
  const subject =
    learning.subjects.find((item) => item.id === wanted) ??
    learning.subjects.find((item) => item.id === learning.lastSubjectId) ??
    learning.subjects.at(0);
  if (!subject) return <EmptyNote>{t("noChapters")}</EmptyNote>;
  // আগের বছরের ক্লাস (D-243): এই বিষয়ে Admin কিছু না দিলে tab-ই নেই
  const archive = learning.archive.find((item) => item.id === subject.id);
  const showArchive = view === "archive" && archive !== undefined;
  const changeAt = nextChangeAt(learning, now);
  // Layout-1-এ সব খোলা, তাই নিয়মের লাইন নেই (CC-B06)
  const showRule = learning.access === "active" || learning.access === "old";
  const rule = showArchive ? t("archive.note") : showRule && learning.layout !== 1 ? t(`rule.layout${learning.layout}`) : null;
  const [myReview, eligibility] = await Promise.all([getMockMyReview(course.slug), getMockReviewEligibility(course.slug)]);
  const reviewCard = (className: string) => showsReviews() && (
    <CourseReviewCard courseSlug={course.slug} locale={data.locale} mine={myReview} eligibility={eligibility} className={className} />
  );

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_300px] xl:items-start xl:gap-6">
      {changeAt !== null && <RefreshAt key={now} at={changeAt} />}
      <div className="flex min-w-0 flex-col gap-3 lg:gap-3.5">
        <CourseBanner data={data} />
        <CourseHeader data={data}>
          <CourseActions data={data} subject={subject} />
        </CourseHeader>
        {rule && (
          <p className="flex items-start gap-2 text-sm text-muted-foreground">
            <InfoIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            {rule}
          </p>
        )}
        <CourseLinkChips slug={course.slug} subjectId={subject.id} />
        <ChapterList
          key={`${subject.id}-${showArchive ? `archive-${chapter}` : "current"}`}
          data={showArchive ? { ...data, learning: archiveLearning(learning) } : data}
          subject={showArchive ? archive : subject}
          tabs={archive && <LectureTabs slug={course.slug} subjectId={subject.id} archive={showArchive} />}
          openChapterId={showArchive && typeof chapter === "string" ? chapter : undefined}
        />
        {/* D-17: mobile/tablet-এ লেকচারের তালিকার নিচে (আগে লেকচারের আগে ছিল, D-235), বড় desktop-এ ডানে সবার নিচে (RV-B01, D-199) */}
        {reviewCard("xl:hidden")}
      </div>
      <CourseSide data={data} subject={subject} bottom={reviewCard("hidden xl:block")} />
    </div>
  );
}
