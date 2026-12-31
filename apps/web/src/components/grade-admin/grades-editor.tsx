"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { GraduationCapIcon } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { focusRing } from "@/components/common/buttons";
import { EmptyNote } from "@/components/common/empty-state";
import { GradeCardFace, gradeCardFrame, gradeTint } from "@/components/home/grade-card";
import { QbTick } from "@/components/qb-papers/qb-paper-fields";
import { DraftButtons, DraftSync, useDraft } from "@/components/staff/draft-status";
import { ImageBox } from "@/components/staff/image-box";
import { StaffCard } from "@/components/staff/staff-card";
import { StaffTextField } from "@/components/staff/staff-field";
import { useImageUpload } from "@/components/staff/use-image-upload";
import type { Locale } from "@/i18n/config";
import type { QbClass, StaffGrade, SubjectUsage } from "@/lib/api/staff-types";
import { tooLong } from "@/lib/course-editor/text";
import { localize } from "@/lib/localized";
import { cn } from "@/lib/utils";
import { finishGrade, gradeLimits, type GradeSaver, gradeSaver } from "./grade-saver";
import { InstitutionSelect } from "./institution-select";
import { NewGradeButton } from "./new-grade-dialog";
import { SubjectsCard } from "./subjects-card";

type Item = { id: string; qbClassId: string; saver: GradeSaver };
const itemOf = (grade: StaffGrade): Item => ({ id: grade.id, qbClassId: grade.qbClassId, saver: gradeSaver(grade) });

export type GradesEditorProps = {
  grades: StaffGrade[];
  classes: QbClass[];
  /** না এলে null; তখন শুধু কোর্সের সংখ্যাটা থাকে না */
  usage: SubjectUsage | null;
  /** `qb.topics`: বিষয় বদলানো আর নতুন শ্রেণি */
  canEditSubjects: boolean;
};

// G-08 শ্রেণি ও বিষয় (AS-B17)। শ্রেণির লেখা জমা থাকে "সাইটে দিন" পর্যন্ত; বিষয়ের তালিকা প্রশ্নব্যাংকেরও, তাই সাথে সাথে বদলায়।
export function GradesEditor({ grades, classes: firstClasses, usage, canEditSubjects }: GradesEditorProps) {
  const t = useTranslations("GradeAdmin");
  // প্রতিটা শ্রেণির লেখা আলাদা জমা হয়, তাই অন্য শ্রেণিতে গেলেও কিছু হারায় না
  const [items, setItems] = useState(() => grades.map(itemOf));
  const [classes, setClasses] = useState(firstClasses);
  const [chosen, setChosen] = useState<string | null>(null);
  const item = items.find(({ id }) => id === chosen) ?? items[0];
  const qbClass = classes.find(({ id }) => id === item?.qbClassId);

  useEffect(() => {
    const stops = items.map(({ saver }) => saver.start());
    return () => stops.forEach((stop) => stop());
  }, [items]);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[22px] font-bold lg:text-[30px]">{t("title")}</h1>
        {canEditSubjects && (
          <NewGradeButton
            usedClasses={items.map(({ qbClassId }) => qbClassId)}
            onClasses={setClasses}
            onAdded={(all) => {
              const added = all.filter(({ id }) => !items.some((one) => one.id === id));
              setItems([...items, ...added.map(itemOf)]);
              setChosen(added.at(-1)?.id ?? null);
            }}
          />
        )}
      </div>
      {!item ? (
        <EmptyNote>{t("empty")}</EmptyNote>
      ) : (
        <div className="grid items-start gap-5 lg:grid-cols-[260px_minmax(0,1fr)]">
          <ul aria-label={t("list")} className="grid gap-2 md:grid-cols-3 lg:grid-cols-1">
            {items.map((one) => (
              <li key={one.id}>
                <GradeButton saver={one.saver} pressed={one.id === item.id} onClick={() => setChosen(one.id)} />
              </li>
            ))}
          </ul>
          <div className="flex min-w-0 flex-col gap-5">
            <GradeFields key={item.id} id={item.id} saver={item.saver} />
            {qbClass ? (
              <SubjectsCard key={qbClass.id} qbClass={qbClass} usage={usage} canEdit={canEditSubjects} onClasses={setClasses} />
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}

function GradeButton({ saver, pressed, onClick }: { saver: GradeSaver; pressed: boolean; onClick: () => void }) {
  const t = useTranslations("GradeAdmin");
  const locale = useLocale() as Locale;
  const { form, waiting } = useDraft(saver);
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={cn(
        "icon-play flex min-h-[60px] w-full items-center gap-3 rounded-[18px] border-2 px-3.5 py-2 text-left transition-[translate,background-color,border-color] duration-200 motion-safe:hover:translate-x-1",
        pressed ? "border-primary bg-accent" : "border-transparent bg-card shadow-(--clay-shadow-soft) hover:bg-accent dark:bg-muted",
        focusRing,
      )}
    >
      <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center overflow-hidden rounded-lg bg-secondary text-primary">
        {form.icon ? <Image src={form.icon.url} alt="" width={36} height={36} className="size-full object-cover" /> : <GraduationCapIcon className="size-5" />}
      </span>
      <span className="min-w-0">
        <b className="block break-words">{localize(form.name, locale) || t("noName")}</b>
        <span className="block text-sm text-muted-foreground">
          {t(form.isHidden ? "hidden" : "shown")}
          {waiting && ` · ${t("waiting")}`}
        </span>
      </span>
    </button>
  );
}

function GradeFields({ id, saver }: { id: string; saver: GradeSaver }) {
  const t = useTranslations("GradeAdmin");
  const tc = useTranslations("CourseAdmin");
  const locale = useLocale() as Locale;
  const { form } = useDraft(saver);
  const { name, description } = form;
  const image = useImageUpload({
    purpose: "gradeIcon",
    currentId: () => saver.getState().form.icon?.id ?? null,
    setImage: (icon) => saver.edit({ icon }),
  });
  const isNameLong = tooLong(name, gradeLimits.name);
  const isDescriptionLong = tooLong(description, gradeLimits.description);
  const isHeld = isNameLong || isDescriptionLong;
  const isReady = name.bn.trim() !== "" && description.bn.trim() !== "";
  const problem = isHeld ? tc("applyFirst") : isReady ? null : t("applyNeeds");
  const nameError = isNameLong ? tc("problems.tooLong") : name.bn.trim() ? null : tc("problems.title");
  const descriptionError = isDescriptionLong ? tc("problems.tooLong") : description.bn.trim() ? null : tc("problems.missing");

  return (
    <StaffCard title={t("fields")}>
      <DraftSync saver={saver} isHeld={isHeld} />
      <div className="grid gap-3.5 md:grid-cols-2">
        <StaffTextField label={t("nameBn")} value={name.bn} onChange={(bn) => saver.edit({ name: { ...name, bn } })} error={nameError} lang="bn" />
        <StaffTextField label={t("nameEn")} value={name.en} onChange={(en) => saver.edit({ name: { ...name, en } })} lang="en" />
        <StaffTextField
          label={t("description")}
          value={description.bn}
          onChange={(bn) => saver.edit({ description: { ...description, bn } })}
          hint={t("descriptionHint")}
          error={descriptionError}
          lang="bn"
        />
        <StaffTextField
          label={t("descriptionEn")}
          value={description.en}
          onChange={(en) => saver.edit({ description: { ...description, en } })}
          lang="en"
        />
      </div>
      <div className="flex flex-wrap items-end gap-x-6 gap-y-2">
        <InstitutionSelect value={form.institution} onChange={(institution) => saver.edit({ institution })} />
        <QbTick checked={form.hasGroups} onChange={(hasGroups) => saver.edit({ hasGroups })}>
          {t("hasGroups")}
        </QbTick>
        <QbTick checked={!form.isHidden} onChange={(on) => saver.edit({ isHidden: !on })}>
          {t("show")}
        </QbTick>
      </div>
      <p className="text-sm text-muted-foreground">{t("showHint")}</p>
      <ImageBox image={image} url={form.icon?.url ?? null} title={t("icon")} hint={t("iconHint")} square />
      <div className="flex flex-col gap-2">
        <h3 className="text-sm font-semibold">{t("preview")}</h3>
        <div className={cn(gradeCardFrame, gradeTint(0), "max-w-[420px]")}>
          <GradeCardFace
            grade={{ name: localize(name, locale), description: localize(description, locale), iconUrl: form.icon?.url ?? null }}
          />
        </div>
      </div>
      <DraftButtons saver={saver} problem={problem} finish={(what) => finishGrade(saver, id, what)} className="border-t pt-4" />
    </StaffCard>
  );
}
