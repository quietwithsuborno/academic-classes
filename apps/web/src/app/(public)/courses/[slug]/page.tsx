import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getLocale } from "next-intl/server";
import { LoadFailed } from "@/components/common/load-failed";
import { CourseDetailView } from "@/components/course-detail/course-detail-view";
import { routes, siteConfig } from "@/config/site";
import { defaultLocale, isLocale } from "@/i18n/config";
import { localize } from "@/lib/localized";
import { getCoursePage } from "@/lib/public-site";

/**
 * ঠিকানা আসলে আছে কি না জেনে তবে উত্তর পাঠানো হয় (আসল 404 আর redirect), তাই আগেভাগে ফাঁকা কাঠামো পাঠানো যায় না।
 * তথ্য ৬০ সেকেন্ডের cache থেকে আসে, অপেক্ষা সামান্য।
 */
export const instant = false;

type Props = { params: Promise<{ slug: string }> };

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
  return <CourseDetailView data={data} />;
}
