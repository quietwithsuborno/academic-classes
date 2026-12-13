"use client";

import { useState } from "react";
import { DownloadIcon } from "lucide-react";
import { CourseSubjectFilter, type FilterCourse, type FilterLabels } from "@/components/portal/course-subject-filter";
import { EmptyNote } from "@/components/portal/load-more-button";
import { filledButton } from "@/components/portal/portal-buttons";
import { PortalTabPanel, PortalTabs } from "@/components/portal/portal-tabs";
import { examSettings } from "@/config/site";
import { formatNumber } from "@/lib/format";
import type { Locale } from "@/lib/types";
import { useNow } from "@/lib/use-now";
import { cn } from "@/lib/utils";
import type { BankSubject, LiveExamItem, PracticeItem, SelfPracticeItem, TakenExamItem } from "./exam-data";
import { LiveExamCard, UpcomingExams, type LiveExamLabels, type UpcomingLabels } from "./live-exams";
import { TakenExams, type TakenExamLabels } from "./taken-exams";
import { PracticePanel, type PracticeLabels } from "./practice-panel";

export type ExamTab = "practice" | "live" | "upcoming" | "taken";

export type ExamsLabels = {
  title: string;
  tabs: string;
  tab: Record<ExamTab, string>;
  filter: FilterLabels;
  routine: string;
  noLive: string;
  seeUpcoming: string;
  noUpcoming: string;
  noTaken: string;
  live: LiveExamLabels;
  upcoming: UpcomingLabels;
  taken: TakenExamLabels;
  practice: PracticeLabels;
};

// D-04 পরীক্ষা: কোর্স ও বিষয়ের filter তিন tab-এই খাটে (EX-B01)। কোন পরীক্ষা লাইভ আর কোনটা আসন্ন তা চলতি সময় ধরে
// (`useNow`), তাই window শুরু বা শেষ হলে page খোলা থাকলেও নিজে থেকে সরে (EX-B03, EX-B04)।
export function ExamsView({
  courses,
  initialCourse,
  initialSubject = "",
  initialTab,
  serverNow,
  liveExams,
  takenExams,
  practiceExams,
  selfPractices,
  bank,
  routinePdf,
  labels,
  locale,
}: {
  courses: FilterCourse[];
  initialCourse: string;
  /** D-09-এর "এই বিষয়ের" link থেকে এলে (`?subject=`) বাছাই করা বিষয় (D-198); filter-এ "সব বিষয়" দিলে উঠে যায় */
  initialSubject?: string;
  initialTab: ExamTab;
  serverNow: number;
  liveExams: LiveExamItem[];
  /** দেওয়া পরীক্ষা (D-205), নতুনটা আগে */
  takenExams: TakenExamItem[];
  practiceExams: PracticeItem[];
  selfPractices: SelfPracticeItem[];
  bank: BankSubject[];
  /** কোর্স → রুটিনের PDF; লাইভ কোর্স না হলে নেই */
  routinePdf: Record<string, string>;
  labels: ExamsLabels;
  locale: Locale;
}) {
  const now = useNow(serverNow);
  const [tab, setTab] = useState(initialTab);
  const [course, setCourse] = useState(initialCourse);
  const [subject, setSubject] = useState(initialSubject);
  const [upcomingDays, setUpcomingDays] = useState<number>(examSettings.upcomingDays);

  const inFilter = (item: { courseSlug: string; subjectId: string }) =>
    item.courseSlug === course && (!subject || item.subjectId === subject);
  const exams = liveExams.filter(inFilter);
  // লাইভ = এখন চলছে আর এখনো দেওয়া হয়নি; জমা দিলে "দেওয়া পরীক্ষা" tab-এ (developer, D-205)
  const live = exams.filter((exam) => exam.startsAt <= now && exam.endsAt > now && exam.submitted === null);
  const taken = takenExams.filter(inFilter);
  const upcoming = exams.filter((exam) => exam.startsAt > now);
  const practice = practiceExams.filter(inFilter);
  const n = (value: number) => formatNumber(value, locale);
  const pdf = routinePdf[course];

  const routineLink = (className: string) =>
    pdf &&
    upcoming.length > 0 && (
      // গোলাপি ভরা, সাদা লেখা (developer, D-203)
      <a href={pdf} download className={cn(filledButton, className)}>
        <DownloadIcon aria-hidden="true" className="size-[18px]" />
        {labels.routine}
      </a>
    );

  return (
    <div className="flex flex-col gap-3 lg:gap-[18px]">
      {/* শিরোনাম বামে, কোর্স-বিষয়ের dropdown একই সারিতে ডানে (developer, D-203); mobile-এ নিচে */}
      <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between md:gap-4">
        <h1 className="text-[22px] font-bold md:pb-1.5 lg:text-[28px]">{labels.title}</h1>
        <CourseSubjectFilter
          courses={courses}
          course={course}
          subject={subject}
          onChange={(nextCourse, nextSubject) => {
            setCourse(nextCourse);
            setSubject(nextSubject);
            setUpcomingDays(examSettings.upcomingDays);
          }}
          labels={labels.filter}
        />
      </div>
      <PortalTabs<ExamTab>
        label={labels.tabs}
        selected={tab}
        onSelect={setTab}
        tabs={[
          {
            id: "practice",
            label: labels.tab.practice,
            countText: n(practice.filter((exam) => exam.bestText === null).length),
          },
          { id: "live", label: labels.tab.live, countText: n(live.length), dot: live.length > 0 },
          { id: "upcoming", label: labels.tab.upcoming, countText: n(upcoming.length) },
          { id: "taken", label: labels.tab.taken, countText: n(taken.length) },
        ]}
        trailing={tab === "upcoming" && routineLink("mb-1 hidden h-11 lg:flex")}
      />

      <PortalTabPanel id="practice" selected={tab}>
        <PracticePanel
          // কোর্স/বিষয় বদলালে form আর "আরো দেখো" শুরু থেকে
          key={`${course}/${subject}`}
          exams={practice}
          selfPractices={selfPractices.filter(inFilter)}
          subjects={bank.filter((item) => inFilter({ courseSlug: item.courseSlug, subjectId: item.id }))}
          pageSize={examSettings.practiceRows}
          labels={labels.practice}
          locale={locale}
        />
      </PortalTabPanel>

      <PortalTabPanel id="live" selected={tab}>
        {live.length > 0 ? (
          <ul className="flex flex-col gap-3.5">
            {live.map((exam) => (
              <li key={exam.id}>
                <LiveExamCard exam={exam} now={now} labels={labels.live} locale={locale} />
              </li>
            ))}
          </ul>
        ) : (
          <EmptyNote>
            {labels.noLive} ·{" "}
            <button
              type="button"
              onClick={() => setTab("upcoming")}
              className="inline-flex min-h-11 items-center font-semibold text-primary hover:underline"
            >
              {labels.seeUpcoming}
              <span aria-hidden="true">&nbsp;→</span>
            </button>
          </EmptyNote>
        )}
      </PortalTabPanel>

      <PortalTabPanel id="upcoming" selected={tab}>
        {upcoming.length > 0 ? (
          <div className="flex flex-col gap-4">
            {routineLink("lg:hidden")}
            <UpcomingExams
              exams={upcoming}
              dayLimit={upcomingDays}
              onMore={() => setUpcomingDays((days) => days + examSettings.upcomingDays)}
              labels={labels.upcoming}
            />
          </div>
        ) : (
          <EmptyNote>{labels.noUpcoming}</EmptyNote>
        )}
      </PortalTabPanel>

      <PortalTabPanel id="taken" selected={tab}>
        {taken.length > 0 ? <TakenExams exams={taken} labels={labels.taken} /> : <EmptyNote>{labels.noTaken}</EmptyNote>}
      </PortalTabPanel>
    </div>
  );
}
