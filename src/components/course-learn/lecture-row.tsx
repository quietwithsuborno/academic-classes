import Link from "next/link";
import { CheckIcon, ClipboardListIcon, ClockIcon, LockIcon, PlayIcon, RadioIcon, VideoIcon } from "lucide-react";
import { archiveSettings, routes } from "@/config/site";
import { lectureStatus, type LecturePosition, type LectureStatus } from "@/lib/course-learning";
import { formatNumber, formatYear } from "@/lib/format";
import { localize } from "@/lib/localized";
import { daysFromToday, formatClock, formatDayMonth } from "@/lib/schedule-format";
import type { LearningLecture, LearningSubject } from "@/lib/types";
import { cn } from "@/lib/utils";
import { closedReason, lectureNotice, lectureTitle, type CourseLearnT } from "./lecture-text";
import type { LoadedCourse } from "./load-course";
import { NoticeButton } from "./notice-button";

const button =
  "inline-flex min-h-11 shrink-0 items-center justify-center rounded-lg px-3.5 text-sm font-semibold whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";
const filled = cn(button, "bg-primary text-primary-foreground hover:bg-primary/90");
const outline = cn(button, "border-[1.5px] border-primary bg-background text-primary hover:bg-accent");
const plain = cn(button, "px-1 hover:text-primary hover:underline");

const recordedIcon: Record<LectureStatus, typeof PlayIcon> = {
  completed: CheckIcon,
  "in-progress": PlayIcon,
  open: PlayIcon,
  locked: LockIcon,
  scheduled: ClockIcon,
  live: RadioIcon,
};
const liveIcon = { ...recordedIcon, "in-progress": VideoIcon, open: VideoIcon, scheduled: RadioIcon };

// লেকচারের সারি (CC-B03; লাইভ কোর্সে ক্লাস, CC-B07): অবস্থার icon, নাম ও তথ্য, button; নিচে প্র্যাকটিস।
// বন্ধ বা না-খোলা লেকচারে চাপলে কারণের বার্তা।
export function LectureRow({
  data,
  subject,
  position,
  t,
}: {
  data: LoadedCourse;
  subject: LearningSubject;
  position: LecturePosition;
  t: CourseLearnT;
}) {
  const { course, learning, locale, now } = data;
  const { lecture } = position;
  const n = (value: number) => formatNumber(value, locale);
  const live = learning.layout === 4;
  const status = lectureStatus(learning, subject, lecture, now);
  // আজকের যে লাইভ ক্লাস এখনো শুরু হয়নি
  const laterToday = live && status === "scheduled" && daysFromToday(lecture.startsAt ?? "") === 0;
  const closed = (status === "locked" || status === "scheduled") && !laterToday;
  const highlighted = status === "in-progress" || status === "live" || laterToday;
  const reason = closedReason(t, data, subject, position);
  const title = lectureTitle(t, data, position);
  const clock = lecture.startsAt ? formatClock(lecture.startsAt, locale) : "";
  const date = lecture.startsAt ? formatDayMonth(lecture.startsAt, locale) : null;
  const minutes = lecture.durationMinutes;
  const left =
    status === "in-progress" && minutes
      ? t("minutesLeft", { minutes: n(Math.max(1, minutes - Math.floor(lecture.resumeAtSeconds / 60))) })
      : null;

  // শুধু আর্কাইভের ক্লাসে (D-243)
  const year =
    archiveSettings.showYear && lecture.recordedYear
      ? t("archive.year", { year: formatYear(lecture.recordedYear, locale) })
      : null;

  const meta: (string | null)[] = !live
    ? status === "scheduled"
      ? [reason]
      : [
          minutes ? t("minutes", { minutes: n(minutes) }) : null,
          lecture.partCount > 1 ? t("parts", { count: n(lecture.partCount) }) : null,
          left,
          date && t("openedOn", { date }),
          status === "locked" ? reason : null,
        ]
    : status === "live" || laterToday
      ? [`${t("today")} ${clock}`, t("live"), lecture.mentorName && localize(lecture.mentorName, locale)]
      : status === "scheduled"
        ? [reason, t("live")]
        : [
            date,
            minutes ? t("recordingMinutes", { minutes: n(minutes) }) : t("recording"),
            left ?? t(status === "completed" ? "watched" : "notWatched"),
          ];

  const href = routes.lecture(course.slug, lecture.id, lecture.resumeAtSeconds);
  const action: { text: string; href: string | null; className: string } | null = laterToday
    ? { text: t("startsAt", { time: clock }), href: null, className: cn(button, "bg-muted text-muted-foreground") }
    : // দেখার সময় শেষ হলে শেষ করা লেকচারও খোলে না (CC-B08)
      closed || learning.access === "expired"
      ? null
      : status === "live"
        ? { text: t("joinClass"), href: routes.liveClass(course.slug, lecture.id), className: filled }
        : status === "completed"
          ? { text: t(live ? "recording" : "watchAgain"), href, className: plain }
          : status === "in-progress"
            ? { text: t("continue"), href, className: filled }
            : { text: t(live ? "watchRecording" : "watch"), href, className: outline };

  const Icon = (live ? liveIcon : recordedIcon)[status];
  const text = (
    <>
      <span
        className={cn(
          "block text-[15px] leading-snug lg:text-base",
          closed ? "font-medium text-muted-foreground" : "font-semibold"
        )}
      >
        {title}
      </span>
      <span className="block text-sm text-muted-foreground">{[year, ...meta].filter(Boolean).join(" · ")}</span>
    </>
  );

  return (
    <li
      className={cn("flex gap-3 py-2", highlighted && "-mx-1.5 rounded-[10px] border-2 border-primary px-2 lg:mx-0 lg:px-2.5")}
    >
      <span
        role="img"
        aria-label={t(`status.${status}`)}
        className={cn(
          "mt-1.5 flex size-8 shrink-0 items-center justify-center rounded-full",
          status === "completed"
            ? "bg-primary text-primary-foreground"
            : !closed
              ? "border-[1.5px] border-primary text-primary"
              : live && status === "scheduled"
                ? "border border-dashed border-muted-foreground text-muted-foreground"
                : "bg-muted text-muted-foreground"
        )}
      >
        <Icon aria-hidden="true" className="size-4" />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        {/* Mobile-এ বড় button নামের নিচে, ছোট লেখার link পাশে */}
        <div
          className={cn(
            "flex gap-x-3 gap-y-1.5",
            status === "completed"
              ? "items-center justify-between"
              : "flex-col items-start md:flex-row md:items-center md:justify-between"
          )}
        >
          {reason !== null ? (
            <NoticeButton
              notice={lectureNotice(t, data, subject, position)}
              className="min-h-11 min-w-0 flex-1 cursor-pointer rounded-md text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              {text}
            </NoticeButton>
          ) : (
            <div className="min-w-0 flex-1">{text}</div>
          )}
          {action &&
            (action.href ? (
              <Link href={action.href} aria-label={`${action.text}: ${title}`} className={action.className}>
                {action.text}
              </Link>
            ) : (
              <span className={action.className}>{action.text}</span>
            ))}
        </div>
        {lecture.practice &&
          learning.access !== "payment-pending" &&
          !(live && (status === "scheduled" || status === "live")) && (
            <PracticeRow
              lectureId={lecture.id}
              practice={lecture.practice}
              mode={
                status === "scheduled"
                  ? "with-lecture"
                  : learning.access === "expired"
                    ? "view-only"
                    : status === "locked"
                      ? "locked"
                      : "open"
              }
              title={title}
              n={n}
              t={t}
            />
          )}
      </div>
    </li>
  );
}

/** লেকচারের নিচের প্র্যাকটিস (CC-B05); তারিখ না আসা লেকচারে "লেকচারের সাথে খুলবে" (UI-74)। লেকচার তালাবন্ধ থাকলে
 *  button থাকে কিন্তু ধূসর, চাপা যায় না — লেকচার না খুললে প্র্যাকটিসও না (developer, D-200; আগে দেওয়া যেত) */
function PracticeRow({
  lectureId,
  practice: { questionCount, bestScore },
  mode,
  title,
  n,
  t,
}: {
  lectureId: string;
  practice: NonNullable<LearningLecture["practice"]>;
  mode: "open" | "locked" | "with-lecture" | "view-only";
  title: string;
  n: (value: number) => string;
  t: CourseLearnT;
}) {
  const taken = bestScore !== null;
  const linkText = t(taken ? "practice.again" : "practice.take");
  return (
    <div className="flex flex-col gap-x-3 rounded-lg bg-muted px-2.5 py-1.5 text-sm md:flex-row md:items-center">
      <p className="flex min-h-8 items-center gap-2 font-semibold md:min-w-0 md:flex-1 md:font-normal">
        <ClipboardListIcon aria-hidden="true" className="size-[18px] shrink-0" />
        <span>
          {t("practice.title", { count: n(questionCount) })}
          {mode !== "with-lecture" && (
            <span className="hidden md:inline"> · {t(taken ? "practice.taken" : "practice.notTaken")}</span>
          )}
        </span>
      </p>
      <div
        className={cn("flex items-center justify-between gap-3", mode === "open" || mode === "locked" ? "min-h-11" : "min-h-8")}
      >
        {mode === "with-lecture" ? (
          <span className="text-muted-foreground">{t("practice.withLecture")}</span>
        ) : taken ? (
          <span>
            {t("practice.best")}{" "}
            <b>
              {n(bestScore)}/{n(questionCount)}
            </b>
          </span>
        ) : (
          <span className="text-muted-foreground md:hidden">{t("practice.notYet")}</span>
        )}
        {mode === "open" && (
          <Link
            href={routes.takePractice(lectureId)}
            aria-label={`${linkText}: ${t("practice.name")}, ${title}`}
            className={taken ? plain : outline}
          >
            {linkText}
          </Link>
        )}
        {mode === "locked" && (
          <span
            aria-disabled="true"
            aria-label={`${linkText}: ${t("practice.name")}, ${title} (${t("practice.lockedNote")})`}
            className={cn(outline, "cursor-not-allowed border-border text-muted-foreground opacity-60 hover:bg-transparent")}
          >
            {linkText}
          </span>
        )}
      </div>
    </div>
  );
}
