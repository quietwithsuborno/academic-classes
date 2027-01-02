"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { outlineButton } from "@/components/common/buttons";
import { StaffBadge } from "@/components/staff/staff-badge";
import { StaffRows } from "@/components/staff/staff-rows";
import { routes } from "@/config/site";
import type { StudentFilter } from "@/lib/student-search";
import { moreStudents } from "./student-actions";
import type { StudentRow } from "./student-rows";

/** G-31-এর তালিকা (SU-B04, B05): যে শেষে login করেছে সে উপরে, একবারে ৫০ জন; সারি চাপলে তার page */
export function StudentList({ filter, first }: { filter: StudentFilter; first: { rows: StudentRow[]; next: string | null } }) {
  const t = useTranslations("StudentAdmin");
  const [{ rows, next }, setList] = useState(first);
  const [failed, setFailed] = useState(false);
  const [isPending, startTransition] = useTransition();
  const showMore = (after: string) =>
    startTransition(async () => {
      const more = await moreStudents(filter, after).catch(() => null);
      setFailed(!more);
      if (more) setList((now) => ({ rows: [...now.rows, ...more.rows], next: more.next }));
    });
  return (
    <>
      <StaffRows
        label={t("list")}
        grid="[--columns:minmax(0,8fr)_minmax(0,10fr)_minmax(0,5fr)_minmax(0,8fr)_minmax(0,11fr)_minmax(0,8fr)_20px]"
        rows={rows.map(({ id, name, email, isClosed, grade, enrolled, courses, lastLogin }) => ({
          id,
          href: routes.staffStudent(id),
          cells: [
            {
              name: t("col.name"),
              value: (
                <span className="inline-flex max-w-full flex-wrap items-center gap-2">
                  <b className="list-name">{name}</b>
                  {isClosed && <StaffBadge on={false}>{t("closed")}</StaffBadge>}
                </span>
              ),
            },
            { name: t("col.gmail"), value: email },
            { name: t("col.grade"), value: grade ?? <span className="text-sm text-muted-foreground">{t("noGrade")}</span> },
            { name: t("col.count"), value: enrolled },
            {
              name: t("col.courses"),
              value: courses.map((course, index) => (
                <span key={index} className="block">
                  {course}
                </span>
              )),
              isHidden: courses.length === 0,
            },
            { name: t("col.lastLogin"), value: lastLogin, needsName: true },
          ],
        }))}
      />
      {failed && (
        <p role="alert" className="text-sm font-medium text-destructive">
          {t("moreFailed")}
        </p>
      )}
      {next && (
        <button type="button" disabled={isPending} onClick={() => showMore(next)} className={outlineButton}>
          {t("more")}
        </button>
      )}
    </>
  );
}
