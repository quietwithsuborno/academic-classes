"use client";

import { useState } from "react";
import { LoaderCircleIcon, PlusIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { filledButton, outlineButton } from "@/components/common/buttons";
import { QbAiDialog } from "@/components/qb-ai/qb-ai-dialog";
import { qbInputClass, QbTick } from "@/components/qb-papers/qb-paper-fields";
import { SortGroup, SortHandle, sortArea, sortItem, useSortClass } from "@/components/staff/sort";
import { StaffTextArea, StaffTextField } from "@/components/staff/staff-field";
import { findVideo, type YoutubeProblem } from "@/lib/api/youtube-info";
import { isEmptyLecture, type LectureForm, lectureProblems, moved, newVideo, outlineLimits, type VideoRow, withLecture } from "@/lib/course-editor/outline-form";
import { fromDhakaInput, toDhakaInput } from "@/lib/schedule-format";
import { cn } from "@/lib/utils";
import { getYouTubeId } from "@/lib/youtube";
import { useEditor } from "./editor-context";
import { toMinutes } from "./syllabus-minutes";

// G-23 একটা লেকচার (AS-B09 – AS-B11)। সব ঘর নিজে জমা হয়; "হয়ে গেছে" শুধু বন্ধ করে।
export function LectureDialog({
  lecture,
  number,
  english,
  onClose,
}: {
  lecture: LectureForm;
  number: string;
  english: boolean;
  onClose: (lecture: LectureForm) => void;
}) {
  const t = useTranslations("CourseAdmin.syllabus.lecture");
  const tp = useTranslations("CourseAdmin.problems");
  const ta = useTranslations("Admin");
  const { saver, state, can } = useEditor();
  const problems = lectureProblems(lecture);
  /** প্রতিটা ভিডিওর খোঁজের অবস্থা */
  const [lookups, setLookups] = useState<Record<string, "loading" | YoutubeProblem | undefined>>({});
  const { title, topics, videos } = lecture;
  // এখনকার ঘর থেকে বদলানো, তাই YouTube-এর উত্তর দেরিতে এলেও মাঝের লেখা মোছে না
  const edit = (change: (one: LectureForm) => Partial<LectureForm>) =>
    saver.editOutline((form) => withLecture(form, lecture.key, (one) => ({ ...one, ...change(one) })));

  const look = async (rowId: string, link: string) => {
    const id = getYouTubeId(link);
    setLookups((now) => ({ ...now, [rowId]: id ? "loading" : undefined }));
    if (!id) return;
    const found = await findVideo(id);
    const isFound = typeof found !== "string";
    setLookups((now) => ({ ...now, [rowId]: isFound ? undefined : found }));
    if (!isFound) return;
    edit((one) => {
      const isStill = one.videos.some((row) => row.id === rowId && getYouTubeId(row.link.trim()) === id);
      if (!isStill) return {};
      return {
        videos: one.videos.map((row) => (row.id === rowId ? { ...row, seconds: found.durationSeconds } : row)),
        ...(one.title.bn.trim() === "" && { title: { ...one.title, bn: found.title.slice(0, outlineLimits.title) } }),
      };
    });
  };
  const setLink = (row: VideoRow, link: string) => {
    const isSame = getYouTubeId(link.trim()) === getYouTubeId(row.link.trim());
    edit((one) => ({ videos: one.videos.map((it) => (it.id === row.id ? { ...it, link, seconds: isSame ? it.seconds : null } : it)) }));
    if (!isSame) void look(row.id, link.trim());
  };
  const step = (key: string, by: -1 | 1) => {
    const to = videos.findIndex(({ id }) => id === key) + by;
    if (to < 0 || to >= videos.length) return null;
    moveVideo(key, to);
    return t("videoMoved", { place: to + 1 });
  };
  const moveVideo = (key: string, to: number) =>
    edit((one) => ({ videos: moved(one.videos.map((row) => ({ ...row, key: row.id })), key, to).map(({ id, link, seconds }) => ({ id, link, seconds })) }));

  const opensAt =
    lecture.opensAt ??
    state.outline.subjects.flatMap(({ chapters }) => chapters.flatMap(({ lectures }) => lectures)).find(({ id }) => id === lecture.id)?.opensAt ??
    null;

  return (
    <QbAiDialog open onClose={() => onClose(lecture)} title={t("title", { number })} closeLabel={ta("close")}>
      <div className="flex flex-col gap-2.5">
        <SortGroup kind="video" onMove={(key, { index }) => moveVideo(key, index)} onStep={step}>
          <ol aria-label={t("videos")} className="flex flex-col gap-2.5 empty:hidden" {...sortArea("video", "videos")}>
            {videos.map((row, index) => (
              <VideoField
                key={row.id}
                row={row}
                place={index + 1}
                sortable={videos.length > 1}
                lookup={lookups[row.id]}
                autoFocus={row.link === ""}
                onLink={(link) => setLink(row, link)}
                onRetry={() => void look(row.id, row.link.trim())}
              />
            ))}
          </ol>
        </SortGroup>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <button
            type="button"
            disabled={videos.length >= outlineLimits.videos}
            onClick={() => edit((one) => ({ videos: [...one.videos, newVideo()] }))}
            className={outlineButton}
          >
            <PlusIcon aria-hidden="true" className="size-[18px]" />
            {t(videos.length === 0 ? "addVideo" : "anotherVideo")}
          </button>
          {videos.length > 0 && <span className="text-sm text-muted-foreground">{t("videoHint")}</span>}
        </div>
      </div>
      <StaffTextField
        label={t("name")}
        value={title.bn}
        onChange={(bn) => edit((one) => ({ title: { ...one.title, bn } }))}
        hint={t("nameHint")}
        // সবে খোলা ফাঁকা লেকচারে লাল লেখা না
        error={problems.title && !isEmptyLecture(lecture) ? (problems.title === "missing" ? tp("title") : tp(problems.title)) : null}
        lang="bn"
      />
      {english && (
        <StaffTextField label={t("nameEn")} value={title.en} onChange={(en) => edit((one) => ({ title: { ...one.title, en } }))} lang="en" />
      )}
      <StaffTextArea
        label={t("topics")}
        value={topics.bn}
        onChange={(bn) => edit((one) => ({ topics: { ...one.topics, bn } }))}
        hint={t("topicsHint")}
        error={problems.topics ? (problems.topics === "missing" ? tp("bangla") : problems.topics === "tooMany" ? t("tooManyTopics") : tp(problems.topics)) : null}
        rows={3}
        lang="bn"
      />
      {english && (
        <StaffTextArea
          label={t("topicsEn")}
          value={topics.en}
          onChange={(en) => edit((one) => ({ topics: { ...one.topics, en } }))}
          hint={t("topicsEnHint")}
          rows={3}
          lang="en"
        />
      )}
      {state.outlineForm.layout === 3 && (
        <OpeningTime
          key={opensAt}
          opensAt={opensAt}
          byHand={lecture.opensAt !== null}
          onChange={(value) => edit(() => ({ opensAt: value }))}
        />
      )}
      {can.manage && (
        <div>
          <QbTick checked={lecture.isFree} onChange={(isFree) => edit(() => ({ isFree }))}>
            {t("free")}
          </QbTick>
          <p className="pl-8 text-sm text-muted-foreground">{t("freeHint")}</p>
        </div>
      )}
      <button type="button" onClick={() => onClose(lecture)} className={cn(filledButton, "self-end")}>
        {t("done")}
      </button>
    </QbAiDialog>
  );
}

function VideoField({
  row,
  place,
  sortable,
  lookup,
  autoFocus,
  onLink,
  onRetry,
}: {
  row: VideoRow;
  place: number;
  sortable: boolean;
  lookup: "loading" | YoutubeProblem | undefined;
  autoFocus: boolean;
  onLink: (link: string) => void;
  onRetry: () => void;
}) {
  const t = useTranslations("CourseAdmin.syllabus.lecture");
  const tc = useTranslations("CourseAdmin");
  const sortClass = useSortClass("video", row.id);
  const isBad = row.link.trim() !== "" && !getYouTubeId(row.link.trim());
  const problem = lookup && lookup !== "loading" ? lookup : null;
  return (
    <li {...sortItem("video", "videos", row.id)} className={cn("flex items-start gap-1 bg-card", sortClass)}>
      {sortable && (
        <span className="pt-6">
          <SortHandle kind="video" itemKey={row.id} label={t("videoHandle", { place })} />
        </span>
      )}
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <label className="flex min-w-0 flex-col gap-1.5 text-sm font-semibold">
          {t("video", { place })}
          <input
            type="text"
            inputMode="url"
            autoComplete="off"
            autoFocus={autoFocus}
            value={row.link}
            onChange={(event) => onLink(event.target.value)}
            placeholder={tc("content.videoPlaceholder")}
            aria-invalid={isBad}
            className={cn(qbInputClass, "font-normal", isBad && "border-destructive")}
          />
        </label>
        <div role="status" className="text-sm text-muted-foreground empty:hidden">
          {isBad ? (
            <span className="font-medium text-destructive">{tc("problems.video")}</span>
          ) : lookup === "loading" ? (
            <span className="flex items-center gap-1.5">
              <LoaderCircleIcon aria-hidden="true" className="size-4 animate-spin motion-reduce:animate-none" />
              {t("looking")}
            </span>
          ) : problem ? (
            <span className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
              <span className={cn(problem === "notFound" && "font-medium text-destructive")}>{t(`lookup.${problem}`)}</span>
              {problem !== "notFound" && (
                <button type="button" onClick={onRetry} className={outlineButton}>
                  {tc("retry")}
                </button>
              )}
            </span>
          ) : (
            row.seconds !== null && t("minutes", { count: toMinutes(row.seconds) })
          )}
        </div>
      </div>
    </li>
  );
}

/** কখন খুলবে। লেখার মাঝে তারিখ অসম্পূর্ণ থাকে, তাই ঘরের নিজের মান আলাদা। */
function OpeningTime({ opensAt, byHand, onChange }: { opensAt: string | null; byHand: boolean; onChange: (value: string | null) => void }) {
  const t = useTranslations("CourseAdmin.syllabus.lecture");
  const [text, setText] = useState(opensAt ? toDhakaInput(opensAt) : "");
  const save = () => {
    const value = fromDhakaInput(text);
    const isInRange = value !== null && value >= "2020-01-02" && value < "2099-12-31";
    if (text === "") {
      if (byHand) onChange(null);
    } else if (isInRange && value !== (opensAt && new Date(opensAt).toISOString())) onChange(value);
    else if (!isInRange) setText(opensAt ? toDhakaInput(opensAt) : "");
  };
  return (
    <div className="flex flex-col gap-2">
      <label className="flex min-w-0 flex-col gap-1.5 text-sm font-semibold">
        {t("opensAt")}
        <input
          type="datetime-local"
          value={text}
          onChange={(event) => setText(event.target.value)}
          onBlur={save}
          className={cn(qbInputClass, "font-normal")}
        />
        <span className="font-normal text-muted-foreground">{t(byHand ? "opensByHand" : opensAt ? "opensAuto" : "opensNone")}</span>
      </label>
      {byHand && (
        <button type="button" onClick={() => onChange(null)} className={cn(outlineButton, "self-start")}>
          {t("opensReset")}
        </button>
      )}
    </div>
  );
}
