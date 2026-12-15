import Link from "next/link";
import { cn } from "@/lib/utils";

export type TrendPoint = {
  id: string;
  href: string;
  percent: number;
  averagePercent: number;
  /** "১৩ ডিসেম্বর" */
  date: string;
  title: string;
  percentText: string;
  averageText: string;
};

const LINES = [0, 50, 100];

/**
 * নম্বরের গ্রাফ (D-18, D-241): প্রতিটা লাইভ পরীক্ষার %, পুরোনোটা বাঁয়ে। নিজের দাগ pink ও মোটা, সবার গড় ধূসর ও কাটা-কাটা —
 * শুধু রঙে আলাদা না। বিন্দুতে mouse/focus-এ পুরো তথ্য, চাপলে সেই মার্কশিট। Screen reader-এ বিন্দুগুলোই তালিকা।
 * নতুন chart package না (D-39): দাগ SVG-তে, বিন্দু আর লেখা HTML-এ, তাই চওড়া-সরু হলেও লেখা টান খায় না।
 */
export function ScoreTrend({
  points,
  showAverage,
  labels,
}: {
  points: TrendPoint[];
  showAverage: boolean;
  labels: {
    chart: string;
    mine: string;
    average: string;
    /** ০, ৫০ আর ১০০-র লেখা, চালু ভাষার অঙ্কে */
    ticks: [string, string, string];
  };
}) {
  const last = points.length - 1;
  const x = (index: number) => (last === 0 ? 50 : 5 + (index * 90) / last);
  const path = (value: (point: TrendPoint) => number) =>
    points.map((point, index) => `${index === 0 ? "M" : "L"}${x(index)} ${100 - value(point)}`).join(" ");

  return (
    <div className="flex flex-col gap-5">
      <div aria-hidden="true" className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
        <span className="flex items-center gap-2">
          <span className="h-0 w-6 border-t-[3px] border-primary" />
          {labels.mine}
        </span>
        {showAverage && (
          <span className="flex items-center gap-2 text-muted-foreground">
            <span className="h-0 w-6 border-t-2 border-dashed border-muted-foreground" />
            {labels.average}
          </span>
        )}
      </div>
      <div className="flex gap-2">
        <span aria-hidden="true" className="relative h-[200px] w-9 shrink-0 text-xs text-muted-foreground md:h-[240px]">
          {LINES.map((line, index) => (
            <span key={line} className="absolute right-0 translate-y-1/2 tabular-nums" style={{ bottom: `${line}%` }}>
              {labels.ticks[index]}
            </span>
          ))}
        </span>
        <div className="min-w-0 flex-1">
          <div className="relative h-[200px] md:h-[240px]">
            {LINES.map((line) => (
              <span key={line} aria-hidden="true" className="absolute inset-x-0 border-t border-border" style={{ bottom: `${line}%` }} />
            ))}
            <svg aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible">
              {showAverage && (
                <path
                  d={path((point) => point.averagePercent)}
                  fill="none"
                  strokeWidth={2}
                  strokeDasharray="6 5"
                  vectorEffect="non-scaling-stroke"
                  className="stroke-muted-foreground"
                />
              )}
              <path
                d={path((point) => point.percent)}
                fill="none"
                strokeWidth={3}
                strokeLinejoin="round"
                strokeLinecap="round"
                vectorEffect="non-scaling-stroke"
                className="stroke-primary"
              />
            </svg>
            <ol aria-label={labels.chart}>
              {points.map((point, index) => (
                <li key={point.id}>
                  {showAverage && (
                    <span
                      aria-hidden="true"
                      className="absolute size-2 -translate-x-1/2 translate-y-1/2 rounded-full bg-muted-foreground ring-2 ring-card"
                      style={{ left: `${x(index)}%`, bottom: `${point.averagePercent}%` }}
                    />
                  )}
                  <Link
                    href={point.href}
                    aria-label={[
                      point.title,
                      point.date,
                      `${labels.mine} ${point.percentText}`,
                      ...(showAverage ? [`${labels.average} ${point.averageText}`] : []),
                    ].join(", ")}
                    className="group absolute z-10 grid size-11 -translate-x-1/2 translate-y-1/2 place-items-center rounded-full hover:z-20 focus-visible:z-20 focus-visible:outline-2 focus-visible:outline-primary"
                    style={{ left: `${x(index)}%`, bottom: `${point.percent}%` }}
                  >
                    <span className="size-3 rounded-full bg-primary ring-2 ring-card transition-transform group-hover:scale-125 motion-reduce:transition-none" />
                    <span aria-hidden="true" className="absolute bottom-full -mb-3 text-sm font-bold">
                      {point.percentText}
                    </span>
                    <span
                      aria-hidden="true"
                      className={cn(
                        "pointer-events-none absolute top-full flex w-max max-w-[220px] flex-col gap-0.5 rounded-lg border bg-popover px-3 py-2 text-left text-[13px] text-popover-foreground opacity-0 shadow-lg transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100 motion-reduce:transition-none",
                        index === 0 ? "left-0" : index === last ? "right-0" : "left-1/2 -translate-x-1/2"
                      )}
                    >
                      <b>{point.title}</b>
                      <span className="text-muted-foreground">{point.date}</span>
                      <span>
                        {labels.mine}: <b>{point.percentText}</b>
                      </span>
                      {showAverage && (
                        <span>
                          {labels.average}: <b>{point.averageText}</b>
                        </span>
                      )}
                    </span>
                  </Link>
                </li>
              ))}
            </ol>
          </div>
          <div aria-hidden="true" className="relative mt-2.5 h-8 text-center text-xs leading-tight text-muted-foreground">
            {points.map((point, index) => (
              <span key={point.id} className="absolute w-14 -translate-x-1/2" style={{ left: `${x(index)}%` }}>
                {point.date}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
