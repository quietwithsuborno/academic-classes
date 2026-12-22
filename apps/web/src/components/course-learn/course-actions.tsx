import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ChevronRightIcon, PlayIcon, RadioIcon } from "lucide-react";
import { routes } from "@/config/site";
import { lectureStatus, lecturesOf, nextLiveClass, resumeTarget, type LecturePosition } from "@/lib/course-learning";
import { formatNumber } from "@/lib/format";
import { formatClock, formatSessionDay } from "@/lib/schedule-format";
import type { LearningSubject } from "@/lib/types";
import { cn } from "@/lib/utils";
import { lectureNotice, positionText } from "./lecture-text";
import type { LoadedCourse } from "./load-course";
import { NoticeButton } from "./notice-button";

const focus = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";
const detailsButton = cn(
  "flex min-h-12 items-center justify-center rounded-lg border-[1.5px] border-primary bg-background px-2 py-1.5 text-center text-[15px] font-semibold text-primary transition-colors hover:bg-accent",
  focus
);
const bigButton = cn(
  "flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-primary px-3 py-1.5 text-center text-[15px] leading-snug font-semibold text-primary-foreground transition-colors hover:bg-primary/90 lg:text-base",
  focus
);
const classBox = "flex flex-col gap-3 rounded-[10px] p-3.5 md:flex-row md:items-center";
const classPill =
  "flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-lg px-4 text-[15px] font-semibold whitespace-nowrap";

// D-09-এর উপরের box-এর button: রেকর্ডেড কোর্সে যেখানে থেমেছিল (CC-B01), লাইভ কোর্সে পরের বা চলমান ক্লাস (CC-B07);
// পাশে "বিস্তারিত দেখো" (D-11)। দেখার সময় শেষ হলে বা পেমেন্ট যাচাই চললে শুধু "বিস্তারিত দেখো"।
export async function CourseActions({ data, subject }: { data: LoadedCourse; subject: LearningSubject }) {
  const { course, learning, locale, now } = data;
  const t = await getTranslations("CourseLearn");
  const details = (
    <Link href={routes.courseSubjects(course.slug)} className={detailsButton}>
      {t("details")}
    </Link>
  );

  if (learning.access === "expired" || learning.access === "payment-pending") {
    return <div className="grid md:grid-cols-[200px]">{details}</div>;
  }

  const next = nextLiveClass(learning, now);
  if (next) {
    const startsAt = next.lecture.startsAt ?? "";
    const day = formatSessionDay(startsAt, locale, { today: t("today"), tomorrow: t("tomorrow") });
    const info = (
      <span className="flex min-w-0 flex-1 items-center gap-3">
        <RadioIcon aria-hidden="true" className="size-6 shrink-0" />
        <span className="flex min-w-0 flex-col">
          <span className={cn("text-sm", next.live ? "font-semibold" : "text-muted-foreground")}>
            {next.live ? `● ${t("liveNow")}` : t("nextClass")}
          </span>
          <span className="font-bold">{positionText(t, data, next.subject, next)}</span>
        </span>
      </span>
    );
    return (
      <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_170px]">
        {next.live ? (
          <Link
            href={routes.liveClass(course.slug, next.lecture.id)}
            className={cn(
              classBox,
              "bg-primary text-primary-foreground shadow-[0_6px_16px_rgb(0_0_0/0.2)] transition-colors hover:bg-primary/90",
              focus
            )}
          >
            {info}
            <span className={cn(classPill, "bg-background text-primary")}>
              {t("joinClass")}
              <ChevronRightIcon aria-hidden="true" className="size-[18px]" />
            </span>
          </Link>
        ) : (
          <div className={cn(classBox, "bg-muted")}>
            {info}
            <span className={cn(classPill, "bg-foreground/8 text-muted-foreground")}>
              {t("startsAt", { time: `${day} ${formatClock(startsAt, locale)}` })}
            </span>
          </div>
        )}
        {details}
      </div>
    );
  }

  // রেকর্ডেড কোর্স (developer, 12 Dec, D-197): উপরে "তোমার সর্বশেষ দেখা ক্লাস" + কোন লেকচার, button "পুনরায় দেখো"
  // (সেই লেকচার, যেখানে থেমেছিল)। কিছুই দেখা না হলে প্রথম লেকচার: "তোমার প্রথম ক্লাস" + "দেখা শুরু করো"।
  // পাশে পরের লেকচারের button "অধ্যায় ২ · লেকচার ৩ দেখো" (D-199); শেষ লেকচার দেখা হলে নেই। বন্ধ থাকলে prompt (CC-B06)।
  const lectures = lecturesOf(subject);
  const lastIndex = lectures.findIndex(({ lecture }) => lecture.id === subject.lastLectureId);
  const last = lastIndex >= 0 ? lectures[lastIndex] : undefined;
  const nextLecture = last ? lectures[lastIndex + 1] : undefined;
  const target = last ?? resumeTarget(learning, subject, now);
  const rewatchAction = last
    ? {
        href: routes.lecture(course.slug, last.lecture.id),
        label: t("notice.rewatch", { number: formatNumber(last.lectureNumber, locale) }),
      }
    : null;

  const watchButton = (position: LecturePosition, text: string) => {
    const status = lectureStatus(learning, subject, position.lecture, now);
    const label = (
      <>
        <PlayIcon aria-hidden="true" className="size-[18px] shrink-0" />
        {text}
      </>
    );
    return status === "scheduled" || status === "locked" ? (
      <NoticeButton
        className={bigButton}
        notice={lectureNotice(t, data, subject, position, { action: rewatchAction })}
      >
        {label}
      </NoticeButton>
    ) : (
      <Link href={routes.lecture(course.slug, position.lecture.id, position.lecture.resumeAtSeconds)} className={bigButton}>
        {label}
      </Link>
    );
  };
  const nextText =
    nextLecture &&
    t("watchNext", {
      position: [
        t("chapter", { number: formatNumber(nextLecture.chapter.number, locale) }),
        t("lecture", { number: formatNumber(nextLecture.lectureNumber, locale) }),
      ].join(" · "),
    });

  return (
    <>
      {target && (
        <div className="flex flex-col gap-0.5">
          {/* গাঢ় আর বড়, যাতে চোখে পড়ে (developer, D-199) */}
          <p className="text-[15px] font-semibold lg:text-[17px]">{t(last ? "lastWatched" : "firstClass")}</p>
          <p className="text-lg leading-snug font-bold lg:text-[22px]">{positionText(t, data, subject, target)}</p>
        </div>
      )}
      <div
        className={cn(
          "grid gap-2 md:gap-3",
          nextLecture
            ? "grid-cols-2 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_200px]"
            : "grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] md:grid-cols-[minmax(0,420px)_200px]"
        )}
      >
        {target && watchButton(target, t(last ? "rewatch" : "startWatching"))}
        {nextLecture && nextText && watchButton(nextLecture, nextText)}
        {/* তিনটা button হলে mobile-এ "কোর্সের বিস্তারিত দেখো" নিচের সারিতে পুরো চওড়া */}
        <div className={cn("grid", nextLecture && "col-span-2 md:col-span-1")}>{details}</div>
      </div>
    </>
  );
}
