"use client";

import { type CSSProperties, useState, useTransition } from "react";
import { ChevronRightIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { focusRing, outlineButton } from "@/components/common/buttons";
import { StaffRows } from "@/components/staff/staff-rows";
import { routes } from "@/config/site";
import type { CourseQuery } from "@/lib/api/staff";
import { cn } from "@/lib/utils";
import { loadMoreCourses } from "./course-list-actions";
import type { CourseRow } from "./course-rows";
import { CourseStatusBadge } from "./course-status-badge";

/** G-22-এর তালিকা, একবারে ৬০টা আসে। `isOwn`: Teacher-এর নিজের কোর্স, তাঁর কলাম আলাদা (ST-B19)। */
export function CourseTable({
  query,
  first,
  more: firstMore,
  isOwn,
}: {
  query: CourseQuery;
  first: CourseRow[];
  more: boolean;
  isOwn: boolean;
}) {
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

  return (
    <div className="flex flex-col items-start gap-4">
      {isOwn ? <OwnCourses rows={rows} /> : <AllCourses rows={rows} />}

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

function OwnCourses({ rows }: { rows: CourseRow[] }) {
  const t = useTranslations("CourseAdmin");
  return (
    <StaffRows
      label={t("tableLabel")}
      grid="[--columns:minmax(0,7fr)_repeat(5,minmax(0,3fr))_minmax(0,4fr)_24px]"
      rows={rows.map(({ id, title, grade, status, statusLabel, own }) => ({
        id,
        href: routes.staffCourse(id),
        cells: [
          { name: t("colCourse"), value: <b className="list-name">{title}</b> },
          { name: t("grade"), value: grade },
          { name: t("colPaid"), value: own.paid ?? t("noPrice"), needsName: own.paid === null },
          { name: t("colKind"), value: own.kind },
          { name: t("colPrice"), value: own.price, needsName: true },
          { name: t("statusLabel"), value: <CourseStatusBadge status={status} label={statusLabel} /> },
          { name: t("colPublished"), value: own.published, needsName: true },
        ],
      }))}
    />
  );
}

/** Tablet থেকে table, mobile-এ একটার নিচে একটা */
function AllCourses({ rows }: { rows: CourseRow[] }) {
  const t = useTranslations("CourseAdmin");
  const router = useRouter();
  const cell = "border-b px-3.5 py-2 group-last:border-b-0";
  const link = cn("list-name inline-flex min-h-11 items-center font-semibold", focusRing);
  return (
    <>
      <table aria-label={t("tableLabel")} className="hidden w-full border-separate border-spacing-0 overflow-clip clay border bg-card text-[15px] md:table">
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
          {rows.map((row, index) => (
            // পুরো সারিই চাপা যায়; keyboard আর নতুন tab-এর জন্য নামটা link
            <tr
              key={row.id}
              className="group list-row cursor-pointer"
              style={{ "--i": index } as CSSProperties}
              onClick={(event) => {
                if (event.target instanceof Element && event.target.closest("a")) return;
                if (window.getSelection()?.toString()) return;
                router.push(routes.staffCourse(row.id));
              }}
            >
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
              <td className={cell}>
                <span className="flex items-center justify-between gap-2">
                  {row.changed}
                  <ChevronRightIcon aria-hidden="true" className="list-go size-5 shrink-0 text-muted-foreground" />
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <ul aria-label={t("tableLabel")} className="flex w-full flex-col gap-3 md:hidden">
        {rows.map((row, index) => (
          <li
            key={row.id}
            className="list-row relative flex flex-col gap-1 clay border bg-card px-4 py-2.5"
            style={{ "--i": index } as CSSProperties}
          >
            <span className="flex items-center justify-between gap-3">
              <Link href={routes.staffCourse(row.id)} className={cn(link, "min-w-0 after:absolute after:inset-0 after:rounded-3xl")}>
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
    </>
  );
}
