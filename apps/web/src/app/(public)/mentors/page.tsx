import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { UsersRoundIcon } from "lucide-react";
import { FloatingActions } from "@/components/layout/floating-actions";
import { toMentorCard } from "@/components/mentor/mentor-card-data";
import { MentorList } from "@/components/mentor-list/mentor-list";
import { MENTOR_LIST_PAGE_SIZE, routes, siteConfig } from "@/config/site";
import { defaultLocale, isLocale } from "@/i18n/config";
import { formatNumber } from "@/lib/format";
import { localize } from "@/lib/localized";
import { getDisplay, getMentors } from "@/lib/public-site";
import { cn } from "@/lib/utils";
import { filledButton } from "@/components/common/buttons";
import { EmptyState } from "@/components/common/empty-state";
import { LoadFailed } from "@/components/common/load-failed";

/** পুরো page-ই API-র ৬০ সেকেন্ডের cache থেকে, তাই ফাঁকা কাঠামো না দেখিয়ে তৈরি page-এর জন্য এক মুহূর্ত অপেক্ষা */
export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Mentors");
  return { title: `${t("title")} | ${siteConfig.name}` };
}

// P-04 মেন্টর তালিকা (spec 26; canvas 01–06): "আমাদের মেন্টর", মোট সংখ্যা, বিষয়ের button, Home-এর একই card।
// কেউ প্রকাশিত না থাকলে শুধু "শিগগিরই আসছে" (ML-B05)। Login লাগে না।
export default async function MentorsPage() {
  const rawLocale = await getLocale();
  const locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const t = await getTranslations("Mentors");
  const n = (value: number) => formatNumber(value, locale);

  const [loaded, display] = await Promise.all([getMentors(), getDisplay()]);
  const mentors = loaded ?? [];
  // যে বিষয়ে মেন্টর আছেন, প্রথম মেন্টরের ক্রমে
  const subjects = [...new Map(mentors.map((mentor) => [mentor.subjectSlug, localize(mentor.subject, locale)]))].map(
    ([slug, name]) => ({ slug, name })
  );
  const counts: Record<string, string> = { "": t("count", { count: n(mentors.length) }) };
  for (const subject of subjects) {
    const count = mentors.filter((mentor) => mentor.subjectSlug === subject.slug).length;
    counts[subject.slug] = t("countSubject", { subject: subject.name, count: n(count) });
  }

  return (
    <>
      <main className="mx-auto max-w-page px-4 pt-6 pb-10 lg:px-6 lg:pt-10 lg:pb-16">
        <h1 className="text-[22px] font-bold lg:text-[30px]">{t("title")}</h1>
        {loaded === null ? (
          <LoadFailed className="mt-6" />
        ) : mentors.length === 0 ? (
          <EmptyState
            className="mt-6"
            icon={<UsersRoundIcon aria-hidden="true" />}
            title={t("empty.title")}
            action={
              <Link href={routes.courses} className={cn(filledButton, "px-5")}>
                {t("empty.action")}
              </Link>
            }
          >
            {t("empty.text")}
          </EmptyState>
        ) : (
          // URL পড়ে (useSearchParams), তাই Suspense-এর ভেতরে; page প্রতি request-এ render (D-09)
          <Suspense>
            <MentorList
              mentors={mentors.map((mentor) => ({ ...toMentorCard(mentor, locale, display), subjectSlug: mentor.subjectSlug }))}
              subjects={display.mentor.showSubjectFilter ? subjects : []}
              pageSize={MENTOR_LIST_PAGE_SIZE}
              labels={{
                group: t("subjectGroup"),
                all: t("all"),
                counts,
                more: Array.from({ length: mentors.length + 1 }, (_, count) => t("more", { count: n(count) })),
              }}
            />
          </Suspense>
        )}
      </main>
      <FloatingActions />
    </>
  );
}
