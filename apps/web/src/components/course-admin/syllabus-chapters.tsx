"use client";

import { useState } from "react";
import { ListVideoIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { focusRing, outlineButton } from "@/components/common/buttons";
import { EmptyNote } from "@/components/common/empty-state";
import { qbInputClass } from "@/components/qb-papers/qb-paper-fields";
import { SortGroup, SortHandle, sortArea, sortItem, type SortPlace, useSortClass } from "@/components/staff/sort";
import type { Locale } from "@/i18n/config";
import {
  type ChapterForm,
  chapterProblem,
  isEmptyLecture,
  type LectureForm,
  lectureProblems,
  moved,
  newLecture,
  newVideo,
  type SubjectForm,
  totalSeconds,
  withChapter,
  withLectureMoved,
  withoutItem,
} from "@/lib/course-editor/outline-form";
import { formatNumber } from "@/lib/format";
import { localize } from "@/lib/localized";
import { formatShortDate } from "@/lib/schedule-format";
import { cn } from "@/lib/utils";
import { useEditor } from "./editor-context";
import { LectureDialog } from "./lecture-dialog";
import { PlaylistDialog } from "./playlist-dialog";
import { RemoveDialog, type Removal } from "./remove-dialog";
import { toMinutes } from "./syllabus-minutes";

const iconButton = cn("grid size-11 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground", focusRing);

const hasLecture =
  (id: string) =>
  ({ chapters }: { chapters: { lectures: { id: string }[] }[] }) =>
    chapters.some(({ lectures }) => lectures.some((lecture) => lecture.id === id));

/** Database-এ যাওয়া জিনিস কি না; নইলে এখনো শুধু এখানে বা জমা থাকা বদলে */
function useStored() {
  const { state } = useEditor();
  const isDraft = state.course.status === "draft";
  const chapters = state.outline.subjects.flatMap((subject) => subject.chapters);
  const stored = new Set(
    [...chapters, ...chapters.flatMap(({ lectures }) => lectures)].filter(({ version }) => isDraft || version > 0).map(({ id }) => id),
  );
  return (id: string) => stored.has(id);
}

export function SyllabusChapters({ subject }: { subject: SubjectForm }) {
  const t = useTranslations("CourseAdmin.syllabus");
  const locale = useLocale() as Locale;
  const { saver, state } = useEditor();
  const { chapters } = subject;
  const [removal, setRemoval] = useState<Removal | null>(null);
  const [opened, setOpened] = useState<string | null>(null);
  const [importTo, setImportTo] = useState<string | null>(null);
  const [asked, setAsked] = useState(false);
  const english =
    asked || state.outlineForm.subjects.some((one) => one.chapters.some(({ title, lectures }) => title.en.trim() || lectures.some((lecture) => lecture.title.en.trim())));

  const moveChapter = (key: string, index: number) =>
    saver.editOutline((form) => ({
      ...form,
      subjects: form.subjects.map((one) => (one.key === subject.key ? { ...one, chapters: moved(one.chapters, key, index) } : one)),
    }));
  const stepChapter = (key: string, step: -1 | 1) => {
    const to = chapters.findIndex((chapter) => chapter.key === key) + step;
    if (to < 0 || to >= chapters.length) return null;
    moveChapter(key, to);
    return t("movedChapter", { place: to + 1, total: chapters.length });
  };
  const moveLecture = (key: string, { list, index }: SortPlace) => saver.editOutline((form) => withLectureMoved(form, key, list, index));
  /** অধ্যায়ের শুরু বা শেষ পেরোলে পাশের অধ্যায়ে */
  const stepLecture = (key: string, step: -1 | 1) => {
    const at = chapters.findIndex(({ lectures }) => lectures.some((lecture) => lecture.key === key));
    const index = chapters[at].lectures.findIndex((lecture) => lecture.key === key) + step;
    const isInside = index >= 0 && index < chapters[at].lectures.length;
    const to = isInside ? at : at + step;
    if (to < 0 || to >= chapters.length) return null;
    const place = isInside ? index : step > 0 ? 0 : chapters[to].lectures.length;
    moveLecture(key, { list: chapters[to].key, index: place });
    return t("movedLecture", { place: place + 1, chapter: to + 1 });
  };

  const addLecture = (chapterKey: string) => {
    const lecture = newLecture("", [newVideo()]);
    saver.editOutline((form) => withChapter(form, chapterKey, (chapter) => ({ ...chapter, lectures: [...chapter.lectures, lecture] })));
    setOpened(lecture.key);
  };
  const closeLecture = (lecture: LectureForm) => {
    setOpened(null);
    // "একটা লেকচার" চেপে কিছু না লিখে ফিরে গেলে
    if (isEmptyLecture(lecture) && !state.outline.subjects.some(hasLecture(lecture.id))) saver.editOutline((form) => withoutItem(form, lecture.key));
    void saver.save();
  };
  const openChapter = chapters.find(({ lectures }) => lectures.some(({ key }) => key === opened));
  const openIndex = openChapter?.lectures.findIndex(({ key }) => key === opened) ?? -1;
  const importChapter = chapters.find(({ key }) => key === importTo);

  return (
    <>
      {chapters.length === 0 && <EmptyNote>{t("noChapters")}</EmptyNote>}
      <SortGroup kind="chapter" onMove={(key, { index }) => moveChapter(key, index)} onStep={stepChapter}>
        <SortGroup kind="lecture" onMove={moveLecture} onStep={stepLecture}>
          <ol aria-label={t("chapters")} className="flex flex-col gap-3.5 empty:hidden" {...sortArea("chapter", subject.key)}>
            {chapters.map((chapter, index) => (
              <Chapter
                key={chapter.key}
                chapter={chapter}
                number={formatNumber(index + 1, locale)}
                subjectKey={subject.key}
                english={english}
                onOpen={setOpened}
                onAdd={() => addLecture(chapter.key)}
                onImport={() => setImportTo(chapter.key)}
                onRemove={setRemoval}
              />
            ))}
          </ol>
        </SortGroup>
      </SortGroup>
      {!english && chapters.length > 0 && (
        <button type="button" onClick={() => setAsked(true)} className={cn(outlineButton, "self-start")}>
          {t("english")}
        </button>
      )}
      {openChapter && (
        <LectureDialog
          key={opened}
          lecture={openChapter.lectures[openIndex]}
          number={formatNumber(openIndex + 1, locale)}
          english={english}
          onClose={closeLecture}
        />
      )}
      {importChapter && <PlaylistDialog chapter={importChapter} onClose={() => setImportTo(null)} />}
      {removal && <RemoveDialog removal={removal} onClose={() => setRemoval(null)} />}
    </>
  );
}

function Chapter({
  chapter,
  number,
  subjectKey,
  english,
  onOpen,
  onAdd,
  onImport,
  onRemove,
}: {
  chapter: ChapterForm;
  number: string;
  subjectKey: string;
  english: boolean;
  onOpen: (lectureKey: string) => void;
  onAdd: () => void;
  onImport: () => void;
  onRemove: (removal: Removal) => void;
}) {
  const t = useTranslations("CourseAdmin.syllabus");
  const tp = useTranslations("CourseAdmin.problems");
  const { saver, can } = useEditor();
  const isStored = useStored();
  // যা Database-এ গেছে তা সরাতে আলাদা অনুমতি লাগে
  const isRemovable = (id: string) => can.remove || !isStored(id);
  const sortClass = useSortClass("chapter", chapter.key);
  const { title, lectures } = chapter;
  const problem = chapterProblem(chapter);
  const rename = (next: Partial<typeof title>) =>
    saver.editOutline((form) => withChapter(form, chapter.key, (one) => ({ ...one, title: { ...one.title, ...next } })));

  return (
    <li {...sortItem("chapter", subjectKey, chapter.key)} className={cn("flex min-w-0 flex-col rounded-[10px] border bg-card", sortClass)}>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 border-b bg-muted/50 px-2 py-2.5 md:px-3">
        <SortHandle kind="chapter" itemKey={chapter.key} label={t("chapterHandle", { number })} />
        <div className={cn("grid min-w-0 flex-1 gap-2", english && "lg:grid-cols-2")}>
          <input
            type="text"
            value={title.bn}
            onChange={(event) => rename({ bn: event.target.value })}
            aria-label={t("chapterName", { number })}
            aria-invalid={Boolean(problem)}
            lang="bn"
            autoComplete="off"
            className={cn(qbInputClass, "font-semibold", problem && "border-destructive")}
          />
          {english && (
            <input
              type="text"
              value={title.en}
              onChange={(event) => rename({ en: event.target.value })}
              aria-label={t("chapterNameEn", { number })}
              placeholder={t("englishPlaceholder")}
              lang="en"
              autoComplete="off"
              className={qbInputClass}
            />
          )}
        </div>
        <span className="order-last w-full pl-10 text-sm text-muted-foreground md:order-none md:w-auto md:pl-0">
          {lectures.length > 0 ? t("lectureCount", { count: lectures.length }) : t("noLectures")}
        </span>
        {isRemovable(chapter.id) && (
          <button
            type="button"
            onClick={() => onRemove({ part: "chapters", key: chapter.key, name: title.bn.trim(), lectures: lectures.length, isStored: isStored(chapter.id) })}
            aria-label={t("removeItem", { name: title.bn })}
            className={iconButton}
          >
            <Trash2Icon aria-hidden="true" className="size-[18px]" />
          </button>
        )}
        {problem && (
          <p className="order-last w-full pl-10 text-sm font-medium text-destructive">{problem === "missing" ? tp("title") : tp(problem)}</p>
        )}
      </div>
      <div {...sortArea("lecture", chapter.key)}>
        {lectures.length > 0 && (
          <ol aria-label={t("lecturesOf", { name: title.bn })} className="divide-y">
            {lectures.map((lecture, index) => (
              <LectureRow
                key={lecture.key}
                lecture={lecture}
                index={index}
                chapterKey={chapter.key}
                canRemove={isRemovable(lecture.id)}
                onOpen={() => onOpen(lecture.key)}
                onRemove={() => onRemove({ part: "lectures", key: lecture.key, name: lecture.title.bn.trim(), lectures: 0, isStored: isStored(lecture.id) })}
              />
            ))}
          </ol>
        )}
        <div className="flex flex-wrap gap-2.5 border-t p-3 first:border-t-0">
          <button type="button" onClick={onImport} className={outlineButton}>
            <ListVideoIcon aria-hidden="true" className="size-[18px]" />
            {t("import")}
          </button>
          <button type="button" onClick={onAdd} className={outlineButton}>
            <PlusIcon aria-hidden="true" className="size-[18px]" />
            {t("addLecture")}
          </button>
        </div>
      </div>
    </li>
  );
}

function LectureRow({
  lecture,
  index,
  chapterKey,
  canRemove,
  onOpen,
  onRemove,
}: {
  lecture: LectureForm;
  index: number;
  chapterKey: string;
  canRemove: boolean;
  onOpen: () => void;
  onRemove: () => void;
}) {
  const t = useTranslations("CourseAdmin.syllabus");
  const locale = useLocale() as Locale;
  const { state } = useEditor();
  const sortClass = useSortClass("lecture", lecture.key);
  const number = formatNumber(index + 1, locale);
  const name = localize({ bn: lecture.title.bn, en: lecture.title.en }, locale).trim();
  const videos = lecture.videos.filter(({ link }) => link.trim());
  const seconds = totalSeconds(videos);
  const opensAt =
    state.outlineForm.layout === 3
      ? (lecture.opensAt ?? state.outline.subjects.flatMap(({ chapters }) => chapters.flatMap(({ lectures }) => lectures)).find(({ id }) => id === lecture.id)?.opensAt)
      : null;
  const length = [
    videos.length > 1 && t("videoCount", { count: videos.length }),
    seconds !== null && t("minutes", { count: toMinutes(seconds) }),
  ].filter(Boolean);
  const details = [length.join(", "), opensAt && formatShortDate(opensAt, locale)].filter(Boolean).join(" · ");
  const hasProblem = Object.keys(lectureProblems(lecture)).length > 0;
  const badge = "rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap";

  return (
    <li {...sortItem("lecture", chapterKey, lecture.key)} className={cn("flex min-w-0 items-center gap-1 bg-card px-2 py-1 last:rounded-b-[10px] md:px-3", sortClass)}>
      <SortHandle kind="lecture" itemKey={lecture.key} label={t("lectureHandle", { number, name })} />
      <button type="button" onClick={onOpen} className={cn("flex min-h-12 min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1 rounded-lg px-1.5 py-1.5 text-left hover:bg-muted", focusRing)}>
        <span className="min-w-0 flex-[1_1_180px]">
          <span className="block text-[15px] font-medium break-words">
            {number}. {name || t("noLectureName")}
          </span>
          {details && <span className="block text-sm text-muted-foreground">{details}</span>}
        </span>
        <span className="flex flex-wrap gap-1.5 empty:hidden">
          {hasProblem && <span className={cn(badge, "border-destructive text-destructive")}>{t("needsFix")}</span>}
          {lecture.isFree && <span className={cn(badge, "border-success text-success")}>{t("free")}</span>}
          {videos.length === 0 && <span className={cn(badge, "border-foreground")}>{t("noVideo")}</span>}
        </span>
      </button>
      {canRemove && (
        <button type="button" onClick={onRemove} aria-label={t("removeItem", { name: name || number })} className={iconButton}>
          <Trash2Icon aria-hidden="true" className="size-[18px]" />
        </button>
      )}
    </li>
  );
}

