"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { showQbToast } from "@/components/question-bank/qb-toast";
import { RemoveButton } from "@/components/staff/removable";
import { SortGroup, SortHandle, sortItem, useSortClass } from "@/components/staff/sort";
import { StaffCard } from "@/components/staff/staff-card";
import { StaffConfirm } from "@/components/staff/staff-confirm";
import { useOrder } from "@/components/staff/use-order";
import type { Locale } from "@/i18n/config";
import type { MentorSubject } from "@/lib/api/staff-types";
import { localize } from "@/lib/localized";
import { orderSubjects, removeSubject } from "@/lib/site-editor/mentor-subjects";
import { cn } from "@/lib/utils";
import { NewSubject } from "./new-subject";

// মেন্টরের বিষয়: ক্রম, নতুন, আর কারো না থাকলে মোছা। প্রতিটা বদল সাথে সাথে বসে।
export function SubjectList({ subjects, onSubjects }: { subjects: MentorSubject[]; onSubjects: (subjects: MentorSubject[]) => void }) {
  const t = useTranslations("MentorAdmin.subjects");
  const tm = useTranslations("MentorAdmin");
  const ta = useTranslations("Admin");
  const locale = useLocale() as Locale;
  const [removing, setRemoving] = useState<MentorSubject | null>(null);
  const { sorted, move, step, hasFailed } = useOrder(subjects, async (ids) => {
    const result = await orderSubjects(ids);
    if (result.ok) onSubjects(result.subjects);
    return result.ok;
  });

  return (
    <StaffCard title={t("title")} hint={t("hint")}>
      {sorted.length === 0 && <p className="text-[15px] text-muted-foreground">{t("none")}</p>}
      <SortGroup
        kind="mentorSubject"
        onMove={(id, { index }) => move(id, index)}
        onStep={(id, by) => {
          const place = step(id, by);
          return place === null ? null : tm("moved", { place, total: sorted.length });
        }}
      >
        <ul className="divide-y empty:hidden">
          {sorted.map((subject) => (
            <SubjectRow key={subject.id} subject={subject} sortable={sorted.length > 1} onRemove={() => setRemoving(subject)} />
          ))}
        </ul>
      </SortGroup>
      {hasFailed && (
        <p role="alert" className="text-[15px] font-medium text-destructive">
          {tm("orderFailed")}
        </p>
      )}
      <NewSubject subjects={subjects} onAdded={onSubjects} />
      {removing && (
        <StaffConfirm
          title={t("removeAsk", { name: localize(removing.name, locale) })}
          confirmLabel={t("removeConfirm")}
          cancelLabel={ta("cancel")}
          onConfirm={async () => {
            const result = await removeSubject(removing.id);
            if (!result.ok) return t(`problems.${result.problem}`);
            onSubjects(result.subjects);
            showQbToast(t("removed"));
            return null;
          }}
          onClose={() => setRemoving(null)}
        >
          <p>{t("removeText")}</p>
        </StaffConfirm>
      )}
    </StaffCard>
  );
}

function SubjectRow({ subject, sortable, onRemove }: { subject: MentorSubject; sortable: boolean; onRemove: () => void }) {
  const t = useTranslations("MentorAdmin.subjects");
  const locale = useLocale() as Locale;
  const sortClass = useSortClass("mentorSubject", subject.id);
  const name = localize(subject.name, locale);
  return (
    <li {...sortItem("mentorSubject", "subjects", subject.id)} className={cn("flex min-h-14 items-center gap-2 bg-card py-1.5 text-[15px]", sortClass)}>
      {sortable && <SortHandle kind="mentorSubject" itemKey={subject.id} label={t("handle", { name })} />}
      <span className="min-w-0 flex-1 break-words">
        <b className="font-semibold">{name}</b>
        <span className="block text-sm text-muted-foreground">{t("count", { count: subject.mentors })}</span>
      </span>
      {subject.mentors === 0 && <RemoveButton label={t("remove", { name })} onClick={onRemove} />}
    </li>
  );
}
