import type { ReactNode } from "react";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { CheckIcon, ChevronRightIcon, ClockIcon, HistoryIcon, LockIcon } from "lucide-react";
import { focusRing } from "@/components/common/buttons";
import { archiveSettings, routes } from "@/config/site";
import { lectureStatus, nextLiveClass, progressOf, resumeTarget, upcomingTime } from "@/lib/course-learning";
import { formatNumber } from "@/lib/format";
import { localize } from "@/lib/localized";
import { formatMonthYear } from "@/lib/schedule-format";
import type { LearningSubject } from "@/lib/types";
import { cn } from "@/lib/utils";
import { LectureRow } from "./lecture-row";
import type { LoadedCourse } from "./load-course";
import { EmptyNote } from "@/components/common/empty-state";

// অধ্যায়ের box (CC-B02): শুরুতে শুধু চলতি অধ্যায় খোলা, একাধিক একসাথে খোলা যায়। খোলা-বন্ধ browser-এর নিজের
// `<details>`, তাই JavaScript লাগে না।
// এই বিষয়ের আর্কাইভ থাকলে (D-243) শিরোনামের নিচে tab (`tabs`), আর শুরু না হওয়া অধ্যায়ের নিচে তার আগের বছরের ক্লাসের link।
export async function ChapterList({
  data,
  subject,
  tabs,
  openChapterId,
}: {
  data: LoadedCourse;
  subject: LearningSubject;
  tabs?: ReactNode;
  /** Link থেকে আসা অধ্যায়, শুরুতে এটা খোলা */
  openChapterId?: string;
}) {
  const { learning, locale, now } = data;
  const t = await getTranslations("CourseLearn");
  const n = (value: number) => formatNumber(value, locale);
  const live = learning.layout === 4;
  const next = nextLiveClass(learning, now);
  const archive = learning.archive.find((item) => item.id === subject.id);
  const current =
    subject.chapters.find((chapter) => chapter.id === openChapterId) ??
    (next?.subject.id === subject.id ? next : resumeTarget(learning, subject, now))?.chapter ?? subject.chapters[0];

  return (
    <section aria-labelledby="subject-title" className="flex flex-col gap-3 lg:gap-3.5">
      {/* শিরোনাম "লেকচারসমূহ" (developer, 12 Dec, D-197); বিষয়ের নাম উপরের box-এ লেকচারের অবস্থানে থাকে */}
      <h2 id="subject-title" className="text-lg font-bold lg:text-[22px]">
        {t("lectureList")}
      </h2>
      {tabs}
      {subject.chapters.length === 0 && (
        <EmptyNote>{t("noChapters")}</EmptyNote>
      )}
      {subject.chapters.map((chapter) => {
        const statuses = chapter.lectures.map((lecture) => lectureStatus(learning, subject, lecture, now));
        const { completed, total } = progressOf(chapter.lectures);
        const scheduled = total > 0 && statuses.every((status) => status === "scheduled");
        const locked = total > 0 && statuses.every((status) => status === "locked");
        const opensAt = chapter.lectures.map((lecture) => upcomingTime(lecture, now)).find((time) => time !== null);
        const done = total > 0 && completed === total;
        const Icon = scheduled ? ClockIcon : locked ? LockIcon : done ? CheckIcon : null;
        const isCurrent = chapter.id === current?.id;
        const oldChapter =
          archiveSettings.showChapterLink && scheduled
            ? archive?.chapters.find((item) => item.forChapterId === chapter.id)
            : undefined;
        return (
          <div key={chapter.id} id={chapter.id} className="flex scroll-mt-24 flex-col">
            <details
              open={isCurrent}
              className={cn(
                "group rounded-[10px] border bg-card",
                isCurrent && "border-primary/60 shadow-[0_4px_14px_rgb(0_0_0/0.10)] dark:shadow-[0_4px_14px_rgb(0_0_0/0.45)]"
              )}
            >
              <summary className="flex min-h-[70px] cursor-pointer list-none items-center gap-2.5 rounded-[10px] px-3 py-2.5 transition-colors hover:bg-accent/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary lg:px-4 [&::-webkit-details-marker]:hidden">
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] text-muted-foreground">{t("chapter", { number: n(chapter.number) })}</p>
                  <h3 className="text-base leading-snug font-bold lg:text-[17px]">{localize(chapter.title, locale)}</h3>
                </div>
                <span
                  className={cn(
                    "flex shrink-0 items-center gap-1 text-[13px]",
                    scheduled || locked ? "text-muted-foreground" : "font-semibold"
                  )}
                >
                  {Icon && <Icon aria-hidden="true" className={cn("size-4", Icon === CheckIcon && "text-primary")} />}
                  {locked && <span className="sr-only">{t("status.locked")}</span>}
                  {scheduled
                    ? opensAt
                      ? t(live ? "startsIn" : "opensIn", { month: formatMonthYear(opensAt, locale) })
                      : t("opensLater")
                    : !learning.tracksProgress
                      ? t("lectureCount", { count: n(total) })
                      : t(live ? "chapterWatched" : "chapterDone", { completed: n(completed), total: n(total) })}
                </span>
                <ChevronRightIcon
                  aria-hidden="true"
                  className="size-5 shrink-0 transition-transform group-open:rotate-90 motion-reduce:transition-none"
                />
              </summary>
              <ul className="flex flex-col gap-1.5 border-t px-3 py-2.5 lg:px-4">
                {chapter.lectures.map((lecture, index) => (
                  <LectureRow
                    key={lecture.id}
                    data={data}
                    subject={subject}
                    position={{ chapter, lecture, lectureNumber: index + 1 }}
                    t={t}
                  />
                ))}
              </ul>
            </details>
            {oldChapter && (
              <Link
                href={routes.courseArchive(data.course.slug, subject.id, oldChapter.id)}
                className={cn(
                  "mx-3 flex min-h-11 items-center gap-2 rounded-b-[10px] border border-t-0 bg-muted px-3 text-sm font-semibold text-primary hover:underline lg:mx-4",
                  focusRing
                )}
              >
                <HistoryIcon aria-hidden="true" className="size-4 shrink-0" />
                {t("archive.chapterLink")}
                <span className="sr-only">: {localize(chapter.title, locale)}</span>
              </Link>
            )}
          </div>
        );
      })}
    </section>
  );
}
