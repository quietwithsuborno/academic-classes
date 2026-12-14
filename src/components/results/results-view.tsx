"use client";

import { useState } from "react";
import { CourseSubjectFilter, type FilterCourse, type FilterLabels } from "@/components/portal/course-subject-filter";
import { formatNumber, formatPercent } from "@/lib/format";
import type { Locale } from "@/lib/types";
import { ResultList, type ResultListLabels, type ResultRowData } from "./result-list";
import { ResultSummary } from "./result-summary";

/** একটা রেজাল্টের সারি + filter আর গড়ের হিসাবের জন্য কাঁচা তথ্য */
export type ResultItem = {
  courseSlug: string;
  subjectId: string;
  status: "published" | "reviewing" | "absent";
  /** প্রকাশিত হলে প্রাপ্ত % (গড়ের জন্য); নইলে null */
  percent: number | null;
  row: ResultRowData;
};

export type ResultsLabels = {
  title: string;
  filter: FilterLabels;
  summary: { attempted: string; average: string; leaderboard: string };
  empty: string;
  /** "{course}-এর লাইভ পরীক্ষার রেজাল্ট" */
  table: string;
  list: Omit<ResultListLabels, "table">;
};

// D-06 রেজাল্ট: শিরোনাম বামে, কোর্স আর বিষয়ের dropdown একই সারিতে ডানে (developer, D-210; পরীক্ষা page-এর মতো),
// নিচে ৩টি সারাংশ card, তারপর তালিকা। "সব কোর্স" নেই — লিডারবোর্ড কোর্স ধরে। বিষয় বাছলে "দিয়েছ" আর গড় সেই
// বিষয়ের, লিডারবোর্ড কোর্সের (D-198)। Filter-এ server-এ যেতে হয় না: সব সারি server-এ তৈরি, এখানে শুধু বাছাই।
export function ResultsView({
  courses,
  leaderboard,
  items,
  initialCourse,
  initialSubject,
  labels,
  locale,
}: {
  courses: FilterCourse[];
  /** কোর্স → "১২তম" / "—" আর link */
  leaderboard: Record<string, { value: string; href: string }>;
  items: ResultItem[];
  initialCourse: string;
  initialSubject: string;
  labels: ResultsLabels;
  locale: Locale;
}) {
  const [course, setCourse] = useState(initialCourse);
  const [subject, setSubject] = useState(initialSubject);

  const shown = items.filter((item) => item.courseSlug === course && (!subject || item.subjectId === subject));
  const published = shown.filter((item) => item.percent !== null);
  // গড়: প্রকাশিত পরীক্ষার % এর গড়; "দিয়েছ": অংশ নেওয়া সব (খাতা দেখা চলছে-সহ)
  const average =
    published.length > 0
      ? Math.round(published.reduce((sum, item) => sum + (item.percent ?? 0), 0) / published.length)
      : null;
  const attempted = shown.filter((item) => item.status !== "absent").length;
  const courseName = courses.find((item) => item.slug === course)?.name ?? "";

  return (
    <div className="flex flex-col gap-4 lg:gap-6">
      <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between md:gap-4">
        <h1 className="text-[22px] font-bold md:pb-1.5 lg:text-[28px]">{labels.title}</h1>
        <CourseSubjectFilter
          courses={courses}
          course={course}
          subject={subject}
          onChange={(nextCourse, nextSubject) => {
            setCourse(nextCourse);
            setSubject(nextSubject);
          }}
          labels={labels.filter}
        />
      </div>

      <ResultSummary
        // কোর্স/বিষয় বদলালে card-এর ভেসে ওঠা আর গড়ের দাগ আবার চলে
        key={`${course}/${subject}`}
        data={{
          attempted: { value: formatNumber(attempted, locale), label: labels.summary.attempted },
          average: {
            value: average === null ? "—" : formatPercent(average, locale),
            label: labels.summary.average,
            percent: average,
          },
          leaderboard: { ...leaderboard[course], label: labels.summary.leaderboard },
        }}
      />

      {shown.length > 0 ? (
        <ResultList
          rows={shown.map((item) => item.row)}
          labels={{ ...labels.list, table: labels.table.replace("{course}", courseName) }}
        />
      ) : (
        <p className="rounded-xl border border-dashed px-4 py-8 text-center text-muted-foreground">{labels.empty}</p>
      )}
    </div>
  );
}
