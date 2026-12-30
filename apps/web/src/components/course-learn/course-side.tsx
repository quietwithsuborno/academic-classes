import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ChevronRightIcon } from "lucide-react";
import { PortalIcon } from "@/components/portal/portal-icon";
import { routes } from "@/config/site";
import { isUploaded, lecturesOf } from "@/lib/course-learning";
import { formatNumber } from "@/lib/format";
import { countMockHeldLiveExams } from "@/lib/mock-data/live-exams";
import { usesApi } from "@/lib/api/session";
import type { LearningSubject } from "@/lib/types";
import { cn } from "@/lib/utils";
import type { LoadedCourse } from "./load-course";

const box = "rounded-[10px] border bg-card px-4 pt-3.5 pb-1.5";
const heading = "pb-2.5 text-base font-bold";

/** এই কোর্স আর বিষয় বাছাই করা অবস্থায় খোলে (D-198): সেই page-এ শুধু এই বিষয়ের জিনিস */
async function subjectLinks(slug: string, subjectId: string) {
  const t = await getTranslations("Portal.nav");
  return (["routine", "exams", "homework", "results"] as const).map((key) => ({
    key,
    href: `${routes[key]}?course=${slug}&subject=${subjectId}`,
    label: t(key),
  }));
}

/** "বিষয়ের তথ্য" আর "এই বিষয়ের" link (CC-B01, developer 12 Dec, D-198): বড় desktop-এ ডানে, tablet-এ তথ্যটা নিচে,
 *  mobile-এ নেই। সংখ্যাগুলো এখন যে বিষয় খোলা তার, আর শুধু এখন পর্যন্ত আপলোড হওয়া লেকচার ধরে।
 *  `bottom` (রিভিউ card) সবার শেষে (developer, D-199)। */
export async function CourseSide({
  data,
  subject,
  bottom,
}: {
  data: LoadedCourse;
  subject: LearningSubject;
  bottom?: React.ReactNode;
}) {
  const { course, learning, locale, now } = data;
  const t = await getTranslations("CourseLearn.info");
  const n = (value: number) => formatNumber(value, locale);
  const uploaded = lecturesOf(subject).filter(({ lecture }) => isUploaded(learning, lecture, now));
  const chaptersDone = subject.chapters.filter((chapter) =>
    chapter.lectures.some((lecture) => isUploaded(learning, lecture, now))
  ).length;
  const minutes = uploaded.reduce((sum, { lecture }) => sum + (lecture.durationMinutes ?? 0), 0);
  // পরীক্ষা, রুটিন আর হোমওয়ার্ক API-তে এখনো নেই
  const showsExams = !usesApi();
  const practiceCount = uploaded.filter(({ lecture }) => lecture.practice).length;
  const liveExamCount = countMockHeldLiveExams(course.slug, subject.id);

  const rows: [label: string, value: string][] = [
    [t("chapters"), t("chapterValue", { done: n(chaptersDone), total: n(subject.chapters.length) })],
    [
      t(learning.layout === 4 ? "classes" : "lectures"),
      t("lectureValue", { count: n(uploaded.length), hours: n(Math.round(minutes / 60)) }),
    ],
    ...(showsExams
      ? ([
          [t("practice"), t("count", { count: n(practiceCount) })],
          [t("liveExams"), t("count", { count: n(liveExamCount) })],
        ] satisfies [string, string][])
      : []),
  ];

  return (
    <aside className="hidden flex-col gap-4 md:flex">
      <section aria-labelledby="course-info-title" className={box}>
        <h2 id="course-info-title" className={heading}>
          {t("title")}
        </h2>
        <dl className="text-sm">
          {rows.map(([label, value]) => (
            <div key={label} className="flex justify-between gap-3 border-t py-2.5">
              <dt className="shrink-0 text-muted-foreground">{label}</dt>
              <dd className="text-right font-semibold">{value}</dd>
            </div>
          ))}
        </dl>
      </section>
      {showsExams && <nav aria-labelledby="course-links-title" className={cn("hidden xl:block", box)}>
        <h2 id="course-links-title" className={heading}>
          {t("links")}
        </h2>
        <ul>
          {(await subjectLinks(course.slug, subject.id)).map((link) => (
            <li key={link.key} className="border-t">
              <Link
                href={link.href}
                className="flex min-h-11 items-center gap-2.5 rounded px-1 text-[15px] hover:text-primary focus-visible:outline-2 focus-visible:outline-primary"
              >
                <PortalIcon name={link.key} className="size-[18px]" />
                <span className="flex-1">{link.label}</span>
                <ChevronRightIcon aria-hidden="true" className="size-4" />
              </Link>
            </li>
          ))}
        </ul>
      </nav>}
      {bottom}
    </aside>
  );
}

/** Mobile থেকে ছোট desktop: "এই বিষয়ের" link এক সারি chip */
export async function CourseLinkChips({ slug, subjectId }: { slug: string; subjectId: string }) {
  if (usesApi()) return null;
  const t = await getTranslations("CourseLearn.info");
  return (
    <nav aria-label={t("links")} className="xl:hidden">
      <ul className="-mx-4 flex gap-2 overflow-x-auto px-4 py-0.5 [scrollbar-width:none] md:mx-0 md:px-0.5">
        {(await subjectLinks(slug, subjectId)).map((link) => (
          <li key={link.key} className="shrink-0">
            <Link
              href={link.href}
              className="flex min-h-11 items-center gap-2 rounded-full border-[1.5px] border-input bg-card px-4 text-sm transition-colors hover:border-primary/60 hover:text-primary focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
            >
              <PortalIcon name={link.key} className="size-4" />
              {link.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
