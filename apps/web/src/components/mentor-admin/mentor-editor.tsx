"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeftIcon, ExternalLinkIcon } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { focusRing } from "@/components/common/buttons";
import { QbSelect, QbTick } from "@/components/qb-papers/qb-paper-fields";
import { DraftButtons, DraftSync, useDraft } from "@/components/staff/draft-status";
import { ImageBox } from "@/components/staff/image-box";
import { LeaveGuard } from "@/components/staff/leave-guard";
import { StaffBadge } from "@/components/staff/staff-badge";
import { StaffCard } from "@/components/staff/staff-card";
import { StaffTextField } from "@/components/staff/staff-field";
import { useImageUpload } from "@/components/staff/use-image-upload";
import { useEnglish, WordsField } from "@/components/staff/words-field";
import { routes } from "@/config/site";
import type { Locale } from "@/i18n/config";
import type { MentorAccount, MentorDetails, MentorSubject } from "@/lib/api/staff-types";
import { localize } from "@/lib/localized";
import { isHeld } from "@/lib/site-editor/field-problems";
import { finishMentor, mentorSaver, readMentor } from "@/lib/site-editor/mentor-form";
import { cn } from "@/lib/utils";
import { SubjectField } from "./subject-field";

// G-24 একজন মেন্টর (AS-B18)। লেখা নিজে জমা হয়, "সাইটে দিন" চাপলে সাইটে যায়।
export function MentorEditor({
  mentor,
  subjects: firstSubjects,
  accounts,
  thisYear,
}: {
  mentor: MentorDetails;
  subjects: MentorSubject[];
  /** অন্য মেন্টরের account বাদে; আনা না গেলে null */
  accounts: MentorAccount[] | null;
  thisYear: number;
}) {
  const t = useTranslations("MentorAdmin");
  const ta = useTranslations("Admin");
  const tc = useTranslations("CourseAdmin");
  const locale = useLocale() as Locale;
  const [saver] = useState(() => mentorSaver(mentor, thisYear));
  useEffect(() => saver.start(), [saver]);
  const { form, onSite = false, sync } = useDraft(saver);
  const [subjects, setSubjects] = useState(firstSubjects);
  const image = useImageUpload({
    purpose: "mentorPhoto",
    currentId: () => saver.getState().form.photo?.id ?? null,
    setImage: (photo) => saver.edit({ photo }),
  });
  const { english, button: englishButton } = useEnglish([form.name, form.university, form.bio, form.education, form.experience]);
  const { problems } = readMentor(form, thisYear);
  const held = isHeld(problems);
  const errorOf = (field: string) => (problems[field] ? ta(`problems.${problems[field]}`) : null);
  const words = (field: "name" | "university" | "bio" | "education" | "experience") => ({
    label: t(field),
    value: form[field],
    onChange: (value: { bn: string; en: string }) => saver.edit({ [field]: value }),
    english,
    error: errorOf(field),
  });
  const text = (field: "since" | "video" | "facebook" | "youtube") => ({
    label: t(field),
    value: form[field],
    onChange: (value: string) => saver.edit({ [field]: value }),
    error: errorOf(field),
  });

  return (
    <div className="flex flex-col gap-4 lg:gap-5">
      <Link href={routes.staffMentors} className={cn("inline-flex min-h-11 items-center gap-1.5 self-start text-[15px] hover:text-primary", focusRing)}>
        <ArrowLeftIcon aria-hidden="true" className="size-[18px]" />
        {t("back")}
      </Link>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="min-w-0 text-[22px] leading-snug font-bold break-words lg:text-[30px]">{localize(form.name, locale) || t("noName")}</h1>
        <StaffBadge on={onSite}>{t(onSite ? "shown" : "hidden")}</StaffBadge>
        {onSite && (
          <a
            href={routes.mentorDetail(mentor.slug)}
            target="_blank"
            className={cn("inline-flex min-h-11 items-center gap-1.5 text-[15px] underline underline-offset-4 hover:text-primary", focusRing)}
          >
            {t("seeOnSite")}
            <ExternalLinkIcon aria-hidden="true" className="size-4" />
            <span className="sr-only">{t("newTab")}</span>
          </a>
        )}
        <DraftButtons
          saver={saver}
          problem={Object.keys(problems).length > 0 ? tc("applyFirst") : null}
          finish={(what) => finishMentor(saver, mentor.id, what)}
          className="md:ml-auto md:justify-end"
        />
      </div>
      <DraftSync saver={saver} isHeld={held} />

      <StaffCard title={t("about")}>
        <div className="flex flex-col gap-1.5">
          <ImageBox image={image} url={form.photo?.url ?? null} title={t("photo")} hint={t("photoHint")} square />
          {problems.photo && <p className="text-sm font-medium text-destructive">{errorOf("photo")}</p>}
        </div>
        <WordsField {...words("name")} />
        <WordsField {...words("university")} />
        <div className="grid items-start gap-3.5 md:grid-cols-2">
          <SubjectField subjects={subjects} value={form.subjectId} onChange={(subjectId) => saver.edit({ subjectId })} onSubjects={setSubjects} />
          <StaffTextField {...text("since")} hint={t("sinceHint")} inputMode="numeric" />
        </div>
        <WordsField {...words("bio")} rows={5} />
        <div className="grid items-start gap-3.5 md:grid-cols-2">
          <StaffTextField {...text("video")} placeholder={t("videoPlaceholder")} hint={t("videoHint")} inputMode="url" />
          <StaffTextField {...text("facebook")} hint={t("linkHint")} inputMode="url" />
          <StaffTextField {...text("youtube")} hint={t("linkHint")} inputMode="url" />
        </div>
        {englishButton}
      </StaffCard>

      <StaffCard title={t("background")}>
        <WordsField {...words("education")} rows={4} hint={t("linesHint")} englishHint={t("linesEnHint")} />
        <WordsField {...words("experience")} rows={4} hint={t("linesHint")} englishHint={t("linesEnHint")} />
      </StaffCard>

      <StaffCard title={t("onSite")}>
        <QbTick checked={!form.isHidden} onChange={(shown) => saver.edit({ isHidden: !shown })}>
          {t("show")}
        </QbTick>
        <AccountField accounts={accounts} value={form.teacherUserId} onChange={(teacherUserId) => saver.edit({ teacherUserId })} />
      </StaffCard>
      <LeaveGuard isStuck={saver.isUnsaved() && (held || sync !== "idle")}>{ta("leaveText")}</LeaveGuard>
    </div>
  );
}

function AccountField({
  accounts,
  value,
  onChange,
}: {
  accounts: MentorAccount[] | null;
  value: string | null;
  onChange: (id: string | null) => void;
}) {
  const t = useTranslations("MentorAdmin");
  if (!accounts) return <p className="text-[15px] text-muted-foreground">{t("accountsFailed")}</p>;
  const options = [
    { value: "", label: t("noAccount") },
    ...(value && !accounts.some(({ id }) => id === value) ? [{ value, label: t("oldAccount") }] : []),
    ...accounts.map(({ id, name }) => ({ value: id, label: name || t("noName") })),
  ];
  return (
    <div className="flex flex-col gap-1.5">
      <QbSelect label={t("account")} value={value ?? ""} onChange={(id) => onChange(id || null)} options={options} className="max-w-[420px]" />
      <p className="text-sm text-muted-foreground">{t("accountHint")}</p>
    </div>
  );
}
