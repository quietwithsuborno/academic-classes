import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { CalendarIcon, CheckIcon, HourglassIcon } from "lucide-react";
import { usesApi } from "@/lib/api/session";
import { loadCourse } from "@/components/course-learn/load-course";
import { RefreshAt } from "@/components/course-learn/refresh-at";
import { LiveRoom, type LivePhase } from "@/components/live-class/live-room";
import { LiveStage } from "@/components/live-class/live-stage";
import { liveClassConfig, routes, siteConfig } from "@/config/site";
import { allLectures, lecturesOf } from "@/lib/course-learning";
import { formatNumber } from "@/lib/format";
import { localize } from "@/lib/localized";
import { requireDemoStudent } from "@/lib/mock-data/auth";
import {
  MOCK_LIVE_VIDEO_URL,
  MOCK_LIVE_VIEWERS,
  MOCK_PINNED,
  MOCK_POSTPONE,
  getMockLiveMessages,
  getMockLiveSettings,
} from "@/lib/mock-data/live-class";
import { formatClock, formatClockRange, formatSessionDay } from "@/lib/schedule-format";
import { cn } from "@/lib/utils";
import { filledButton, outlineButton } from "@/components/common/buttons";
import { getYouTubeId } from "@/lib/youtube";
import { FocusHeader } from "@/components/common/focus-header";

export const instant = false; // কে login করা তা API থেকে জানা পর্যন্ত page অপেক্ষা করে (D-142)

type Props = { params: Promise<{ slug: string; lectureId: string }> };

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("LiveClass");
  return { title: `${t("metaTitle")} | ${siteConfig.name}` };
}

// D-15 লাইভ ক্লাস (spec 18, canvas 01–22)। মনোযোগের page (LC-B01): portal-এর menu নেই, `(focus)` group-এ।
// URL-এর অংশ পড়া Suspense-এ (cacheComponents, D-78)।
export default function LiveClassPage({ params }: Props) {
  return (
    <Suspense fallback={<main aria-busy="true" className="h-dvh bg-background" />}>
      <LiveClassContent params={params} />
    </Suspense>
  );
}

const DAY = 86_400_000;

async function LiveClassContent({ params }: Props) {
  const { lectureId } = await params;
  // ভর্তি না হলে P-03, login না থাকলে আগের নিয়মে (LC-B02, D-B17)
  // লাইভ ক্লাসের API এখনো নেই
  if (usesApi()) notFound();
  const loaded = await loadCourse(params);
  if (!loaded) notFound();
  const { course, learning, locale, now } = loaded;
  const user = await requireDemoStudent();
  const back = routes.courseLearn(course.slug);

  const found = learning.subjects
    .flatMap((subject) => lecturesOf(subject).map((position) => ({ ...position, subject })))
    .find(({ lecture }) => lecture.id === lectureId);
  if (!found) notFound();
  const { lecture, chapter, lectureNumber, subject } = found;
  // লাইভ কোর্স না, দেখার সময় শেষ বা পেমেন্ট যাচাই চলছে → D-09 (LC-B02)
  if (learning.layout !== 4 || learning.access !== "active" || !lecture.startsAt || !lecture.endsAt) redirect(back);

  // অবস্থা আসল সময় থেকে; Mock panel থেকে বদলানো যায় (client-কে সব screen দেখাতে)
  const mock = await getMockLiveSettings();
  const start = Date.parse(lecture.startsAt);
  const end = Date.parse(lecture.endsAt);
  let phase: LivePhase;
  let startsAtMs = start;
  if (mock.state !== "auto") {
    phase = mock.state;
    if (phase === "before") startsAtMs = now + (8 * 60 + 42) * 1000;
  } else if (now < start - liveClassConfig.earlyEntryMinutes * 60_000) {
    // [১৫] মিনিট আগের আগে → D-09 (LC-B03)
    redirect(back);
  } else {
    phase = now < start ? "before" : now < end ? "live" : "ended";
  }

  const t = await getTranslations("LiveClass");
  const n = (value: number) => formatNumber(value, locale);
  const dayLabels = { today: t("today"), tomorrow: t("tomorrow") };
  const courseTitle = localize(course.title, locale);
  const teacher = localize(lecture.mentorName ?? learning.mentorNames[0] ?? { bn: "" }, locale);
  const startIso = new Date(startsAtMs).toISOString();
  const viewers = n(MOCK_LIVE_VIEWERS);
  const meta = [
    localize(subject.name, locale),
    t("chapter", { n: n(chapter.number) }),
    t("lecture", { n: n(lectureNumber) }),
    teacher,
  ].filter(Boolean);

  const info = (
    <div>
      <h1 className="text-[20px] leading-snug font-bold lg:text-[26px]">{localize(lecture.title, locale)}</h1>
      <p className="mt-0.5 text-[13px] text-muted-foreground lg:text-sm">
        {meta.join(" · ")}
        <span className="hidden md:inline"> · {formatClockRange(lecture.startsAt, lecture.endsAt, locale)}</span>
      </p>
      {phase === "postponed" && (
        <Link href={routes.routine} className={cn(filledButton, "mt-3")}>
          {t("routine")}
        </Link>
      )}
    </div>
  );

  let stage: React.ReactNode = null;
  if (phase === "late") {
    stage = (
      <LiveStage icon={<HourglassIcon />}>
        <p className="text-xl font-bold lg:text-2xl">{t("late.title")}</p>
        <p className="text-sm text-muted-foreground">{t("late.text", { time: formatClock(lecture.startsAt, locale) })}</p>
      </LiveStage>
    );
  } else if (phase === "postponed") {
    // পিছিয়ে যাওয়া ক্লাসের নতুন সময় আর কারণ শিক্ষক দেন (LC-B04); mock-এ দুই দিন পরে
    const newIso = new Date(start + MOCK_POSTPONE.days * DAY).toISOString();
    stage = (
      <LiveStage icon={<CalendarIcon />}>
        <p className="text-xl font-bold lg:text-2xl">{t("postponed.title")}</p>
        <p className="text-sm">
          {t("postponed.newTime")}{" "}
          <b>
            {formatSessionDay(newIso, locale, dayLabels, true)}, {formatClock(newIso, locale)}
          </b>
        </p>
        <p className="mt-1 max-w-md text-sm text-muted-foreground">{localize(MOCK_POSTPONE.reason, locale)}</p>
      </LiveStage>
    );
  } else if (phase === "ended") {
    stage = (
      <LiveStage icon={<CheckIcon />}>
        <p className="text-xl font-bold lg:text-2xl">{t("ended.title")}</p>
        <p className="text-sm text-muted-foreground">{t("ended.text")}</p>
      </LiveStage>
    );
  }

  // ক্লাস শেষে "এরপর কী" (LC-B14): পরের লাইভ ক্লাস, এই ক্লাসের প্র্যাকটিস (থাকলে), কোর্সে ফেরা
  let aside: React.ReactNode = null;
  if (phase === "ended") {
    const next = allLectures(learning)
      .filter((item) => item.id !== lecture.id && item.startsAt && Date.parse(item.startsAt) > Math.max(now, start))
      .sort((a, b) => (a.startsAt ?? "").localeCompare(b.startsAt ?? ""))[0];
    aside = (
      <div>
        <h2 className="flex min-h-12 items-center border-b px-4 text-base font-bold">{t("next.title")}</h2>
        <div className="flex flex-col gap-3 p-4">
          {next?.startsAt ? (
            <div className="rounded-[10px] border bg-card p-4">
              <p className="font-bold">{t("next.class", { title: localize(next.title, locale) })}</p>
              <p className="mt-0.5 text-[13px] text-muted-foreground">
                {formatSessionDay(next.startsAt, locale, dayLabels, true)}, {formatClock(next.startsAt, locale)}
                {next.mentorName && ` · ${localize(next.mentorName, locale)}`}
              </p>
              <Link href={routes.routine} className={cn(outlineButton, "mt-3 w-full")}>
                {t("routine")}
              </Link>
            </div>
          ) : (
            <p className="rounded-[10px] border bg-card p-4 text-sm text-muted-foreground">{t("next.none")}</p>
          )}
          {lecture.practice && (
            <div className="rounded-[10px] border bg-card p-4">
              <p className="font-bold">{t("next.practiceTitle")}</p>
              <p className="mt-0.5 text-[13px] text-muted-foreground">
                {t("next.practiceMeta", { count: n(lecture.practice.questionCount) })}
              </p>
              <Link href={routes.takePractice(lecture.id)} className={cn(filledButton, "mt-3 w-full")}>
                {t("next.practice")}
              </Link>
            </div>
          )}
          <Link href={back} className={outlineButton}>
            {t("back")}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-dvh flex-col max-lg:[@media(max-height:560px)]:h-auto">
      <FocusHeader
        title={courseTitle}
        backHref={back}
        backLabel={t("back")}
        subtitle={<><span className="lg:hidden">{phase === "live" ? t("viewersShort", { count: viewers }) : t("liveClass")}</span>
            <Link href={back} className="hidden hover:text-primary hover:underline lg:inline">
              {t("back")}
            </Link></>}
      >
        {phase === "live" && (
          <>
            <span className="inline-flex h-7 shrink-0 items-center gap-1.5 rounded-md bg-primary px-2.5 text-[13px] font-bold text-primary-foreground">
              <span aria-hidden="true" className="size-2 rounded-full bg-primary-foreground motion-safe:animate-pulse" />
              {t("live")}
            </span>
            <span className="ml-2 hidden shrink-0 text-sm text-muted-foreground lg:inline">
              {t("viewers", { count: viewers })}
            </span>
          </>
        )}
      </FocusHeader>

      <LiveRoom
        key={phase}
        initialPhase={phase}
        startsAtMs={startsAtMs}
        secondsToStart={Math.max(0, Math.ceil((startsAtMs - now) / 1000))}
        videoId={getYouTubeId(MOCK_LIVE_VIDEO_URL) ?? ""}
        videoFail={mock.videoFail}
        chatClosed={mock.chatClosed}
        locale={locale}
        beforeLabels={{
          title: t("before.title"),
          when: t("before.when", { when: `${formatSessionDay(startIso, locale, dayLabels, true)} ${formatClock(startIso, locale)}` }),
          remaining: t("before.remaining"),
        }}
        failLabels={{ title: t("fail.title"), text: t("fail.text"), retry: t("fail.retry") }}
        stage={stage}
        info={info}
        aside={aside}
        chat={{
          messages: getMockLiveMessages(teacher, user.name),
          pinned: MOCK_PINNED,
          me: { userId: user.id, name: user.name },
          labels: {
            title: t("chat.title"),
            hide: t("chat.hide"),
            messages: t("chat.messages"),
            notStarted: t("chat.notStarted"),
            notStartedText: t("chat.notStartedText"),
            closedUntil: t("chat.closedUntil"),
            closedUntilText: t("chat.closedUntilText"),
            teacherClosed: t("chat.teacherClosed"),
            teacherClosedText: t("chat.teacherClosedText"),
            offline: t("chat.offline"),
            pinned: t("chat.pinned"),
            pinnedLabel: t("chat.pinnedLabel"),
            teacher: t("chat.teacher"),
            question: t("chat.question"),
            you: t("chat.you"),
            askTeacher: t("chat.askTeacher"),
            placeholder: t("chat.placeholder"),
            send: t("chat.send"),
            reply: t("chat.reply"),
            report: t("chat.report"),
            reported: t("chat.reported"),
            reportDone: t("chat.reportDone"),
            delete: t("chat.delete"),
            deleted: t("chat.deleted"),
            pending: t("chat.pending"),
            replyingTo: t.raw("chat.replyingTo") as string,
            cancelReply: t("chat.cancelReply"),
            tooFast: t.raw("chat.tooFast") as string,
            counter: t.raw("chat.counter") as string,
          },
        }}
        videoLabels={{
          video: t("video.label"),
          controls: t("video.controls"),
          play: t("video.play"),
          pause: t("video.pause"),
          mute: t("video.mute"),
          unmute: t("video.unmute"),
          volume: t("video.volume"),
          live: t("live"),
          goLive: t("video.goLive"),
          behind: t.raw("video.behind") as string,
          fullscreen: t("video.fullscreen"),
          exitFullscreen: t("video.exitFullscreen"),
          chat: t("chat.title"),
        }}
      />
      {/* আসল সময়ের ক্লাস শেষ হলে page নিজে "ক্লাস শেষ"-এ যায় */}
      {mock.state === "auto" && phase === "live" && <RefreshAt at={end} />}
    </div>
  );
}
