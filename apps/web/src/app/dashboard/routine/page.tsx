import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { getLocale, getTranslations } from "next-intl/server";
import { CalendarXIcon, DownloadIcon } from "lucide-react";
import { CourseSwitcher, type CourseSwitcherItem } from "@/components/portal/course-switcher";
import { readSubjectFilter, SubjectFilterChip } from "@/components/portal/subject-filter";
import { RoutineNotices } from "@/components/routine/routine-notices";
import { RoutineRow, routineGridClass, type RoutineRowData } from "@/components/routine/routine-row";
import { RoutineTable, type WeekDay } from "@/components/routine/routine-table";
import { routes, routineSettings, siteConfig } from "@/config/site";
import { defaultLocale, isLocale, type Locale } from "@/i18n/config";
import { formatNumber } from "@/lib/format";
import { localize } from "@/lib/localized";
import { requireDemoStudent } from "@/lib/mock-data/auth";
import { getMockCourses } from "@/lib/mock-data/courses";
import { getMockStudentRoutines, routineEntryEnd } from "@/lib/mock-data/routine";
import { currentTime, dayKey, daysFromToday, formatClock, formatDayParts, formatWeekdayDate, isPast } from "@/lib/schedule-format";
import { formatRelativeShort } from "@/lib/time-ago";
import type { RoutineEntry } from "@/lib/types";
import { cn } from "@/lib/utils";
import { EmptyState } from "@/components/common/empty-state";
import { filledButton, outlineButton } from "@/components/common/buttons";

type Props = { searchParams: Promise<{ course?: string | string[]; subject?: string | string[] }> };

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Routine");
  return { title: `${t("pageTitle")} | ${siteConfig.name}` };
}

// Portal-এর page-এর ভেতরের navigation-ও cookie-নির্ভর আর blocking (D-142)
export const instant = false;

// URL-এর `?course=` (D-09-এর "এই কোর্সের" link) পড়া অংশ Suspense-এর ভেতরে (cacheComponents, D-78)
export default function RoutinePage({ searchParams }: Props) {
  return (
    <Suspense
      fallback={<div aria-busy="true" className="h-[480px] animate-pulse rounded-[10px] border bg-card motion-reduce:animate-none" />}
    >
      <RoutineContent searchParams={searchParams} />
    </Suspense>
  );
}

type Day = { key: string; heading: string; rows: RoutineRowData[] };

// D-03 রুটিন (spec 8, wireframe 01/02): student-এর লাইভ কোর্সগুলোর ক্লাস ও পরীক্ষা, কোর্স ধরে আলাদা (RT-B02),
// দিন ধরে সাজানো; শুরুতে আজ ও সামনের, নিচের button-এ আগেরগুলো (RT-B07)। কোন সারি "এখন চলছে", কোনটা আগের —
// সব হিসাব এখানে, server-এ (বাংলাদেশের সময়ে); client শুধু chip আর খোলা/বন্ধ।
async function RoutineContent({ searchParams }: Props) {
  await requireDemoStudent();
  const params = await searchParams;
  const courseParam = String(params.course ?? "");
  // সারির সময় এখনকার সময় থেকে (D-96)
  await connection();
  const rawLocale = await getLocale();
  const locale: Locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const t = await getTranslations("Routine");
  // D-09-এর "এই বিষয়ের রুটিন" (D-198): সেই কোর্সে শুধু এই বিষয়ের ক্লাস ও পরীক্ষা, আগের আর সামনের দুটোই
  const subjectFilter = readSubjectFilter(params.course, params.subject, locale);

  const routines = await getMockStudentRoutines();
  const courseNames = new Map(getMockCourses().map((course) => [course.slug, localize(course.title, locale)]));

  // লাইভ/তারিখের কোনো কোর্স নেই (RT-B06)
  if (routines.length === 0) {
    return (
      <div className="flex flex-col gap-3 lg:gap-[18px]">
        <h1 className="text-[22px] font-bold lg:text-[30px]">{t("pageTitle")}</h1>
        <EmptyState
          icon={<CalendarXIcon aria-hidden="true" />}
          action={
            <Link href={routes.enrolledCourses} className={outlineButton}>
              {t("goToCourses")}
            </Link>
          }
        >
          {t("recordedOnly")}
        </EmptyState>
      </div>
    );
  }

  const isRunning = (entry: RoutineEntry) => isPast(entry.startsAt) && !isPast(routineEntryEnd(entry));
  const toRow = (entry: RoutineEntry, past: boolean): RoutineRowData => ({
    id: entry.id,
    time: formatClock(entry.startsAt, locale),
    subject: localize(entry.subject, locale),
    kindLabel: t(`kind.${entry.kind}`),
    chapter: localize(entry.chapter, locale),
    topic: localize(entry.topic, locale),
    duration: t("minutes", { countText: formatNumber(entry.durationMinutes, locale) }),
    mentor: localize(entry.mentorName, locale),
    // চাপলে website-এর ভেতরেই লাইভ ক্লাস (D-09) বা পরীক্ষা (D-04-এর লাইভ tab)
    action: isRunning(entry) && !(entry.kind === "live-exam" && entry.submittedAt)
      ? entry.kind === "live-class"
        ? { href: routes.courseLearn(entry.courseSlug), label: t("joinClass") }
        : { href: routes.liveExams, label: t("takeExam") }
      : null,
    // সময় পার বা পরীক্ষা দেওয়া হয়ে গেছে: দেখেই যেন বোঝে (D-202)। ক্লাসে কে ছিল সেই তথ্য এখনো নেই, তাই ক্লাসে শুধু "হয়ে গেছে"
    status:
      entry.kind === "live-exam" && entry.submittedAt
        ? { label: t("status.examTaken"), tone: "done" }
        : isPast(routineEntryEnd(entry))
          ? entry.kind === "live-class"
            ? { label: t("status.classOver"), tone: "done" }
            : { label: t("status.examMissed"), tone: "missed" }
          : null,
    past,
  });
  const groupByDay = (entries: RoutineEntry[], past: boolean): Day[] => {
    const days: Day[] = [];
    for (const entry of entries) {
      const key = dayKey(entry.startsAt);
      let day = days.find((item) => item.key === key);
      if (!day) {
        const date = formatWeekdayDate(entry.startsAt, locale);
        day = { key, heading: daysFromToday(entry.startsAt) === 0 ? t("today", { date }) : date, rows: [] };
        days.push(day);
      }
      day.rows.push(toRow(entry, past));
    }
    return days;
  };
  const renderDays = (days: Day[]) =>
    days.map((day) => (
      <div key={day.key} role="rowgroup" className="flex flex-col gap-2">
        <h2 className={cn("mt-2 text-[15px] font-bold lg:text-base", day.rows.every((row) => row.past) && "text-muted-foreground")}>
          {day.heading}
        </h2>
        {day.rows.map((row) => (
          <RoutineRow key={row.id} row={row} />
        ))}
      </div>
    ));

  const header = (
    <div
      role="row"
      className={cn("sr-only border-b px-4 pb-2 text-[13px] font-semibold text-muted-foreground xl:not-sr-only xl:grid", routineGridClass)}
    >
      {(["time", "subject", "chapter", "topic", "duration", "mentor"] as const).map((key) => (
        <span key={key} role="columnheader">
          {t(`columns.${key}`)}
        </span>
      ))}
      <span role="columnheader">
        <span className="sr-only">{t("columns.action")}</span>
      </span>
    </div>
  );
  const tableLabels = {
    showAll: t("showAll"),
    showLess: t("showLess"),
    seePast: t("seePast"),
    noUpcoming: t("noUpcoming"),
    pastTitle: t("pastTitle"),
    week: t("week.label"),
    emptyDay: t("week.emptyDay"),
    allDays: t("week.allDays"),
  };

  // আজ থেকে ৭ দিন (D-240); সেই দিনের সব সারি, শেষ হওয়াগুলোও
  const today = currentTime();
  const weekOf = (entries: RoutineEntry[]): WeekDay[] =>
    Array.from({ length: 7 }, (_, index) => {
      const iso = new Date(today + index * 86_400_000).toISOString();
      const key = dayKey(iso);
      const ofDay = entries.filter((entry) => dayKey(entry.startsAt) === key);
      const { weekday, day } = formatDayParts(iso, locale);
      const date = formatWeekdayDate(iso, locale);
      const heading = index === 0 ? t("today", { date }) : date;
      return {
        key,
        weekday: index === 0 ? t("week.today") : weekday,
        date: day,
        label: t("week.dayLabel", { day: heading, countText: formatNumber(ofDay.length, locale) }),
        count: ofDay.length,
        rows:
          ofDay.length > 0
            ? renderDays([{ key, heading, rows: ofDay.map((entry) => toRow(entry, isPast(routineEntryEnd(entry)))) }])
            : null,
      };
    });

  const courses = routines.map((routine) => {
    const name = courseNames.get(routine.courseSlug) ?? routine.courseSlug;
    const filter = subjectFilter?.courseSlug === routine.courseSlug ? subjectFilter : null;
    const entries = filter ? routine.entries.filter((entry) => entry.subjectId === filter.subjectId) : routine.entries;
    // আজ ও সামনের: যা শেষ হয়নি (চলমানটাও); আগের: শেষ হয়ে গেছে, নতুনটা আগে
    const upcoming = entries.filter((entry) => !isPast(routineEntryEnd(entry)));
    const past = entries.filter((entry) => isPast(routineEntryEnd(entry))).reverse();
    const notices = [...routine.notices]
      .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
      .map((notice) => ({
        id: notice.id,
        text: localize(notice.text, locale),
        meta: `${t("admin")} · ${formatRelativeShort(notice.publishedAt, locale)}`,
        unread: !notice.read,
      }));
    const tab: CourseSwitcherItem = {
      slug: routine.courseSlug,
      name,
      // বাছাই করা কোর্সের রুটিনের PDF (RT-B05, D-144); গাঢ় ভরা
      action: (
        <a
          href={routine.pdfUrl}
          download
          aria-label={t("downloadLabel", { course: name })}
          className={cn(filledButton, "shrink-0")}
        >
          <DownloadIcon aria-hidden="true" className="size-[18px]" />
          {t("download")}
        </a>
      ),
      panel: (
        <div className="flex flex-col gap-3 lg:gap-[18px]">
          {filter && <SubjectFilterChip filter={filter} clearHref={`${routes.routine}?course=${routine.courseSlug}`} />}
          <RoutineNotices
            id={`routine-notices-${routine.courseSlug}`}
            title={t("noticesTitle")}
            newLabel={t("newNotice")}
            notices={notices}
          />
          <RoutineTable
            label={t("tableLabel", { course: name })}
            header={header}
            past={past.length > 0 ? renderDays(groupByDay(past, true)) : null}
            hasUpcoming={upcoming.length > 0}
            week={routineSettings.showWeekStrip ? weekOf(entries) : null}
            labels={tableLabels}
          >
            {renderDays(groupByDay(upcoming, false))}
          </RoutineTable>
        </div>
      ),
    };
    // শুরুতে যে কোর্সের ক্লাস সবচেয়ে কাছে (RT-B02); সামনে কিছু না থাকলে শেষে
    return { tab, nextAt: upcoming[0]?.startsAt ?? "9999" };
  });
  courses.sort((a, b) => a.nextAt.localeCompare(b.nextAt));

  return (
    <CourseSwitcher
      key={`${courseParam}/${subjectFilter?.subjectId ?? ""}`}
      initialSlug={courseParam || undefined}
      title={t("pageTitle")}
      groupLabel={t("chooseCourse")}
      picker="select"
      courses={courses.map((course) => course.tab)}
    />
  );
}
