import { CrownIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import type { RankingRow } from "./ranking-list";

// সেরা ৩ জনের মঞ্চ (D-239): মাঝে ১ম, বাঁয়ে ২য়, ডানে ৩য়। নম্বর সমান হলে দুজনেরই একই ক্রম লেখা থাকে (LB-B04)। HTML-এর
// ক্রম ১–২–৩, চোখে সাজানো শুধু CSS `order`-এ। ৩ জনের কম হলে দেখানো হয় না।
const places = [
  { order: "order-2", height: "h-20 md:h-24", tone: "bg-primary text-primary-foreground" },
  { order: "order-1", height: "h-14 md:h-16", tone: "bg-secondary text-secondary-foreground" },
  { order: "order-3", height: "h-10 md:h-12", tone: "bg-muted text-foreground" },
];

export function Podium({ rows, label }: { rows: RankingRow[]; label: string }) {
  const top = rows.slice(0, 3);
  if (top.length < 3) return null;
  return (
    <ol aria-label={label} className="mx-auto grid w-full max-w-[560px] grid-cols-3 items-end gap-2 md:gap-3">
      {top.map((row, index) => {
        const place = places[index];
        return (
          <li
            key={row.id}
            className={cn(
              "flex min-w-0 animate-in flex-col items-center gap-1 text-center duration-500 fill-mode-both fade-in slide-in-from-bottom-3 motion-reduce:animate-none",
              place.order
            )}
          >
            {index === 0 && <CrownIcon aria-hidden="true" className="size-6 text-primary" />}
            <span
              aria-hidden="true"
              className={cn(
                "grid place-items-center rounded-full bg-secondary font-bold text-secondary-foreground",
                index === 0 ? "size-14 border-2 border-primary text-xl" : "size-11 text-base"
              )}
            >
              {row.initial}
            </span>
            <span className="line-clamp-2 w-full text-[13px] leading-tight font-semibold md:text-[15px]">{row.name}</span>
            <span className="text-[13px] text-muted-foreground">{row.value}</span>
            <span
              className={cn(
                "mt-0.5 flex w-full items-center justify-center rounded-t-[10px] text-xl font-bold md:text-2xl",
                place.height,
                place.tone
              )}
            >
              {row.rankText}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
