import Link from "next/link";
import { CheckIcon, ClockIcon, LockIcon, PlayIcon } from "lucide-react";
import { focusRing } from "@/components/common/buttons";
import { closedReason, lectureNotice, lectureTitle, type CourseLearnT } from "@/components/course-learn/lecture-text";
import type { LoadedCourse } from "@/components/course-learn/load-course";
import { NoticeButton } from "@/components/course-learn/notice-button";
import { lectureSettings, routes } from "@/config/site";
import { lecturesOf, lectureStatus, progressOf } from "@/lib/course-learning";
import { formatNumber } from "@/lib/format";
import { localize } from "@/lib/localized";
import type { LearningSubject } from "@/lib/types";
import { cn } from "@/lib/utils";
import { ChapterFold } from "./chapter-fold";
import type { LectureT } from "./lecture-text";
import { EndedSwitch } from "./lecture-view";

/**
 * ডানের "অধ্যায়সমূহ" (spec: অধ্যায়ের dropdown): এই বিষয়ের সব অধ্যায়, যে লেকচার চলছে তার অধ্যায় খোলা।
 * খোলা-বন্ধ আর ৪টা লেকচারের উচ্চতা `ChapterFold`-এ। বন্ধ লেকচারে চাপলে কারণের বার্তা (D-09-এর মতো)।
 */
export function LectureChapters({
  data,
  subject,
  currentId,
  t,
  tc,
  title,
}: {
  data: LoadedCourse;
  subject: LearningSubject;
  currentId: string;
  t: LectureT;
  tc: CourseLearnT;
  title: string;
}) {
  const { course, learning, locale, now } = data;
  const n = (value: number) => formatNumber(value, locale);
  const positions = lecturesOf(subject);

  return (
    <section aria-labelledby="lecture-chapters" className="flex flex-col gap-1 rounded-[10px] border bg-card px-2 pt-3 pb-2">
      <h2 id="lecture-chapters" className="px-3 pb-1 text-base font-bold">
        {title}
      </h2>
      <ul className="flex flex-col gap-1">
        {subject.chapters.map((chapter, index) => {
          const { completed, total } = progressOf(chapter.lectures);
          const count = { completed: n(completed), total: n(total) };
          const open = chapter.lectures.some((lecture) => lecture.id === currentId);
          return (
            <li key={chapter.id} className={cn(index > 0 && "border-t pt-1")}>
              <ChapterFold
                // অন্য অধ্যায়ের লেকচারে গেলে সেই অধ্যায় খোলা অবস্থায় শুরু হয়
                key={open ? currentId : "other"}
                defaultOpen={open}
                listLabel={t("chapters.lecturesOf", { number: n(chapter.number) })}
                header={
                  <>
                    <span className="flex min-w-0 flex-1 flex-col leading-snug">
                      <span className="text-xs text-muted-foreground">{tc("chapter", { number: n(chapter.number) })}</span>
                      <span className="text-[15px] font-bold">{localize(chapter.title, locale)}</span>
                    </span>
                    <span className="text-[13px] whitespace-nowrap text-muted-foreground">
                      {learning.tracksProgress ? t(completed === total && total > 0 ? "chapters.allDone" : completed > 0 ? "chapters.done" : "chapters.count", count) : tc("lectureCount", { count: n(total) })}
                    </span>
                  </>
                }
              >
                {positions
                  .filter((position) => position.chapter.id === chapter.id)
                  .map((position) => {
                    const { lecture } = position;
                    const current = lecture.id === currentId;
                    const status = lectureStatus(learning, subject, lecture, now);
                    const closed = status === "locked" || status === "scheduled";
                    const reason = closedReason(tc, data, subject, position);
                    const minutes = lecture.durationMinutes ? tc("minutes", { minutes: n(lecture.durationMinutes) }) : null;
                    const practice =
                      lecture.practice?.bestScore != null
                        ? t("chapters.practice", { score: n(lecture.practice.bestScore), total: n(lecture.practice.questionCount) })
                        : null;
                    const meta = current ? (
                      <EndedSwitch
                        watching={t("chapters.watching")}
                        ended={[minutes, t("chapters.justDone")].filter(Boolean).join(" · ")}
                      />
                    ) : status === "scheduled" ? (
                      reason
                    ) : (
                      [minutes, closed ? reason : practice].filter(Boolean).join(" · ")
                    );
                    const doneIcon = (
                      <span
                        role="img"
                        aria-label={t("chapters.status.completed")}
                        className="flex size-[30px] shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground"
                      >
                        <CheckIcon aria-hidden="true" className="size-4" />
                      </span>
                    );
                    const playingIcon = (
                      <span
                        role="img"
                        aria-label={t("chapters.status.current")}
                        className="flex size-[30px] shrink-0 items-center justify-center rounded-full border-2 border-primary text-primary"
                      >
                        <PlayIcon aria-hidden="true" className="size-3.5 fill-current" />
                      </span>
                    );
                    const icon = current ? (
                      <EndedSwitch watching={playingIcon} ended={doneIcon} />
                    ) : status === "completed" ? (
                      doneIcon
                    ) : (
                      <span
                        role="img"
                        aria-label={t(`chapters.status.${closed ? status : "open"}`)}
                        className={cn(
                          "flex size-[30px] shrink-0 items-center justify-center rounded-full",
                          closed ? "bg-muted text-muted-foreground" : "border-[1.5px] border-primary text-primary"
                        )}
                      >
                        {status === "scheduled" ? (
                          <ClockIcon aria-hidden="true" className="size-3.5" />
                        ) : closed ? (
                          <LockIcon aria-hidden="true" className="size-3.5" />
                        ) : (
                          <PlayIcon aria-hidden="true" className="size-3.5" />
                        )}
                      </span>
                    );
                    const body = (
                      <>
                        {icon}
                        <span className="flex min-w-0 flex-1 flex-col">
                          <span className={cn("text-[15px] leading-snug font-semibold", closed && "text-muted-foreground")}>
                            {lectureTitle(tc, data, position)}
                          </span>
                          {lectureSettings.showLectureMeta && meta && (
                            <span className="text-[13px] leading-snug text-muted-foreground">{meta}</span>
                          )}
                        </span>
                      </>
                    );
                    // তালিকা overflow কাটে, তাই focus-এর দাগ ভেতরের দিকে
                    const row = cn("flex min-h-14 items-center gap-3 rounded-[10px] px-2.5 py-2", focusRing, "focus-visible:-outline-offset-2");
                    return (
                      <li key={lecture.id}>
                        {closed ? (
                          <NoticeButton
                            notice={lectureNotice(tc, data, subject, position)}
                            className={cn(row, "w-full cursor-pointer text-left transition-colors hover:bg-muted")}
                          >
                            {body}
                          </NoticeButton>
                        ) : (
                          <Link
                            href={routes.lecture(course.slug, lecture.id, current ? 0 : lecture.resumeAtSeconds)}
                            aria-current={current ? "page" : undefined}
                            className={cn(row, "transition-colors hover:bg-muted", current && "bg-muted")}
                          >
                            {body}
                          </Link>
                        )}
                      </li>
                    );
                  })}
              </ChapterFold>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
