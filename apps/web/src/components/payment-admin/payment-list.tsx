"use client";

import type { CSSProperties, ReactNode } from "react";
import { ChevronDownIcon } from "lucide-react";
import { focusRing } from "@/components/common/buttons";
import { cn } from "@/lib/utils";

export type ListRow = { id: string; cells: ReactNode[]; details: ReactNode };

/**
 * G-26 আর G-27-এর তালিকা (AP-B02): সারির যেকোনো জায়গায় চাপলে নিচে খোলে, একবারে একটাই। তালিকার নিজের চওড়া ৭৬০px-এর
 * কম হলে (menu পাশে থাকলেও) কলামগুলো একটার নিচে একটা।
 */
export function PaymentRows({
  label,
  columns,
  grid,
  rows,
  openId,
  onOpen,
}: {
  label: string;
  columns: string[];
  /** চওড়া তালিকার কলামের মাপ (Tailwind class) */
  grid: string;
  rows: ListRow[];
  openId: string | null;
  onOpen: (id: string | null) => void;
}) {
  const wide = cn("@min-[760px]:grid-cols-(--columns) @min-[760px]:items-center", grid);
  return (
    <div className="@container w-full overflow-clip clay border bg-card">
      <div aria-hidden="true" className={cn("hidden gap-x-4 bg-muted px-4 py-2.5 text-sm font-semibold text-muted-foreground @min-[760px]:grid", wide)}>
        {columns.map((column) => (
          <span key={column}>{column}</span>
        ))}
        <span />
      </div>
      <ul aria-label={label}>
        {rows.map(({ id, cells, details }, index) => {
          const isOpen = id === openId;
          return (
            <li
              key={id}
              data-open={isOpen || undefined}
              className="list-row border-t first:border-t-0 @min-[760px]:first:border-t"
              style={{ "--i": index } as CSSProperties}
            >
              <button
                type="button"
                id={`payment-${id}`}
                aria-expanded={isOpen}
                aria-controls={isOpen ? `payment-${id}-details` : undefined}
                onClick={() => onOpen(isOpen ? null : id)}
                className={cn(
                  "grid min-h-16 w-full grid-cols-[minmax(0,1fr)_24px] gap-x-4 gap-y-1 px-4 py-3 text-left text-[15px] leading-normal",
                  wide,
                  focusRing,
                  "focus-visible:-outline-offset-2",
                )}
              >
                {cells.map((cell, index) => (
                  <span key={columns[index]} className="col-start-1 min-w-0 wrap-anywhere @min-[760px]:col-start-auto">
                    {cell}
                  </span>
                ))}
                <ChevronDownIcon
                  aria-hidden="true"
                  className={cn(
                    "col-start-2 row-start-1 size-6 transition-transform motion-reduce:transition-none @min-[760px]:col-start-auto @min-[760px]:row-start-auto",
                    isOpen && "rotate-180",
                  )}
                />
              </button>
              {isOpen && (
                <div id={`payment-${id}-details`} role="region" aria-labelledby={`payment-${id}`} className="unfold border-t bg-muted/40 px-4 pt-5 pb-6">
                  {details}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** সারির প্রথম ঘর: কে, আর কোন অর্ডার */
export function Buyer({ name, orderNumber }: { name: string; orderNumber: string }) {
  return (
    <>
      <b className="font-bold">{name}</b>
      <br />
      <span className="text-sm text-muted-foreground">{orderNumber}</span>
    </>
  );
}

/** নাম আর মান, দুই কলামে */
export function Facts({ facts }: { facts: [name: string, value: string][] }) {
  return (
    <dl className="grid grid-cols-[minmax(110px,max-content)_minmax(0,1fr)] content-start gap-x-4.5 gap-y-2 text-[15px]">
      {facts.map(([name, value]) => (
        <div key={name} className="contents">
          <dt className="text-muted-foreground">{name}</dt>
          <dd className="font-semibold wrap-anywhere">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
