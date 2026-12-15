"use client";

import { useId, useRef, useState, type KeyboardEvent } from "react";
import { ArrowDownIcon, TrophyIcon } from "lucide-react";
import { RankingList, type RankingLabels, type RankingRow } from "@/components/leaderboard/ranking-list";
import { Podium } from "@/components/leaderboard/podium";
import { PortalSelect } from "@/components/portal/course-subject-filter";
import { cn } from "@/lib/utils";
import { EmptyNote } from "@/components/common/empty-state";

/** "তোমার অবস্থান" (LB-B05); student তালিকায় না থাকলে শুধু একটা বার্তা */
export type PositionData =
  | {
      rankText: string;
      amongText: string;
      /** "২৫তম হতে আর ৪ নম্বর" (D-239); পরীক্ষা অনুযায়ী বা সবার উপরে থাকলে null */
      nextText: string | null;
      stats: { label: string; value: string }[];
    }
  | { message: string };

export type LeaderboardViewData = { position: PositionData; columns: string[]; rows: RankingRow[] };

/** এক কোর্সের লিডারবোর্ড; `exams` ফাঁকা হলে এখনো কোনো রেজাল্ট প্রকাশ হয়নি */
export type LeaderboardBoard = {
  slug: string;
  name: string;
  course: LeaderboardViewData;
  /** প্রকাশিত পরীক্ষা, নতুনটা আগে */
  exams: { id: string; label: string; view: LeaderboardViewData }[];
};

type Mode = "course" | "exam";

export type LeaderboardLabels = RankingLabels & {
  title: string;
  courseLabel: string;
  basis: string;
  course: string;
  exam: string;
  chooseExam: string;
  position: string;
  /** "তালিকায় নিজেকে দেখো" */
  findMe: string;
  empty: string;
  /** "সেরা ৩ জন"; admin মঞ্চ বন্ধ রাখলে null */
  podium: string | null;
};

const reduceMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// তালিকায় নিজের সারিতে নিয়ে যায় আর সারির চারপাশের গোলাপি দাগ তিনবার জ্বলে-নেভে (D-215)। Desktop-এ টেবিল, mobile-এ
// তালিকা — যেটা দেখা যাচ্ছে সেটার সারি। শুধু click-এর পরে DOM ছোঁয়া, render-এ না।
function findMe() {
  const row = Array.from(document.querySelectorAll<HTMLElement>("[data-me-row]")).find((item) => item.offsetParent !== null);
  if (!row) return;
  const reduce = reduceMotion();
  row.scrollIntoView({ block: "center", behavior: reduce ? "auto" : "smooth" });
  if (reduce) return;
  row.querySelector("[data-me-flash]")?.animate([{ opacity: 0 }, { opacity: 1 }, { opacity: 0 }], {
    duration: 700,
    delay: 350,
    iterations: 3,
    easing: "ease-in-out",
  });
}

// "তোমার অবস্থান" (D-214): গোলাপি gradient card, বড় মেধাক্রম (৪০→৫৬px)। খুললে বা বাছাই বদলালে সংখ্যাটা ছোট থেকে বড় হয়ে
// আসে আর card-এর উপর দিয়ে একবার আলোর ঝলক যায় (শুধু transform/opacity, D-39; reduce motion-এ বন্ধ)।
function Position({ data, label, findMeLabel }: { data: PositionData; label: string; findMeLabel: string }) {
  if ("message" in data) {
    return (
      <section aria-label={label} className="rounded-[10px] border-[1.5px] border-primary bg-card p-4 lg:p-5">
        <p className="text-[15px] font-medium">{data.message}</p>
      </section>
    );
  }
  return (
    <section
      aria-label={label}
      className="relative flex flex-col gap-2.5 overflow-hidden rounded-[10px] bg-linear-to-br from-brand-bright via-brand-deep to-primary p-4 text-white shadow-lg shadow-primary/25 md:flex-row md:items-center md:gap-6 lg:gap-10 lg:px-6 lg:py-5"
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-0 w-1/4 animate-shine bg-linear-to-r from-transparent via-white/25 to-transparent motion-reduce:hidden"
      />
      {/* mobile-এ উপরে ডানে শুধু তীরের button-এর জায়গা (pr-14), যাতে আটকে থাকা card কম উঁচু হয় */}
      <div className="flex items-center gap-3 pr-14 md:pr-0 lg:gap-4">
        <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-white/20 lg:size-14">
          <TrophyIcon aria-hidden="true" className="size-6 lg:size-7" />
        </span>
        <p className="flex flex-col">
          <span className="text-[13px] font-medium text-white/85 lg:text-sm">{label}</span>
          <span className="flex flex-wrap items-baseline gap-x-2">
            <span className="inline-block origin-left animate-in fade-in zoom-in-50 text-[40px] leading-none font-bold tracking-tight duration-500 motion-reduce:animate-none lg:text-[56px]">
              {data.rankText}
            </span>
            <span className="text-sm text-white/85 lg:text-base">{data.amongText}</span>
          </span>
          {data.nextText && <span className="text-sm font-semibold lg:text-base">{data.nextText}</span>}
        </p>
      </div>
      <dl className="grid grid-cols-3 gap-2 md:flex md:flex-1 md:gap-x-6 lg:gap-x-10">
        {data.stats.map((stat) => (
          <div key={stat.label} className="flex min-w-0 flex-col rounded-xl bg-white/12 px-2.5 py-1.5 md:bg-transparent md:p-0">
            <dt className="text-xs text-white/80 lg:text-[13px]">{stat.label}</dt>
            <dd className="text-[15px] font-bold lg:text-[20px]">{stat.value}</dd>
          </div>
        ))}
      </dl>
      <button
        type="button"
        onClick={findMe}
        aria-label={findMeLabel}
        className="absolute top-4 right-4 flex size-11 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-white/15 text-sm font-semibold transition-colors hover:bg-white/25 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white md:static md:h-11 md:w-auto md:px-3.5"
      >
        <span aria-hidden="true" className="hidden md:inline">
          {findMeLabel}
        </span>
        <ArrowDownIcon aria-hidden="true" className="size-5 md:size-4" />
      </button>
    </section>
  );
}

// D-07 লিডারবোর্ড (LB-B01): শিরোনাম বামে; ডান কোণে বাঁ থেকে — পরীক্ষা বাছো (শুধু "পরীক্ষা অনুযায়ী"-তে), "পুরো কোর্স /
// পরীক্ষা অনুযায়ী" switch (←→ দিয়েও), কোর্সের dropdown (developer, D-213)। Mobile-এ শিরোনামের নিচে উল্টো ক্রমে
// (কোর্স → switch → পরীক্ষা)। তারপর "তোমার অবস্থান" আর মেধাক্রম। সব লেখা server-এ তৈরি।
export function LeaderboardView({
  boards,
  initialSlug,
  initialExamId,
  labels,
}: {
  boards: LeaderboardBoard[];
  initialSlug?: string;
  /** রেজাল্ট page থেকে এলে (LB-B03) */
  initialExamId?: string;
  labels: LeaderboardLabels;
}) {
  const id = useId();
  const [slug, setSlug] = useState(initialSlug ?? boards[0].slug);
  const [mode, setMode] = useState<Mode>(initialExamId ? "exam" : "course");
  const [examId, setExamId] = useState(initialExamId);
  const tabRefs = useRef<Partial<Record<Mode, HTMLButtonElement | null>>>({});

  const board = boards.find((item) => item.slug === slug) ?? boards[0];
  const hasExams = board.exams.length > 0;
  const exam = board.exams.find((item) => item.id === examId) ?? board.exams[0];
  const view = mode === "course" || !exam ? board.course : exam.view;

  const tabs: { mode: Mode; label: string }[] = [
    { mode: "course", label: labels.course },
    { mode: "exam", label: labels.exam },
  ];
  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
    event.preventDefault();
    const next: Mode = mode === "course" ? "exam" : "course";
    setMode(next);
    tabRefs.current[next]?.focus();
  };

  return (
    <div className="flex flex-col gap-3 lg:gap-[18px]">
      {/* xl থেকে এক সারিতে; তার নিচে (tablet, ১০২৪px) শিরোনামের নিচে: কোর্স + switch পাশাপাশি, পরীক্ষা বাছো নিচে পুরো চওড়া */}
      <div className="flex flex-col gap-3 xl:flex-row xl:items-end xl:gap-3">
        <h1 className="text-[22px] font-bold lg:text-[30px] xl:mr-auto xl:pb-1.5">{labels.title}</h1>
        <div className="flex flex-col gap-2.5 md:grid md:grid-cols-[minmax(0,1fr)_auto] md:items-end md:gap-3 xl:flex xl:flex-row">
          {hasExams && mode === "exam" && exam && (
            <PortalSelect
              label={labels.chooseExam}
              value={exam.id}
              onChange={setExamId}
              className="order-3 md:col-span-2 xl:order-1 xl:w-[300px]"
            >
              {board.exams.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </PortalSelect>
          )}
          {hasExams && (
            <div role="tablist" aria-label={labels.basis} className="order-2 flex gap-1 rounded-[10px] border-[1.5px] p-1">
              {tabs.map((tab) => {
                const active = tab.mode === mode;
                return (
                  <button
                    key={tab.mode}
                    ref={(node) => {
                      tabRefs.current[tab.mode] = node;
                    }}
                    type="button"
                    role="tab"
                    id={`${id}-${tab.mode}`}
                    aria-selected={active}
                    aria-controls={`${id}-panel`}
                    tabIndex={active ? 0 : -1}
                    onClick={() => setMode(tab.mode)}
                    onKeyDown={onKeyDown}
                    className={cn(
                      "min-h-11 flex-1 rounded-lg px-[18px] text-[15px] whitespace-nowrap transition-colors md:flex-none",
                      "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
                      active ? "bg-primary font-bold text-primary-foreground" : "font-medium hover:bg-accent hover:text-primary"
                    )}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          )}
          {boards.length > 1 && (
            <PortalSelect
              label={labels.courseLabel}
              value={board.slug}
              onChange={(next) => {
                setSlug(next);
                // অন্য কোর্সে সেই কোর্সের সবচেয়ে নতুন পরীক্ষা
                setExamId(undefined);
              }}
              className="order-1 xl:order-3 xl:w-[280px]"
            >
              {boards.map((item) => (
                <option key={item.slug} value={item.slug}>
                  {item.name}
                </option>
              ))}
            </PortalSelect>
          )}
        </div>
      </div>

      {hasExams ? (
        <div role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-${mode}`} className="flex flex-col gap-3 lg:gap-[18px]">
          {labels.podium && <Podium key={`${board.slug}/${mode}/${exam?.id}`} rows={view.rows} label={labels.podium} />}
          <RankingList
            key={`${board.slug}/${mode === "course" ? "course" : exam?.id}`}
            rows={view.rows}
            columns={view.columns}
            labels={labels}
            pinned={<Position data={view.position} label={labels.position} findMeLabel={labels.findMe} />}
          />
        </div>
      ) : (
        <EmptyNote>{labels.empty}</EmptyNote>
      )}
    </div>
  );
}
