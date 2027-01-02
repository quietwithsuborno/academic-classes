import type { CSSProperties, ReactNode } from "react";
import { ChevronRightIcon } from "lucide-react";
import Link from "next/link";
import { focusRing } from "@/components/common/buttons";
import { cn } from "@/lib/utils";

export type StaffCell = {
  /** কলামের নাম */
  name: string;
  value: ReactNode;
  /** সরু তালিকায় কলামের নাম নেই; লেখাটা একা বোঝা না গেলে নামটা আগে বসে */
  needsName?: boolean;
  /** বোতাম: নিজেই সব বলে, নাম লাগে না */
  isAction?: boolean;
  /** দুই কলামের মাপে পুরো সারি জুড়ে */
  isWide?: boolean;
  /** এই সারিতে বলার কিছু নেই: সরু তালিকায় ঘরটাই থাকে না, চওড়াটায় ফাঁকা থাকে */
  isHidden?: boolean;
};

/**
 * Admin-এর তালিকা (staff, ইতিহাস, Teacher-এর কোর্স): জায়গা থাকলে table-এর মতো, কম থাকলে দুই কলামে, mobile-এ একটার নিচে একটা। `href` থাকলে পুরো সারি link।
 * `grid`: চওড়া তালিকার কলামের মাপ।
 */
export function StaffRows({ label, grid, rows }: { label: string; grid: string; rows: { id: string; href?: string; cells: StaffCell[] }[] }) {
  const wide = cn("@min-[760px]:grid-cols-(--columns) @min-[760px]:items-center", grid);
  const row = cn("grid min-h-16 grid-cols-[minmax(0,1fr)_24px] items-center gap-x-4 @min-[480px]:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_24px] gap-y-1 px-4 py-3 text-[15px] leading-normal", wide);
  return (
    <div className="@container w-full overflow-clip clay border bg-card">
      <div aria-hidden="true" className={cn("hidden gap-x-4 bg-muted px-4 py-2.5 text-sm font-semibold text-muted-foreground @min-[760px]:grid", wide)}>
        {rows[0]?.cells.map(({ name, isAction }) => (
          <span key={name}>{!isAction && name}</span>
        ))}
      </div>
      <ul aria-label={label}>
        {rows.map(({ id, href, cells }, index) => {
          const content = cells.map(({ name, value, needsName, isAction, isWide, isHidden }) => (
            <span
              key={name}
              className={cn(
                "col-start-1 min-w-0 wrap-anywhere @min-[480px]:even:col-start-2 @min-[760px]:col-start-auto @min-[760px]:even:col-start-auto",
                isHidden && "hidden @min-[760px]:block",
                isWide && "col-span-2 @min-[480px]:col-span-3 @min-[760px]:col-span-1"
              )}
            >
              {!isAction && !isHidden && <span className={cn(needsName ? "text-muted-foreground @min-[760px]:sr-only" : "sr-only")}>{name}: </span>}
              {value}
            </span>
          ));
          return (
            <li key={id} className={cn("border-t first:border-t-0 @min-[760px]:first:border-t", href && "list-row")} style={{ "--i": index } as CSSProperties}>
              {href ? (
                <Link href={href} className={cn(row, focusRing, "focus-visible:-outline-offset-2")}>
                  {content}
                  <ChevronRightIcon
                    aria-hidden="true"
                    className="list-go col-start-2 row-start-1 size-5 text-muted-foreground @min-[480px]:col-start-3 @min-[760px]:col-start-auto @min-[760px]:row-start-auto"
                  />
                </Link>
              ) : (
                <div className={row}>{content}</div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
