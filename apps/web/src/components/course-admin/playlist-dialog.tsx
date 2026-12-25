"use client";

import { useState, useTransition } from "react";
import { LoaderCircleIcon } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { filledButton, outlineButton } from "@/components/common/buttons";
import { QbAiDialog } from "@/components/qb-ai/qb-ai-dialog";
import { QbTick } from "@/components/qb-papers/qb-paper-fields";
import { showQbToast } from "@/components/question-bank/qb-toast";
import { StaffTextField } from "@/components/staff/staff-field";
import type { Locale } from "@/i18n/config";
import type { YoutubePlaylist } from "@/lib/api/staff-types";
import { findPlaylist, hasPlaylist, type YoutubeProblem } from "@/lib/api/youtube-info";
import { type ChapterForm, lecturesIn, newLecture, newVideo, outlineLimits, withChapter } from "@/lib/course-editor/outline-form";
import { formatNumber } from "@/lib/format";
import { getYouTubeId } from "@/lib/youtube";
import { useEditor } from "./editor-context";
import { toMinutes } from "./syllabus-minutes";

type Found = { list: YoutubePlaylist; chosen: Set<string> };

// G-23 playlist-এর এক link থেকে পুরো অধ্যায় (AS-B10)। বসানোর আগে তালিকা দেখায়; কোর্সে আগে থেকে থাকা ভিডিও বাছা থাকে না।
export function PlaylistDialog({ chapter, onClose }: { chapter: ChapterForm; onClose: () => void }) {
  const t = useTranslations("CourseAdmin.syllabus.playlist");
  const ts = useTranslations("CourseAdmin.syllabus");
  const ta = useTranslations("Admin");
  const locale = useLocale() as Locale;
  const { saver, state } = useEditor();
  const [link, setLink] = useState("");
  const [found, setFound] = useState<Found | null>(null);
  const [problem, setProblem] = useState<YoutubeProblem | null>(null);
  const [isPending, startTransition] = useTransition();
  const used = new Set(lecturesIn(state.outlineForm).flatMap(({ videos }) => videos.map((video) => getYouTubeId(video.link.trim()))));

  const load = (text: string) =>
    startTransition(async () => {
      const list = await findPlaylist(text.trim());
      if (typeof list === "string") return setProblem(list);
      // একই ভিডিও playlist-এ দুবার থাকলে একবারই
      const videos = list.videos.filter((video, index) => list.videos.findIndex(({ videoId }) => videoId === video.videoId) === index);
      setFound({ list: { ...list, videos }, chosen: new Set(videos.map(({ videoId }) => videoId).filter((id) => !used.has(id))) });
    });
  const change = (text: string) => {
    setLink(text);
    setFound(null);
    setProblem(null);
    // পুরো link একবারে বসালে button চাপতে হয় না
    if (hasPlaylist(text) && Math.abs(text.length - link.length) > 5) load(text);
  };
  const toggle = (id: string, on: boolean) =>
    setFound((now) => {
      if (!now) return now;
      const chosen = new Set(now.chosen);
      if (on) chosen.add(id);
      else chosen.delete(id);
      return { ...now, chosen };
    });
  const chosen = found?.list.videos.filter(({ videoId }) => found.chosen.has(videoId)) ?? [];
  const add = () => {
    const lectures = chosen.map(({ videoId, title, durationSeconds }) =>
      newLecture(title.slice(0, outlineLimits.title), [newVideo(`https://youtu.be/${videoId}`, durationSeconds)]),
    );
    saver.editOutline((form) => withChapter(form, chapter.key, (one) => ({ ...one, lectures: [...one.lectures, ...lectures] })));
    void saver.save();
    showQbToast(t("added", { count: lectures.length }));
    onClose();
  };

  return (
    <QbAiDialog open onClose={onClose} title={ts("import")} closeLabel={ta("close")}>
      <form
        noValidate
        className="flex flex-col gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          if (hasPlaylist(link)) load(link);
          else setProblem("notFound");
        }}
      >
        <StaffTextField label={t("link")} value={link} onChange={change} placeholder="https://youtube.com/playlist?list=…" hint={t("hint")} error={problem ? t(`problems.${problem}`) : null} inputMode="url" lang="en" autoFocus />
        {!found && (
          <button type="submit" disabled={isPending || link.trim() === ""} className={outlineButton + " self-start"}>
            {isPending && <LoaderCircleIcon aria-hidden="true" className="size-4 animate-spin motion-reduce:animate-none" />}
            {t(isPending ? "loading" : "load")}
          </button>
        )}
      </form>
      <div role="status" className="flex flex-col gap-1 text-[15px] empty:hidden">
        {found && (
          <>
            <p>
              <b>{t("found", { count: found.list.videos.length })}</b> {t("foundHint")}
            </p>
            {found.list.skipped > 0 && <p>{t("skipped", { count: found.list.skipped })}</p>}
            {found.list.hasMore && <p>{t("hasMore", { count: found.list.videos.length })}</p>}
          </>
        )}
      </div>
      {found && found.list.videos.length > 0 && (
        <>
          <ol className="flex flex-col divide-y rounded-[10px] border">
            {found.list.videos.map(({ videoId, title, durationSeconds }, index) => (
              <li key={videoId} className="px-3">
                <QbTick checked={found.chosen.has(videoId)} onChange={(on) => toggle(videoId, on)} className="py-1.5">
                  <span className="break-words">
                    {formatNumber(index + 1, locale)}. {title}
                  </span>
                  <span className="block text-sm text-muted-foreground">
                    {[durationSeconds !== null && ts("minutes", { count: toMinutes(durationSeconds) }), used.has(videoId) && t("used")].filter(Boolean).join(" · ")}
                  </span>
                </QbTick>
              </li>
            ))}
          </ol>
          <p className="text-[15px]">{t("where", { chapter: chapter.title.bn.trim() })}</p>
        </>
      )}
      <div className="flex flex-wrap justify-end gap-2.5">
        <button type="button" onClick={onClose} className={outlineButton}>
          {ta("cancel")}
        </button>
        {found && (
          <button type="button" disabled={chosen.length === 0} onClick={add} className={filledButton}>
            {t("add", { count: chosen.length })}
          </button>
        )}
      </div>
    </QbAiDialog>
  );
}
