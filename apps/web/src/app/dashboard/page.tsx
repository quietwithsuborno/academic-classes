import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { getLocale, getTranslations } from "next-intl/server";
import { CoursesDashboard } from "@/components/dashboard/courses-dashboard";
import { ContinueWatching, type ContinueCard } from "@/components/dashboard/continue-watching";
import { LiveSessions, type LiveSessionCard } from "@/components/dashboard/live-sessions";
import { NoticeBox } from "@/components/dashboard/notice-box";
import { RecentActivity, type ActivityRow } from "@/components/dashboard/recent-activity";
import { Greeting } from "@/components/dashboard/greeting";
import { SummaryCards, type SummaryCard } from "@/components/dashboard/summary-cards";
import { TodayTasks, type TodayTask } from "@/components/dashboard/today-tasks";
import { dashboardSettings, routes, siteConfig } from "@/config/site";
import { defaultLocale, isLocale, type Locale } from "@/i18n/config";
import { formatNumber, formatPercent, formatPlaybackTime } from "@/lib/format";
import { localize } from "@/lib/localized";
import { usesApi } from "@/lib/api/session";
import { requireStudent } from "@/lib/auth";
import { getMockCourses } from "@/lib/mock-data/courses";
import {
  getMockActivities,
  getMockDashboardSummary,
  getMockLiveSessions,
  getMockNotices,
  getMockTodayTasks,
} from "@/lib/mock-data/dashboard";
import { getMockContinueWatching } from "@/lib/mock-data/course-learning";
import { getMockProfile } from "@/lib/mock-data/profile";
import { currentDayPart, formatClock, formatSessionDay, isPast } from "@/lib/schedule-format";
import { formatRelativeShort } from "@/lib/time-ago";
import type { LiveSession, StudentProfile } from "@/lib/types";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Dashboard");
  return { title: `${t("pageTitle")} | ${siteConfig.name}` };
}

/** "তোমার তথ্য পূরণ করো" লাইন কখন (D-B03): A-04-এর কোনো দরকারি ঘর ফাঁকা থাকলে */
function isProfileIncomplete(profile: StudentProfile | undefined) {
  if (!profile) return true;
  const required = [
    profile.fullName,
    profile.mobile,
    profile.guardianMobile,
    profile.address,
    profile.gradeSlug,
    profile.institutionName,
  ];
  return required.some((value) => !value);
}

// D-01 Student Dashboard (spec 6, wireframe 01/02)। ক্রম (D-B05, D-B15): স্বাগতম + ৫টা সারাংশ card (desktop-এ ডানে
// নোটিশ) → এখন চলছে → আজকের কাজ (D-240) → আসন্ন ক্লাস ও পরীক্ষা → চালিয়ে যাও → সাম্প্রতিক কার্যক্রম। যা এখন চলছে তা আগে;
// ফাঁকা section দেখায় না। Shell (উপরের বার, menu) `dashboard/layout.tsx`-এ।
// Portal-এর page-এর ভেতরের navigation-ও cookie-নির্ভর আর blocking (D-142)
export const instant = false;

export default async function DashboardPage() {
  const user = await requireStudent();
  // স্বাগতম, "কত আগে", লাইভ ক্লাস — সব এখনকার সময়ে; তাই সবার আগে connection() (D-96)
  await connection();
  const rawLocale = await getLocale();
  const locale: Locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  if (usesApi()) return <CoursesDashboard name={user.name} mascot={user.mascot} locale={locale} />;
  const t = await getTranslations("Dashboard");
  const n = (value: number) => formatNumber(value, locale);

  const [summary, notices, sessions, continueItems, activities, profile, todayItems] = await Promise.all([
    getMockDashboardSummary(),
    getMockNotices(dashboardSettings.noticeLimit),
    getMockLiveSessions(),
    getMockContinueWatching(),
    getMockActivities(dashboardSettings.activityLimit),
    getMockProfile(),
    dashboardSettings.showTodayTasks ? getMockTodayTasks() : [],
  ]);
  const courses = new Map(getMockCourses().map((course) => [course.slug, course]));
  const courseName = (slug: string) => {
    const course = courses.get(slug);
    return course ? localize(course.title, locale) : "";
  };

  // ---------- সারাংশ card ----------
  const noData = "–";
  const summaryCards: SummaryCard[] = [
    {
      key: "courses",
      icon: "courses",
      href: routes.enrolledCourses,
      value: n(summary.activeCourseCount),
      label: t("summary.activeCourses"),
      shortLabel: t("summary.activeCoursesShort"),
    },
    {
      key: "homework",
      icon: "homework",
      href: routes.homework,
      value: n(summary.homeworkPending),
      label: t("summary.homework"),
      pending: summary.homeworkPending > 0,
    },
    {
      key: "practice",
      icon: "exams",
      href: routes.practiceExams,
      value: n(summary.practiceExamsPending),
      label: t("summary.practice"),
      pending: summary.practiceExamsPending > 0,
    },
    {
      key: "average",
      icon: "results",
      href: routes.results,
      value: summary.averageScorePercent === null ? noData : formatPercent(summary.averageScorePercent, locale),
      label: t("summary.average"),
      srText:
        summary.averageScorePercent === null
          ? `${t("summary.average")}: ${t("summary.noData")}`
          : undefined,
    },
    {
      key: "leaderboard",
      icon: "leaderboard",
      href: routes.leaderboard,
      value: summary.leaderboard ? `#${n(summary.leaderboard.rank)}` : noData,
      label: t("summary.leaderboard"),
      srText: summary.leaderboard
        ? `${t("summary.leaderboard")}: ${t("summary.leaderboardRank", {
            rankText: n(summary.leaderboard.rank),
            totalText: n(summary.leaderboard.total),
          })}`
        : `${t("summary.leaderboard")}: ${t("summary.noData")}`,
    },
  ];

  // ---------- নোটিশ ----------
  const unreadNotices = notices.filter((notice) => !notice.read).length;
  const noticeRows = notices.map((notice) => {
    const when = formatRelativeShort(notice.publishedAt, locale);
    const meta =
      notice.author.kind === "admin"
        ? [t("notices.admin"), when]
        : [localize(notice.author.teacherName, locale), courseName(notice.author.courseSlug), when];
    return {
      id: notice.id,
      href: routes.notice(notice.id),
      title: localize(notice.title, locale),
      meta: meta.filter(Boolean).join(" · "),
      unread: !notice.read,
    };
  });

  // ---------- লাইভ ক্লাস / পরীক্ষা ----------
  const sessionMeta = (session: LiveSession) =>
    [
      courseName(session.courseSlug),
      ...(session.kind === "class"
        ? [localize(session.teacherName, locale)]
        : [
            t("now.examMeta", {
              questionsText: n(session.questionCount),
              minutesText: n(session.durationMinutes),
            }),
          ]),
    ].join(" · ");
  const tagFor = (session: LiveSession) => (session.kind === "class" ? t("now.liveClass") : t("now.liveExam"));

  const nowSessions: LiveSessionCard[] = sessions
    .filter((session) => isPast(session.startsAt) && !isPast(session.endsAt))
    .map((session) => {
      const isClass = session.kind === "class";
      const started = formatRelativeShort(session.startsAt, locale);
      const ends = formatClock(session.endsAt, locale);
      return {
        id: session.id,
        kind: session.kind,
        tag: tagFor(session),
        title: localize(session.title, locale),
        meta: sessionMeta(session),
        courseName: courseName(session.courseSlug),
        time: isClass ? t("now.startedAgo", { time: started }) : t("now.endsAt", { time: ends }),
        timeShort: isClass ? t("now.startedAgo", { time: started }) : t("now.endsAtShort", { time: ends }),
        action: isClass
          ? { href: routes.courseLearn(session.courseSlug), label: t("now.joinClass") }
          : { href: routes.liveExams, label: t("now.takeExam") },
      };
    });

  const dayLabels = { today: t("upcoming.today"), tomorrow: t("upcoming.tomorrow") };
  const upcomingSessions: LiveSessionCard[] = sessions
    .filter((session) => !isPast(session.startsAt))
    .slice(0, dashboardSettings.upcomingLimit)
    .map((session) => {
      const clock = formatClock(session.startsAt, locale);
      return {
        id: session.id,
        kind: session.kind,
        tag: tagFor(session),
        title: localize(session.title, locale),
        meta: sessionMeta(session),
        courseName: courseName(session.courseSlug),
        time: `${formatSessionDay(session.startsAt, locale, dayLabels)} · ${clock}`,
        timeShort: `${formatSessionDay(session.startsAt, locale, dayLabels, true)} · ${clock}`,
      };
    });

  // ---------- আজকের কাজ ----------
  const todayTasks: TodayTask[] = todayItems.map((item) => {
    const href = {
      class: routes.courseLearn(item.courseSlug),
      exam: routes.liveExams,
      homework: routes.homework,
      practice: routes.takePractice(item.id),
    }[item.kind];
    const clock = item.at ? formatClock(item.at, locale) : "";
    const when =
      item.at === null
        ? null
        : item.kind === "homework"
          ? item.done
            ? t("today.submitted")
            : t("today.due", { time: `${formatSessionDay(item.at, locale, dayLabels)} ${clock}` })
          : clock;
    return {
      id: item.id,
      href,
      title: localize(item.title, locale),
      meta: [t(`today.kind.${item.kind}`), when].filter(Boolean).join(" · "),
      done: item.done,
    };
  });
  const todayDone = todayTasks.filter((task) => task.done).length;

  // ---------- চালিয়ে যাও ----------
  const continueCards: ContinueCard[] = continueItems.slice(0, dashboardSettings.continueLimit).map((item) => {
    const lecture = `${t("continue.chapter", { numberText: n(item.chapterNumber) })} · ${localize(item.lectureTitle, locale)}`;
    const percentText = formatPercent(item.progressPercent, locale);
    // কোর্স একটুও দেখা না হলে "দেখা শুরু করো", দেখলে "তোমার সর্বশেষ দেখা লেকচার" (developer, D-235)
    const buttonLabel = item.progressPercent > 0 || item.resumeAtSeconds > 0 ? t("continue.last") : t("continue.start");
    const from =
      item.resumeAtSeconds > 0
        ? t("continue.resumeFrom", { time: formatPlaybackTime(item.resumeAtSeconds, locale) })
        : t("continue.fromStart");
    return {
      courseSlug: item.courseSlug,
      href: routes.lecture(item.courseSlug, item.lectureId, item.resumeAtSeconds),
      courseName: courseName(item.courseSlug),
      imageUrl: courses.get(item.courseSlug)?.imageUrl ?? "",
      lecture,
      progressPercent: item.progressPercent,
      percentText,
      progressText: `${t("continue.progress", { percent: percentText })} · ${from}`,
      buttonLabel,
      actionLabel: t("continue.buttonLabel", { button: buttonLabel, lecture, course: courseName(item.courseSlug) }),
    };
  });

  // ---------- সাম্প্রতিক কার্যক্রম ----------
  const activityRows: ActivityRow[] = activities.map((activity) => {
    const time = formatRelativeShort(activity.at, locale);
    switch (activity.kind) {
      case "result":
        return {
          id: activity.id,
          kind: activity.kind,
          href: routes.results,
          title: t("activity.result", { exam: localize(activity.examTitle, locale) }),
          detail: t("activity.resultDetail", { score: n(activity.score), total: n(activity.total) }),
          time,
        };
      case "homework-comment":
        return {
          id: activity.id,
          kind: activity.kind,
          href: routes.homework,
          title: t("activity.homeworkComment"),
          detail: `"${activity.comment}"`,
          time,
        };
      case "lecture-complete":
        return {
          id: activity.id,
          kind: activity.kind,
          href: routes.courseLearn(activity.courseSlug),
          title: t("activity.lectureComplete", { lecture: localize(activity.lectureTitle, locale) }),
          detail: courseName(activity.courseSlug),
          time,
        };
    }
  });

  const firstName = user.name;

  return (
    <div className="flex flex-col gap-4 lg:gap-[30px]">
      {/* ---------- উপরের অংশ: বামে স্বাগতম + সারাংশ, ডানে নোটিশ (D-B18; ১২৮০px-এর নিচে নোটিশ নিচে) ----------
          Mobile/tablet-এর ক্রম আলাদা (D-B15): স্বাগতম → এখন চলছে → সারাংশ। একই HTML রেখে CSS-এ: lg-এর নিচে মোড়ক
          দুটো `display: contents` (নিজেরা box না), তাই ভেতরের অংশ বাইরের তালিকায় `order` মেনে বসে (D-141)। */}
      <div className="contents lg:order-1 lg:flex lg:flex-col lg:gap-6 xl:flex-row xl:items-stretch">
        <div className="contents lg:flex lg:min-w-0 lg:flex-1 lg:flex-col lg:justify-between lg:gap-4">
          <Greeting className="order-1" title={t(`greeting.${currentDayPart()}`, { name: firstName })} mascot={user.mascot}>
            {isProfileIncomplete(profile?.profile) && (
              <Link
                href={routes.profile}
                className="inline-flex min-h-11 items-center text-[13px] font-semibold text-primary hover:underline lg:text-[15px]"
              >
                {t("completeProfile")}
                <span aria-hidden="true">&nbsp;→</span>
              </Link>
            )}
          </Greeting>
          {/* Desktop-এ card-গুলো নোটিশের উচ্চতা পর্যন্ত বাকি জায়গা ভরে (client 12 Dec, D-195): আগে স্বাগতম আর card-এর
              মাঝে খালি জায়গা থাকত */}
          <SummaryCards className="relative z-10 order-3 lg:order-2 lg:flex lg:flex-1 lg:flex-col" cards={summaryCards} label={t("summaryLabel")} />
        </div>
        <NoticeBox
          className="hidden lg:flex xl:w-[360px] xl:shrink-0 min-[87.5rem]:w-[409px] min-[106.25rem]:w-[480px]"
          notices={noticeRows}
          allHref={routes.notices}
          labels={{
            title: t("notices.title"),
            newCount: unreadNotices > 0 ? t("notices.newCount", { countText: n(unreadNotices) }) : null,
            all: t("notices.all"),
            empty: t("notices.empty"),
            unread: t("notices.unread"),
          }}
        />
      </div>

      <LiveSessions className="order-2" id="now-title" title={t("now.title")} sessions={nowSessions} variant="now" />
      <TodayTasks
        className="order-4"
        tasks={todayTasks}
        progress={todayTasks.length > 0 ? Math.round((todayDone / todayTasks.length) * 100) : 0}
        labels={{
          title: t("today.title"),
          count: t("today.count", { doneText: n(todayDone), totalText: n(todayTasks.length) }),
          allDone: t("today.allDone"),
          done: t("today.done"),
          progress: t("today.progress"),
        }}
      />
      <LiveSessions
        className="order-5"
        id="upcoming-title"
        title={t("upcoming.title")}
        sessions={upcomingSessions}
        variant="upcoming"
        link={{ href: routes.routine, label: t("upcoming.fullRoutine") }}
      />
      <ContinueWatching
        className="order-6"
        title={t("continue.title")}
        items={continueCards}
        progressLabel={t("continue.progressLabel")}
        more={
          continueItems.length > dashboardSettings.continueLimit
            ? { href: routes.enrolledCourses, label: t("continue.allCourses") }
            : null
        }
      />
      <RecentActivity className="order-7" title={t("activity.title")} items={activityRows} viewLabel={t("activity.view")} />
    </div>
  );
}
