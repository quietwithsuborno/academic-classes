"use client";

import { useState } from "react";
import { ArrowLeftIcon, ArrowRightIcon, CheckIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Popover } from "radix-ui";
import { filledButton, focusRing, outlineButton } from "@/components/common/buttons";
import { EmptyNote } from "@/components/common/empty-state";
import { QbChip, qbInputClass, QbSelect } from "@/components/qb-papers/qb-paper-fields";
import { StaffCard } from "@/components/staff/staff-card";
import { StaffTextArea } from "@/components/staff/staff-field";
import type { Locale } from "@/i18n/config";
import type { QbClass } from "@/lib/api/staff-types";
import {
  moved,
  newChapter,
  newSubject,
  outlineLimits,
  scheduleProblem,
  type SubjectForm,
  type WeekDay,
  weekDays,
  withNewChapters,
} from "@/lib/course-editor/outline-form";
import { cleaned } from "@/lib/course-editor/text";
import { localize } from "@/lib/localized";
import { cn } from "@/lib/utils";
import { useEditor } from "./editor-context";
import { RemoveDialog, type Removal } from "./remove-dialog";
import { SyllabusChapters } from "./syllabus-chapters";

// G-23 "সিলেবাস" (AS-B09 – AS-B12): লেকচার কীভাবে খুলবে, বিষয়, তার অধ্যায় আর লেকচার।
export function SyllabusPanel({ qbClasses }: { qbClasses: QbClass[] | null }) {
  const t = useTranslations("CourseAdmin.syllabus");
  const { state, can } = useEditor();
  const { subjects } = state.outlineForm;
  const [chosen, setChosen] = useState<string | null>(null);
  const subject = subjects.find(({ key }) => key === chosen) ?? subjects[0];

  return (
    <div className="flex flex-col gap-5">
      {can.manage && <OpeningCard />}
      <SubjectBar subject={subject} onChoose={setChosen} qbClasses={qbClasses} />
      {subject ? (
        <>
          <SyllabusChapters subject={subject} />
          <AddChapters key={subject.key} subject={subject} />
        </>
      ) : (
        <EmptyNote>{t(can.manage ? "noSubjects" : "noSubjectsTeacher")}</EmptyNote>
      )}
    </div>
  );
}

/** লেকচার কীভাবে খুলবে, আর তারিখ ধরে হলে সপ্তাহের ক্লাস */
function OpeningCard() {
  const t = useTranslations("CourseAdmin.syllabus");
  const { saver, state } = useEditor();
  const { layout, schedule } = state.outlineForm;
  const problem = scheduleProblem(schedule);
  const change = (next: Partial<typeof schedule>) =>
    saver.editOutline((form) => ({ ...form, schedule: { ...form.schedule, ...next } }));
  const setStart = (startsOn: string) => {
    // প্রথম ক্লাসের বারটা তো ক্লাসের দিনই
    const first = startsOn && schedule.days.length === 0 && !Number.isNaN(Date.parse(startsOn));
    change({ startsOn, ...(first && { days: [weekDays[(new Date(`${startsOn}T00:00:00Z`).getUTCDay() + 1) % 7]] }) });
  };
  const toggle = (day: WeekDay) =>
    change({ days: schedule.days.includes(day) ? schedule.days.filter((one) => one !== day) : weekDays.filter((one) => one === day || schedule.days.includes(one)) });
  const field = "flex min-w-0 flex-col gap-1.5 text-sm font-semibold";

  return (
    <StaffCard>
      <div className="flex flex-wrap items-start gap-x-3.5 gap-y-4">
        <QbSelect
          label={t("opening")}
          value={String(layout)}
          onChange={(value) => {
            const next = ([1, 2, 3, 4] as const).find((one) => String(one) === value);
            if (next) saver.editOutline((form) => ({ ...form, layout: next }));
          }}
          options={[1, 2, 3, 4].map((value) => ({ value: String(value), label: t(`layouts.${value as 1 | 2 | 3 | 4}`) }))}
          className="flex-[1_1_230px]"
        />
        {layout === 3 && (
          <>
            <label className={cn(field, "flex-[1_1_160px]")}>
              {t("startsOn")}
              <input type="date" min="2020-01-01" max="2099-12-31" value={schedule.startsOn} onChange={(event) => setStart(event.target.value)} className={cn(qbInputClass, "font-normal")} />
            </label>
            <label className={cn(field, "flex-[1_1_130px]")}>
              {t("time")}
              <input type="time" value={schedule.time} onChange={(event) => change({ time: event.target.value })} className={cn(qbInputClass, "font-normal")} />
            </label>
            <div className="flex min-w-0 flex-col gap-1.5">
              <span id="class-days" className="text-sm font-semibold">
                {t("days")}
              </span>
              <div role="group" aria-labelledby="class-days" className="flex flex-wrap gap-1.5">
                {weekDays.map((day) => (
                  <QbChip key={day} pressed={schedule.days.includes(day)} onClick={() => toggle(day)}>
                    {t(`weekDays.${day}`)}
                  </QbChip>
                ))}
              </div>
            </div>
          </>
        )}
      </div>
      {layout === 3 && problem ? (
        <div className="flex flex-wrap items-center gap-3">
          <p className="min-w-0 flex-[1_1_240px] text-sm font-medium text-destructive">{t(`schedule.${problem}`)}</p>
          <button type="button" onClick={() => change({ startsOn: "", time: "", days: [] })} className={outlineButton}>
            {t("schedule.clear")}
          </button>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">{t(`layoutHints.${layout}`)}</p>
      )}
    </StaffCard>
  );
}

function SubjectBar({ subject, onChoose, qbClasses }: { subject: SubjectForm | undefined; onChoose: (key: string) => void; qbClasses: QbClass[] | null }) {
  const t = useTranslations("CourseAdmin.syllabus");
  const locale = useLocale() as Locale;
  const { saver, state, can } = useEditor();
  const { outline, outlineForm } = state;
  const { subjects } = outlineForm;
  const [removal, setRemoval] = useState<Removal | null>(null);

  const offered = qbClasses?.find(({ id }) => id === outline.qbClassId)?.subjects ?? [];
  const nameOf = ({ id, subjectId }: SubjectForm) => {
    const name = outline.subjects.find((one) => one.id === id || one.subjectId === subjectId)?.name ?? offered.find((one) => one.id === subjectId)?.name;
    return name ? localize(name, locale) : t("unknownSubject");
  };
  const free = offered.filter(({ id, archived }) => !archived && !subjects.some(({ subjectId }) => subjectId === id));
  const index = subjects.findIndex(({ key }) => key === subject?.key);
  const shift = (step: -1 | 1) =>
    subject && saver.editOutline((form) => ({ ...form, subjects: moved(form.subjects, subject.key, index + step) }));
  const add = (subjectId: string) => {
    const added = newSubject(subjectId);
    saver.editOutline((form) => ({ ...form, subjects: [...form.subjects, added] }));
    onChoose(added.key);
  };
  const iconButton = cn("grid size-11 shrink-0 place-items-center clay-soft rounded-full bg-card hover:text-primary dark:bg-muted disabled:cursor-not-allowed disabled:opacity-40", focusRing);

  return (
    <div className="flex flex-wrap items-center gap-2.5">
      {subjects.length > 0 && (
        <div role="group" aria-label={t("subjects")} className="flex min-w-0 flex-wrap gap-2">
          {subjects.map((one) => (
            <QbChip key={one.key} pressed={one.key === subject?.key} onClick={() => onChoose(one.key)}>
              {nameOf(one)}
            </QbChip>
          ))}
        </div>
      )}
      {can.manage && (
        <>
          <Popover.Root>
            <Popover.Trigger className={outlineButton}>
              <PlusIcon aria-hidden="true" className="size-[18px]" />
              {t("addSubject")}
            </Popover.Trigger>
            <Popover.Portal>
              <Popover.Content
                align="start"
                sideOffset={6}
                collisionPadding={16}
                aria-label={t("addSubject")}
                className="z-40 flex max-h-(--radix-popover-content-available-height) w-[300px] flex-col overflow-y-auto clay-dialog rounded-[22px] bg-popover p-2 text-popover-foreground outline-none"
              >
                {free.map(({ id, name }) => (
                  <Popover.Close key={id} onClick={() => add(id)} className={cn("min-h-11 rounded-lg px-3 text-left text-[15px] hover:bg-muted", focusRing)}>
                    {localize(name, locale)}
                  </Popover.Close>
                ))}
                {free.length === 0 && (
                  <p className="px-3 py-2 text-[15px] text-muted-foreground">{t(!qbClasses ? "subjectsFailed" : "noFreeSubjects")}</p>
                )}
              </Popover.Content>
            </Popover.Portal>
          </Popover.Root>
          {subject && (
            <div className="flex gap-2 md:ml-auto">
              {subjects.length > 1 && (
                <>
                  <button type="button" disabled={index === 0} onClick={() => shift(-1)} aria-label={t("subjectBefore", { name: nameOf(subject) })} className={iconButton}>
                    <ArrowLeftIcon aria-hidden="true" className="size-[18px]" />
                  </button>
                  <button type="button" disabled={index === subjects.length - 1} onClick={() => shift(1)} aria-label={t("subjectAfter", { name: nameOf(subject) })} className={iconButton}>
                    <ArrowRightIcon aria-hidden="true" className="size-[18px]" />
                  </button>
                </>
              )}
              {can.remove && (
                <button
                  type="button"
                  onClick={() =>
                    setRemoval({ part: "subjects", key: subject.key, name: nameOf(subject), lectures: subject.chapters.flatMap(({ lectures }) => lectures).length, isStored: true })
                  }
                  aria-label={t("removeSubject", { name: nameOf(subject) })}
                  className={iconButton}
                >
                  <Trash2Icon aria-hidden="true" className="size-[18px]" />
                </button>
              )}
            </div>
          )}
        </>
      )}
      {removal && <RemoveDialog removal={removal} onClose={() => setRemoval(null)} />}
    </div>
  );
}

/** একসাথে অনেক অধ্যায়, এক লাইনে একটা নাম */
function AddChapters({ subject }: { subject: SubjectForm }) {
  const t = useTranslations("CourseAdmin.syllabus");
  const { saver } = useEditor();
  const [text, setText] = useState("");
  const [added, setAdded] = useState(0);
  const names = text.split("\n").map(cleaned).filter(Boolean);
  const error = names.some((name) => name.length > outlineLimits.title)
    ? t("chapterTooLong")
    : names.length + subject.chapters.length > outlineLimits.chapters
      ? t("tooManyChapters")
      : null;
  const add = () => {
    saver.editOutline((form) => withNewChapters(form, subject.key, names.map(newChapter)));
    setAdded(names.length);
    setText("");
  };
  return (
    <StaffCard>
      <StaffTextArea
        label={t("moreChapters")}
        value={text}
        onChange={(next) => {
          setText(next);
          setAdded(0);
        }}
        hint={t("moreChaptersHint")}
        error={error}
        rows={3}
      />
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" disabled={names.length === 0 || error !== null} onClick={add} className={filledButton}>
          {t("add")}
        </button>
        <p role="status" className="flex items-center gap-1.5 text-[15px] empty:hidden">
          {added > 0 && (
            <>
              <CheckIcon aria-hidden="true" className="size-[18px] text-success" />
              {t("chaptersAdded", { count: added })}
            </>
          )}
        </p>
      </div>
    </StaffCard>
  );
}
