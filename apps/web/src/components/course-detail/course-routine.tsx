"use client";

import { useId, useState } from "react";
import { ChevronDownIcon, DownloadIcon, InfoIcon } from "lucide-react";
import { cn } from "@/lib/utils";

type RoutineDay = {
  key: string;
  /** "আজ · বৃহস্পতিবার, ৩ ডিসেম্বর" */
  heading: string;
  items: {
    id: string;
    /** "সন্ধ্যা ৭:০০" */
    time: string;
    title: string;
    kindLabel: string;
    isExam: boolean;
    isNext: boolean;
    /** "পরের ক্লাস" / "পরের লেকচার"; পরেরটা না হলে null */
    nextBadge: string | null;
  }[];
};

/** রুটিনের সব লেখা server-এ চালু ভাষায় আর আজকের হিসাবে তৈরি (D-32, D-94) */
export type RoutineData = {
  /** "আপডেট: ২ ডিসেম্বর, রাত ৯:৩০"; জানা না থাকলে null */
  updatedText: string | null;
  /** ৭ দিনের মধ্যে বদল হলে নোটিশ, নইলে null */
  notice: string | null;
  pdf: { href: string; label: string; text: string } | null;
  /** আজ আর সামনের দিন, সময়ের ক্রমে */
  upcomingDays: RoutineDay[];
  /** আগের দিন, নতুনটা আগে */
  pastDays: RoutineDay[];
  labels: { showPast: string; hidePast: string; noUpcoming: string };
};

function DayList({ day, past = false }: { day: RoutineDay; past?: boolean }) {
  return (
    <div className="flex flex-col gap-2">
      <h3 className={cn("text-[15px] font-bold", past && "text-muted-foreground")}>{day.heading}</h3>
      <ul className="flex flex-col gap-2">
        {day.items.map((item) => (
          <li
            key={item.id}
            className={cn(
              "flex gap-3 rounded-[10px] p-3",
              item.isNext ? "border-2 border-primary bg-secondary/40" : "border bg-card",
              past && "opacity-70"
            )}
          >
            <span className="w-16 shrink-0 text-sm leading-[1.4] font-bold lg:w-20">{item.time}</span>
            <span className="flex min-w-0 flex-1 flex-col gap-1">
              <span className="text-[15px] leading-[1.4] font-semibold">{item.title}</span>
              <span className="flex flex-wrap items-center gap-1.5">
                <span
                  className={cn(
                    "rounded px-2 py-px text-xs",
                    item.isExam ? "bg-secondary text-secondary-foreground" : "bg-muted text-muted-foreground"
                  )}
                >
                  {item.kindLabel}
                </span>
                {item.nextBadge && (
                  <span className="rounded-full bg-primary px-2 py-px text-xs font-semibold text-primary-foreground">
                    {item.nextBadge}
                  </span>
                )}
              </span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// রুটিন tab-এর ভেতর (C-B16; wireframe 03, 09; রেকর্ডেড course-এ লেকচার প্রকাশের তারিখ, D-95): আপডেটের সময় আর PDF, ৭ দিনের মধ্যে বদল হলে নোটিশ,
// আজ ও সামনের ক্লাস দিন ধরে (প্রথমটায় মোটা pink border + "পরের ক্লাস"), নিচে "আগের ক্লাসগুলো দেখুন"।
// Client শুধু আগের ক্লাস খোলা/বন্ধের জন্য; কোনটা আগের, কোনটা পরের — server-এ হিসাব।
export function CourseRoutineView({ data, heading }: { data: RoutineData; heading: string }) {
  const pastId = useId();
  const [showPast, setShowPast] = useState(false);

  return (
    <>
      <div className="flex items-start justify-between gap-2.5">
        <div>
          <h2 className="text-[22px] font-bold lg:text-[26px]">{heading}</h2>
          {data.updatedText && <p className="mt-0.5 text-[13px] text-muted-foreground">{data.updatedText}</p>}
        </div>
        {data.pdf && (
          <a
            href={data.pdf.href}
            download
            aria-label={data.pdf.label}
            className="flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg border-[1.5px] border-primary px-3 text-sm font-semibold text-primary transition-colors hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <DownloadIcon aria-hidden="true" className="size-[18px]" />
            {data.pdf.text}
          </a>
        )}
      </div>

      {data.notice && (
        <p className="mt-3 flex items-center gap-2 rounded-lg border border-dashed border-primary/60 bg-secondary/50 px-3 py-2 text-[13px] font-semibold">
          <InfoIcon aria-hidden="true" className="size-4 shrink-0 text-primary" />
          {data.notice}
        </p>
      )}

      <div className="mt-3.5 flex flex-col gap-4">
        {data.upcomingDays.length > 0 ? (
          data.upcomingDays.map((day) => <DayList key={day.key} day={day} />)
        ) : (
          <p className="text-sm text-muted-foreground">{data.labels.noUpcoming}</p>
        )}
      </div>

      {data.pastDays.length > 0 && (
        <>
          <button
            type="button"
            aria-expanded={showPast}
            aria-controls={pastId}
            onClick={() => setShowPast((value) => !value)}
            className="mt-3 flex min-h-11 w-full items-center justify-center gap-1.5 rounded-md text-[15px] font-semibold underline-offset-4 hover:text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            {showPast ? data.labels.hidePast : data.labels.showPast}
            <ChevronDownIcon
              aria-hidden="true"
              className={cn("size-4 transition-transform duration-200 motion-reduce:transition-none", showPast && "rotate-180")}
            />
          </button>
          <div id={pastId} hidden={!showPast} className="mt-2 flex flex-col gap-4">
            {data.pastDays.map((day) => (
              <DayList key={day.key} day={day} past />
            ))}
          </div>
        </>
      )}
    </>
  );
}
