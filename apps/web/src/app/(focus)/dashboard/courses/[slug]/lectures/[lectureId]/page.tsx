import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { LoadFailed } from "@/components/common/load-failed";
import { FocusHeader } from "@/components/common/focus-header";
import { lectureNotice, lectureTitle } from "@/components/course-learn/lecture-text";
import { loadCourse } from "@/components/course-learn/load-course";
import { LectureChapters } from "@/components/lecture/lecture-chapters";
import { LectureComments } from "@/components/lecture/lecture-comments";
import { LectureFiles, type LectureFileItem } from "@/components/lecture/lecture-files";
import { LectureNotes } from "@/components/lecture/lecture-notes";
import { LectureLayout } from "@/components/lecture/lecture-layout";
import type { PlayerNav } from "@/components/lecture/lecture-player";
import { LectureParts } from "@/components/lecture/lecture-parts";
import { LectureSession } from "@/components/lecture/lecture-session";
import { PortalBell } from "@/components/notifications/portal-bell";
import { archiveSettings, lectureSettings, routes, siteConfig } from "@/config/site";
import { loadLectureVideo } from "@/lib/api/me";
import { usesApi } from "@/lib/api/session";
import { allLectures, archiveLearning, lecturesOf, lectureStatus, progressOf } from "@/lib/course-learning";
import { formatNumber, formatYear } from "@/lib/format";
import { localize } from "@/lib/localized";
import { getMockLectureWatch } from "@/lib/mock-data/lecture-watch";
import { formatDateTime } from "@/lib/schedule-format";
import type { CourseLearning, LearningLecture } from "@/lib/types";
import { getYouTubeId } from "@/lib/youtube";

export const instant = false; // কে login করা তা API থেকে জানা পর্যন্ত page অপেক্ষা করে (D-142)

type Props = {
  params: Promise<{ slug: string; lectureId: string }>;
  searchParams: Promise<{ t?: string }>;
};

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Lecture");
  return { title: `${t("metaTitle")} | ${siteConfig.name}` };
}

// D-10 লেকচার দেখা (spec ও wireframe 14 Dec)। মনোযোগের page: portal-এর menu নেই, `(focus)` group-এ (D-173)।
// URL-এর অংশ পড়া Suspense-এ (cacheComponents, D-78)।
export default function LecturePage({ params, searchParams }: Props) {
  return (
    <Suspense fallback={<main aria-busy="true" className="h-dvh bg-background" />}>
      <LectureContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}

const LectureFailed = () => (
  <main className="grid min-h-dvh place-items-center bg-background px-4">
    <LoadFailed />
  </main>
);

async function LectureContent({ params, searchParams }: Props) {
  const { lectureId } = await params;
  const loaded = await loadCourse(params);
  if (!loaded) return <LectureFailed />;
  const find = (source: CourseLearning) =>
    source.subjects
      .flatMap((subject) => lecturesOf(subject).map((position) => ({ ...position, subject })))
      .find(({ lecture }) => lecture.id === lectureId);
  // কোর্সের ক্লাস না হলে আগের বছরের (আর্কাইভ, D-243): একই page, শুধু তালিকা আর্কাইভের আর পরীক্ষা, হোমওয়ার্ক নেই
  const inCourse = find(loaded.learning);
  const archive = !inCourse;
  const data = archive ? { ...loaded, learning: archiveLearning(loaded.learning) } : loaded;
  const { course, learning, locale, now } = data;
  const found = inCourse ?? find(learning);
  if (!found) notFound();
  const { subject, lecture } = found;
  const back = archive ? routes.courseArchive(course.slug, subject.id, found.chapter.id) : routes.courseLearn(course.slug);
  const status = lectureStatus(learning, subject, lecture, now);
  // চলমান লাইভ ক্লাস → D-15; বন্ধ, প্রকাশ না হওয়া বা দেখার সময় শেষ → কোর্সের page (সেখানে কারণ লেখা)
  if (status === "live") redirect(routes.liveClass(course.slug, lecture.id));
  if (status === "locked" || status === "scheduled" || learning.access === "expired") redirect(back);

  const [t, tc] = await Promise.all([getTranslations("Lecture"), getTranslations("CourseLearn")]);
  const n = (value: number) => formatNumber(value, locale);
  const backLabel = t(archive ? "archive.back" : "back");
  const teacher = localize(lecture.mentorName ?? learning.mentorNames[0] ?? { bn: "" }, locale);
  // PDF, মন্তব্য আর হোমওয়ার্ক API-তে এখনো নেই; আসল ভিডিওর সাথে নমুনা দেখানো যায় না
  const watch = usesApi() ? null : await getMockLectureWatch(course.slug, subject, lecture, teacher, now);
  const video = watch ? null : await loadLectureVideo(lecture.id);
  // তালিকা আসার পরে কোর্স বা তারিখ বদলেছে
  if (video?.state === "missing") redirect(back);
  if (video?.state === "failed") return <LectureFailed />;
  const { t: startParam } = await searchParams;
  // Save হওয়া অবস্থান link-এর `t`-এর চেয়ে নতুন (একই link আবার খুললে বা reload-এ), তাই আগে সেটা
  const startAt = lecture.resumeAtSeconds || Math.max(0, Math.floor(Number(startParam) || 0));
  const sampleId = watch && getYouTubeId(watch.videoUrl);
  const videoIds = video ? video.data.videoIds : sampleId ? [sampleId] : [];
  const progress = progressOf(allLectures(learning));
  const title = lectureTitle(tc, data, found);
  // আগের/পরের ভিডিও = একই অধ্যায়ের আগের/পরের লেকচার (spec); বন্ধ বা প্রকাশ না হলে button নিষ্ক্রিয়
  const inChapter = found.chapter.lectures;
  const here = inChapter.findIndex((item) => item.id === lecture.id);
  const neighbour = (step: -1 | 1): PlayerNav => {
    const item = inChapter[here + step];
    if (!item) return null;
    const itemStatus = lectureStatus(learning, subject, item, now);
    if (itemStatus === "locked" || itemStatus === "scheduled" || itemStatus === "live") return null;
    return {
      href: routes.lecture(course.slug, item.id, itemStatus === "completed" ? 0 : item.resumeAtSeconds),
      title: lectureTitle(tc, data, { chapter: found.chapter, lecture: item, lectureNumber: here + step + 1 }),
    };
  };

  // পরের লেকচার প্রকাশ না হলে ভিডিও শেষে popup (বিষয়ের পরেরটা, অধ্যায় পার হলেও); "পরের ভিডিও" চাপলে একই অধ্যায়ের বন্ধ লেকচারের কারণ
  const inSubject = lecturesOf(subject);
  const afterThis = inSubject[inSubject.findIndex((item) => item.lecture.id === lecture.id) + 1];
  const isScheduled = (item: LearningLecture) => lectureStatus(learning, subject, item, now) === "scheduled";
  const endNotice =
    afterThis && isScheduled(afterThis.lecture) ? lectureNotice(tc, data, subject, afterThis, { action: null }) : null;
  const nextInChapter = afterThis?.chapter.id === found.chapter.id ? afterThis : undefined;
  const nextNotice =
    nextInChapter && neighbour(1) === null
      ? isScheduled(nextInChapter.lecture)
        ? endNotice
        : lectureStatus(learning, subject, nextInChapter.lecture, now) === "locked"
          ? lectureNotice(tc, data, subject, nextInChapter)
          : null
      : null;

  // পাঁচ button: যা আছে শুধু সেগুলো (spec-এর ক্রমে)
  const fileMeta = (pageCount: number) => (lectureSettings.showFileMeta ? t("files.pdf", { count: n(pageCount) }) : null);
  const items: LectureFileItem[] = [];
  for (const key of ["slides", "classNote", "handNote"] as const) {
    const file = watch?.files[key];
    if (!file) continue;
    items.push({
      key,
      icon: key,
      label: t(`files.${key}`),
      meta: fileMeta(file.pageCount),
      href: null,
      preview: {
        name: t(`files.names.${key}`),
        lecture: title,
        pageCount: file.pageCount,
        landscape: key === "slides",
        download: lectureSettings.allowFileDownload ? { href: file.fileUrl, fileName: `${lecture.id}-${key}.pdf` } : null,
      },
    });
  }
  if (lecture.practice) {
    const { questionCount, bestScore } = lecture.practice;
    items.push({
      key: "practice",
      icon: "practice",
      label: t("files.practice"),
      meta: lectureSettings.showFileMeta
        ? [
            t("files.questions", { count: n(questionCount) }),
            bestScore === null ? t("files.notTaken") : t("files.best", { score: n(bestScore), total: n(questionCount) }),
          ].join(" · ")
        : null,
      href: routes.takePractice(lecture.id),
      preview: null,
    });
  }
  if (watch?.homework) {
    items.push({
      key: "homework",
      icon: "homework",
      label: t("files.homework"),
      meta: lectureSettings.showFileMeta ? t("files.due", { time: formatDateTime(watch.homework.dueAt, locale) }) : null,
      href: routes.homework,
      preview: null,
    });
  }

  return (
    <div className="min-h-dvh bg-background">
      <FocusHeader
        title={localize(course.title, locale)}
        backHref={back}
        backLabel={backLabel}
        subtitle={
          <>
            <span className="lg:hidden">
              {[archive && t("archive.label"), localize(subject.name, locale)].filter(Boolean).join(" · ")}
            </span>
            <Link href={back} className="hidden hover:text-primary hover:underline lg:inline">
              {backLabel}
            </Link>
          </>
        }
      >
        {lectureSettings.showCourseProgress && learning.tracksProgress && !archive && (
          <span className="hidden shrink-0 items-center gap-2.5 lg:flex">
            <span
              role="progressbar"
              aria-label={t("progress")}
              aria-valuenow={progress.percent}
              aria-valuemin={0}
              aria-valuemax={100}
              className="relative h-[7px] w-[205px] overflow-hidden rounded-full bg-muted"
            >
              <span className="absolute inset-y-0 left-0 rounded-full bg-primary" style={{ width: `${progress.percent}%` }} />
            </span>
            <span className="text-[13px] font-semibold whitespace-nowrap">
              {t("progressDone", { completed: n(progress.completed), total: n(progress.total) })}
            </span>
          </span>
        )}
        <span className="hidden lg:block">
          <PortalBell locale={locale} />
        </span>
      </FocusHeader>

      <LectureLayout
        labels={{
          group: t("tabs.label"),
          chapters: t("tabs.chapters"),
          notes: t("notes.title"),
          comments: t("tabs.comments", { count: n(watch?.commentCount ?? 0) }),
          files: t(archive ? "archive.files" : "tabs.files", { count: n(items.length) }),
        }}
        video={
          videoIds.length > 0 ? (
            <LectureSession
              key={lecture.id}
              courseSlug={course.slug}
              lectureId={lecture.id}
              endNotice={endNotice}
              nextNotice={nextNotice}
              saveEvery={lectureSettings.saveEverySeconds}
              videoIds={videoIds}
              savesProgress={learning.tracksProgress}
              startAt={startAt}
              durationSeconds={watch?.durationSeconds ?? (lecture.durationMinutes ?? 0) * 60}
              locale={locale}
              prev={neighbour(-1)}
              next={neighbour(1)}
              labels={{
                video: t("video"),
                controls: t("player.controls"),
                play: t("player.play"),
                pause: t("player.pause"),
                prev: t("player.prev"),
                next: t("player.next"),
                mute: t("player.mute"),
                unmute: t("player.unmute"),
                volume: t("player.volume"),
                seek: t("player.seek"),
                settings: t("player.settings"),
                speed: t("player.speed"),
                quality: t("player.quality"),
                qualityAuto: t("player.qualityAuto"),
                qualityNote: t("player.qualityNote"),
                closeSettings: t("player.closeSettings"),
                mini: t("player.mini"),
                miniExit: t("player.miniExit"),
                miniPlaying: t("player.miniPlaying"),
                theater: t("player.theater"),
                theaterExit: t("player.theaterExit"),
                fullscreen: t("player.fullscreen"),
                exitFullscreen: t("player.exitFullscreen"),
                error: t("player.error"),
                errorText: t("player.errorText"),
                retry: t("player.retry"),
                replay: t("player.replay"),
              }}
            />
          ) : (
            <div className="aspect-video w-full bg-black lg:rounded-xl" />
          )
        }
        title={
          <>
            {archive && (
              <p className="mb-1.5 w-fit rounded-full bg-accent px-2 py-0.5 text-[13px] font-semibold text-accent-foreground">
                {[
                  t("archive.label"),
                  archiveSettings.showYear && lecture.recordedYear ? formatYear(lecture.recordedYear, locale) : null,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            )}
            <h1 className="text-[19px] leading-snug font-semibold lg:text-[22px]">{title}</h1>
            {videoIds.length > 1 && (
              <LectureParts
                label={t("parts.label")}
                names={videoIds.map((_, index) => t("parts.one", { number: n(index + 1) }))}
              />
            )}
          </>
        }
        chapters={<LectureChapters data={data} subject={subject} currentId={lecture.id} t={t} tc={tc} title={t(archive ? "archive.chapters" : "chapters.title")} />}
        notes={
          // নোট শুধু এই browser-এ থাকে; আসল শিক্ষার্থী ভাবত জমা আছে
          lectureSettings.showNotes && watch ? (
            <LectureNotes
              key={lecture.id}
              lectureId={lecture.id}
              maxLength={lectureSettings.noteMaxLength}
              locale={locale}
              labels={{
                title: t("notes.title"),
                onlyYou: t("notes.onlyYou"),
                input: t("notes.input"),
                placeholder: t("notes.placeholder"),
                at: t.raw("notes.at"),
                save: t("notes.save"),
                empty: t("notes.empty"),
                play: t.raw("notes.play"),
                remove: t.raw("notes.remove"),
                removed: t("notes.removed"),
                undo: t("notes.undo"),
                notStored: t("notes.notStored"),
              }}
            />
          ) : null
        }
        comments={
          (archive ? archiveSettings : lectureSettings).showComments && watch ? (
            <LectureComments watch={watch} locale={locale} t={t} />
          ) : null
        }
        files={
          items.length > 0 ? (
            <LectureFiles
              items={items}
              label={t("files.label")}
              locale={locale}
              previewLabels={{
                page: t("preview.page"),
                pages: t("preview.pages"),
                zoomOut: t("preview.zoomOut"),
                zoomIn: t("preview.zoomIn"),
                download: t("preview.download"),
                close: t("preview.close"),
                sampleNote: t("preview.sampleNote"),
              }}
            />
          ) : null
        }
      />
    </div>
  );
}
