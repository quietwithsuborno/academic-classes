import type { getTranslations } from "next-intl/server";
import { lectureStatus, upcomingTime, type LecturePosition } from "@/lib/course-learning";
import { formatNumber } from "@/lib/format";
import { localize } from "@/lib/localized";
import { formatDateTime } from "@/lib/schedule-format";
import type { LearningSubject } from "@/lib/types";
import type { LoadedCourse } from "./load-course";
import type { LectureNotice } from "./notice-button";

export type CourseLearnT = Awaited<ReturnType<typeof getTranslations<"CourseLearn">>>;

/** "পদার্থবিজ্ঞান · অধ্যায় ৩ · লেকচার ২" (লাইভ কোর্সে "ক্লাস ২") */
export function positionText(t: CourseLearnT, data: LoadedCourse, subject: LearningSubject, position: LecturePosition) {
  const { locale, learning } = data;
  return [
    localize(subject.name, locale),
    t("chapter", { number: formatNumber(position.chapter.number, locale) }),
    t(learning.layout === 4 ? "class" : "lecture", { number: formatNumber(position.lectureNumber, locale) }),
  ].join(" · ");
}

/** "লেকচার ২ · ঘর্ষণ" */
export function lectureTitle(t: CourseLearnT, data: LoadedCourse, position: LecturePosition) {
  const number = formatNumber(position.lectureNumber, data.locale);
  return `${t(data.learning.layout === 4 ? "class" : "lecture", { number })} · ${localize(position.lecture.title, data.locale)}`;
}

/** বন্ধ লেকচার কী করলে বা কবে খুলবে; খোলা হলে null */
export function closedReason(
  t: CourseLearnT,
  data: LoadedCourse,
  subject: LearningSubject,
  position: LecturePosition
): string | null {
  const { learning, locale, now } = data;
  const { lecture, lectureNumber, chapter } = position;
  const status = lectureStatus(learning, subject, lecture, now);
  if (status === "scheduled") {
    const startsAt = upcomingTime(lecture, now);
    if (!startsAt) return t("opensLater");
    return t(learning.layout === 4 ? "startsOn" : "opensOn", { date: formatDateTime(startsAt, locale) });
  }
  if (learning.access === "expired") return t("banner.expired");
  if (status !== "locked") return null;
  if (learning.access === "payment-pending") return t("opensAfterPayment");
  return lectureNumber > 1
    ? t("opensAfterLecture", { number: formatNumber(lectureNumber - 1, locale) })
    : t("opensAfterChapter", { number: formatNumber(chapter.number - 1, locale) });
}

/** বন্ধ লেকচারে চাপলে যে বার্তা আসে; `next` দিলে বড় button-এর "পরের লেকচার এখনো প্রকাশ হয়নি" */
export function lectureNotice(
  t: CourseLearnT,
  data: LoadedCourse,
  subject: LearningSubject,
  position: LecturePosition,
  next?: { action: LectureNotice["action"] }
): LectureNotice {
  const { learning, locale, now } = data;
  const scheduled = lectureStatus(learning, subject, position.lecture, now) === "scheduled";
  const startsAt = upcomingTime(position.lecture, now);
  return {
    icon: scheduled ? "clock" : "lock",
    title: next
      ? t("notice.next")
      : scheduled
        ? t(learning.layout === 4 ? "notice.class" : "notice.scheduled")
        : t("notice.locked"),
    context: [
      localize(subject.name, locale),
      t("chapter", { number: formatNumber(position.chapter.number, locale) }),
      localize(position.chapter.title, locale),
    ].join(" · "),
    lecture: lectureTitle(t, data, position),
    // প্রকাশের তারিখ শুধু তারিখ থাকলে; তালাবন্ধ (আগেরটা শেষ হয়নি) লেকচারে `startsAt` নেই → কারণটা (D-200;
    // আগে `formatDateTime("")` থেকে "RangeError: Invalid time value")
    detail:
      next && startsAt
        ? t("notice.publishOn", { date: formatDateTime(startsAt, locale) })
        : closedReason(t, data, subject, position),
    action: next?.action ?? null,
    ok: t("notice.ok"),
  };
}
