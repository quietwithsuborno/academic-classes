"use client";

import { useState } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { focusRing } from "@/components/common/buttons";
import { EmptyNote } from "@/components/common/empty-state";
import { PersonPhoto } from "@/components/course-admin/person-picker";
import { SortGroup, SortHandle, sortItem, useSortClass } from "@/components/staff/sort";
import { StaffBadge } from "@/components/staff/staff-badge";
import { useOrder } from "@/components/staff/use-order";
import { routes } from "@/config/site";
import type { Locale } from "@/i18n/config";
import { api } from "@/lib/api/client";
import { answerTime, ask } from "@/lib/api/staff-call";
import type { MentorSubject, StaffMentor } from "@/lib/api/staff-types";
import { localize } from "@/lib/localized";
import { cn } from "@/lib/utils";
import { NewMentorButton } from "./new-mentor-dialog";
import { SubjectList } from "./subject-list";

const columns = "md:grid md:grid-cols-[40px_minmax(0,5fr)_minmax(0,3fr)_120px] md:items-center md:gap-3";

// G-24 মেন্টরের তালিকা (AS-B18)। ক্রম সাথে সাথে জমা হয় আর সাইটেও সেটাই।
export function MentorList({ mentors: first, subjects: firstSubjects }: { mentors: StaffMentor[]; subjects: MentorSubject[] }) {
  const t = useTranslations("MentorAdmin");
  const [mentors, setMentors] = useState(first);
  const [subjects, setSubjects] = useState(firstSubjects);
  const { sorted, move, step, hasFailed } = useOrder(mentors, async (ids) => {
    const answer = await ask(api.PUT("/api/v1/staff/mentors/order", { body: { ids }, signal: answerTime() }));
    if (answer.ok) setMentors(answer.data.mentors);
    return answer.ok;
  });

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-bold lg:text-[30px]">{t("title")}</h1>
          {sorted.length > 1 && <p className="text-[15px] text-muted-foreground">{t("orderHint")}</p>}
        </div>
        <NewMentorButton subjects={subjects} onSubjects={setSubjects} />
      </div>
      {sorted.length === 0 ? (
        <EmptyNote>{t("empty")}</EmptyNote>
      ) : (
        <div className="overflow-clip rounded-[10px] border bg-card">
          <div aria-hidden="true" className={cn("hidden border-b bg-muted px-2.5 py-2.5 text-sm font-semibold text-muted-foreground", columns)}>
            <span />
            <span>{t("colName")}</span>
            <span>{t("colSubject")}</span>
            <span>{t("colSite")}</span>
          </div>
          <SortGroup
            kind="mentor"
            onMove={(id, { index }) => move(id, index)}
            onStep={(id, by) => {
              const place = step(id, by);
              return place === null ? null : t("moved", { place, total: sorted.length });
            }}
          >
            <ul aria-label={t("list")} className="divide-y">
              {sorted.map((mentor) => (
                <MentorRow key={mentor.id} mentor={mentor} sortable={sorted.length > 1} />
              ))}
            </ul>
          </SortGroup>
        </div>
      )}
      {hasFailed && (
        <p role="alert" className="text-[15px] font-medium text-destructive">
          {t("orderFailed")}
        </p>
      )}
      <SubjectList subjects={subjects} onSubjects={setSubjects} />
    </div>
  );
}

function MentorRow({ mentor, sortable }: { mentor: StaffMentor; sortable: boolean }) {
  const t = useTranslations("MentorAdmin");
  const locale = useLocale() as Locale;
  const sortClass = useSortClass("mentor", mentor.id);
  const name = localize(mentor.name, locale) || t("noName");
  return (
    <li {...sortItem("mentor", "mentors", mentor.id)} className={cn("flex items-center gap-2 px-2.5 py-2 text-[15px]", columns, sortClass)}>
      {sortable ? <SortHandle kind="mentor" itemKey={mentor.id} label={t("handle", { name })} /> : <span className="hidden md:block" />}
      <span className="flex min-w-0 flex-1 items-center gap-3">
        <PersonPhoto name={name} photoUrl={mentor.photo?.url} />
        <span className="min-w-0">
          <Link
            href={routes.staffMentor(mentor.id)}
            className={cn("inline-flex min-h-11 items-center font-semibold break-words underline underline-offset-4 hover:text-primary", focusRing)}
          >
            {name}
          </Link>
          <span className="block pb-1 text-sm text-muted-foreground md:hidden">{localize(mentor.subject, locale)}</span>
        </span>
      </span>
      <span className="hidden min-w-0 break-words md:block">{localize(mentor.subject, locale)}</span>
      <span>
        <StaffBadge on={!mentor.isHidden}>{t(mentor.isHidden ? "hidden" : "shown")}</StaffBadge>
      </span>
    </li>
  );
}
