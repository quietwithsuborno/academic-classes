"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { focusRing, outlineButton } from "@/components/common/buttons";
import { routes } from "@/config/site";
import type { CourseQuery } from "@/lib/api/staff";
import { cn } from "@/lib/utils";
import { loadMoreCourses } from "./course-list-actions";
import type { CourseRow } from "./course-rows";
import { CourseStatusBadge } from "./course-status-badge";

// G-22-এর তালিকা: tablet থেকে table, mobile-এ একটার নিচে একটা। একবারে ৬০টা আসে।
export function CourseTable({ query, first, more: firstMore }: { query: CourseQuery; first: CourseRow[]; more: boolean }) {
  const t = useTranslations("CourseAdmin");
  const [rows, setRows] = useState(first);
  const [more, setMore] = useState(firstMore);
  const [failed, setFailed] = useState(false);
  const [isPending, startTransition] = useTransition();

  const showMore = () =>
    startTransition(async () => {
      const last = rows.at(-1);
      const next = last && (await loadMoreCourses(query, last.id).catch(() => null));
      setFailed(!next);
      if (!next) return;
      setRows((current) => [...current, ...next.rows]);
      setMore(next.more);
    });

  const cell = "border-b px-3.5 py-2 group-last:border-b-0";
  const link = cn("inline-flex min-h-11 items-center font-semibold underline underline-offset-4 hover:text-primary", focusRing);
  return (
    <div className="flex flex-col items-start gap-4">
      <table aria-label={t("tableLabel")} className="hidden w-full border-separate border-spacing-0 overflow-clip rounded-[10px] border bg-card text-[15px] md:table">
        <thead className="bg-muted text-left text-sm text-muted-foreground">
          <tr>
            {[
              ["colCourse", "w-[40%]"],
              ["grade", "w-[15%]"],
              ["colPrice", "w-[13%]"],
              ["statusLabel", "w-[14%]"],
              ["colChanged", "w-[18%]"],
            ].map(([key, width]) => (
              <th key={key} scope="col" className={cn("border-b px-3.5 py-2.5 font-semibold", width)}>
                {t(key)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id} className="group">
              <th scope="row" className={cn(cell, "text-left")}>
                <Link href={routes.staffCourse(row.id)} className={link}>
                  {row.title}
                </Link>
              </th>
              <td className={cell}>{row.grade}</td>
              <td className={cell}>{row.price}</td>
              <td className={cell}>
                <CourseStatusBadge status={row.status} label={row.statusLabel} />
              </td>
              <td className={cell}>{row.changed}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <ul aria-label={t("tableLabel")} className="flex w-full flex-col gap-3 md:hidden">
        {rows.map((row) => (
          <li key={row.id} className="flex flex-col gap-1 rounded-[10px] border bg-card px-4 py-2.5">
            <span className="flex items-center justify-between gap-3">
              <Link href={routes.staffCourse(row.id)} className={cn(link, "min-w-0")}>
                {row.title}
              </Link>
              <CourseStatusBadge status={row.status} label={row.statusLabel} />
            </span>
            <span className="text-sm text-muted-foreground">
              {row.grade} · {row.price} · {row.changed}
            </span>
          </li>
        ))}
      </ul>

      <p role="status" className="text-sm text-muted-foreground">
        {t(more ? "countMore" : "count", { count: rows.length })}
      </p>
      {failed && (
        <p role="alert" className="text-sm font-medium text-destructive">
          {t("moreFailed")}
        </p>
      )}
      {more && (
        <button type="button" disabled={isPending} onClick={showMore} className={outlineButton}>
          {t("more")}
        </button>
      )}
    </div>
  );
}
