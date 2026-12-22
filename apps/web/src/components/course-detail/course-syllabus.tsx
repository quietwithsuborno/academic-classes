"use client";

import { useState } from "react";
import { CheckIcon, ChevronDownIcon, LockIcon, MinusIcon, PlayIcon, PlusIcon } from "lucide-react";
import { useVideoDialog } from "@/components/video/video-dialog";
import { cn } from "@/lib/utils";

/** লেকচারের অবস্থা: visitor-এ ফ্রি/তালা, enrolled-এ দেখা শেষ/খোলা (C-B14, 3.4) */
export type LectureState = "free" | "locked" | "watched" | "open";

/** সিলেবাসের সব লেখা server-এ চালু ভাষায় তৈরি (D-32) */
export type SyllabusData = {
  /** "৪টি অধ্যায় · ১৪টি লেকচার" */
  summary: string;
  chapters: {
    id: string;
    /** "অধ্যায় ১ · ভৌত রাশি ও পরিমাপ" */
    title: string;
    /** "৪টি লেকচার"; Admin-এর setting বন্ধ থাকলে null */
    meta: string | null;
    lectures: {
      id: string;
      /** "লেকচার ১ · পদার্থবিজ্ঞানের পরিচয়" */
      title: string;
      /** "৪২ মিনিট" বা "১ ঘণ্টা ২০ মিনিট · ২টি পার্ট · প্র্যাকটিস এক্সাম আছে"; কিছু না থাকলে null */
      meta: string | null;
      state: LectureState;
      /** ফ্রি লেকচারের YouTube ID ("ফ্রি দেখো" → popup, P3-7); ভিডিও না থাকলে null — তখন button নেই */
      freeVideoId: string | null;
      topics: string[];
    }[];
  }[];
  /** Visitor আর কোনো তালা থাকলে নিচের ব্যাখ্যা; নইলে null */
  lockedNote: string | null;
  labels: {
    states: Record<LectureState, string>;
    freeWatch: string;
    watch: string;
    watched: string;
    topicsTitle: string;
  };
};

const stateIcon: Record<LectureState, typeof PlayIcon> = {
  free: PlayIcon,
  locked: LockIcon,
  watched: CheckIcon,
  open: PlayIcon,
};

const actionButton =
  "flex min-h-11 shrink-0 items-center gap-1 rounded-md border border-primary px-2.5 text-[13px] font-semibold whitespace-nowrap text-primary transition-colors hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";

// সিলেবাস tab (C-B14, 3.3 #6; wireframe 01, 06, 07)।
// অধ্যায় ভাঁজ করা, প্রথমটা খোলা; একসাথে কয়েকটা খোলা রাখা যায়। লেকচারের নাম চাপলে টপিক খোলে।
// বন্ধ অংশও HTML-এ থাকে (`inert`, উচ্চতা ০), তাই search engine পুরো সিলেবাস পায়।
// "ফ্রি দেখো"/"দেখো" এখনো কিছু করে না: ভিডিও popup P3-7-এ, login (A-03) পরে।
export function CourseSyllabus({ data }: { data: SyllabusData }) {
  const playVideo = useVideoDialog();
  const [openChapters, setOpenChapters] = useState<Set<string>>(
    () => new Set(data.chapters.length > 0 ? [data.chapters[0].id] : [])
  );
  const [openLectures, setOpenLectures] = useState<Set<string>>(() => new Set());

  const toggle = (setter: typeof setOpenChapters, id: string) =>
    setter((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <div>
      <p className="mb-3 text-sm text-muted-foreground">{data.summary}</p>

      <div className="overflow-hidden rounded-[10px] border">
        {data.chapters.map((chapter, chapterIndex) => {
          const open = openChapters.has(chapter.id);
          const panelId = `syllabus-chapter-${chapter.id}`;
          const Sign = open ? MinusIcon : PlusIcon;
          return (
            <div key={chapter.id} className={cn(chapterIndex > 0 && "border-t")}>
              <h3>
                <button
                  type="button"
                  aria-expanded={open}
                  aria-controls={panelId}
                  onClick={() => toggle(setOpenChapters, chapter.id)}
                  className={cn(
                    "flex min-h-[58px] w-full items-center gap-2.5 px-3.5 py-2 text-left transition-colors",
                    "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary",
                    open ? "border-b bg-muted" : "bg-card hover:bg-muted/60"
                  )}
                >
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className={cn("text-base", open ? "font-bold" : "font-semibold")}>{chapter.title}</span>
                    {chapter.meta && <span className="text-[13px] text-muted-foreground">{chapter.meta}</span>}
                  </span>
                  <Sign aria-hidden="true" className={cn("size-[18px] shrink-0", open && "text-primary")} />
                </button>
              </h3>

              {/* খোলা-বন্ধ মসৃণ (D-86): grid-এর সারি ০fr ↔ ১fr, ভেতরের অংশ overflow-hidden।
                  বন্ধ অবস্থায় `inert`: চোখে দেখা যায় না, Tab বা screen reader-ও যায় না, কিন্তু HTML-এ থাকে। */}
              <div
                id={panelId}
                inert={!open}
                className={cn(
                  "grid transition-[grid-template-rows,opacity] duration-300 ease-out motion-reduce:transition-none",
                  open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
                )}
              >
              <ul className="min-h-0 overflow-hidden">
                {chapter.lectures.map((lecture) => {
                  const Icon = stateIcon[lecture.state];
                  const hasTopics = lecture.topics.length > 0;
                  const freeVideoId = lecture.freeVideoId;
                  const topicsOpen = openLectures.has(lecture.id);
                  const topicsId = `syllabus-topics-${lecture.id}`;
                  const titleBlock = (
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className={cn("text-[15px] leading-snug", topicsOpen ? "font-semibold" : "font-normal")}>
                        {lecture.title}
                      </span>
                      {lecture.meta && <span className="text-xs text-muted-foreground">{lecture.meta}</span>}
                    </span>
                  );
                  return (
                    <li key={lecture.id} className="border-b last:border-b-0">
                      <div className="flex min-h-14 items-center gap-2.5 px-3.5 py-2">
                        {/* অবস্থার icon: ফ্রি ▶ (pink), তালা (ধূসর), দেখা শেষ ✓ (ভরাট pink), খোলা ▶ */}
                        <span
                          role="img"
                          aria-label={data.labels.states[lecture.state]}
                          className={cn(
                            "flex size-[30px] shrink-0 items-center justify-center rounded-full border-[1.5px]",
                            lecture.state === "locked" && "border-border text-muted-foreground",
                            (lecture.state === "free" || lecture.state === "open") && "border-primary text-primary",
                            lecture.state === "watched" && "border-primary bg-primary text-primary-foreground"
                          )}
                        >
                          <Icon
                            aria-hidden="true"
                            className={cn(
                              lecture.state === "locked" || lecture.state === "watched" ? "size-4" : "size-3.5 fill-current"
                            )}
                            strokeWidth={lecture.state === "watched" ? 3 : 2}
                          />
                        </span>

                        {hasTopics ? (
                          <button
                            type="button"
                            aria-expanded={topicsOpen}
                            aria-controls={topicsId}
                            onClick={() => toggle(setOpenLectures, lecture.id)}
                            className="flex min-h-11 min-w-0 flex-1 items-center gap-1.5 rounded text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                          >
                            {titleBlock}
                            <ChevronDownIcon
                              aria-hidden="true"
                              className={cn(
                                "size-[18px] shrink-0 transition-transform duration-200 motion-reduce:transition-none",
                                topicsOpen && "rotate-180"
                              )}
                            />
                          </button>
                        ) : (
                          titleBlock
                        )}

                        {/* ফ্রি ভিডিওতে login লাগে: visitor হলে popup আগে login চায় (spec 3.2) */}
                        {lecture.state === "free" && freeVideoId && (
                          <button
                            type="button"
                            aria-haspopup="dialog"
                            onClick={(event) =>
                              playVideo(
                                { videoId: freeVideoId, title: lecture.title, requiresLogin: true },
                                event.currentTarget
                              )
                            }
                            className={actionButton}
                          >
                            <PlayIcon aria-hidden="true" className="size-3.5 fill-current" />
                            {data.labels.freeWatch}
                          </button>
                        )}
                        {lecture.state === "open" && (
                          <button type="button" className={actionButton}>
                            <PlayIcon aria-hidden="true" className="size-3.5 fill-current" />
                            {data.labels.watch}
                          </button>
                        )}
                        {lecture.state === "watched" && (
                          <span className="shrink-0 text-[13px] whitespace-nowrap text-muted-foreground">
                            {data.labels.watched}
                          </span>
                        )}
                      </div>

                      {hasTopics && (
                        <div
                          id={topicsId}
                          inert={!topicsOpen}
                          className={cn(
                            "grid transition-[grid-template-rows,opacity] duration-200 ease-out motion-reduce:transition-none",
                            topicsOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
                          )}
                        >
                        <div className="min-h-0 overflow-hidden">
                        <div className="bg-muted/50 pt-1 pr-3.5 pb-3 pl-[54px]">
                          <p className="mb-1 text-[13px] font-semibold text-muted-foreground">{data.labels.topicsTitle}</p>
                          <ul className="flex list-disc flex-col gap-[3px] pl-[18px] text-sm leading-normal marker:text-primary">
                            {lecture.topics.map((topic) => (
                              <li key={topic}>{topic}</li>
                            ))}
                          </ul>
                        </div>
                        </div>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
              </div>
            </div>
          );
        })}
      </div>

      {data.lockedNote && (
        <p className="mt-2.5 flex items-center gap-1.5 text-[13px] text-muted-foreground">
          <LockIcon aria-hidden="true" className="size-4 shrink-0" />
          {data.lockedNote}
        </p>
      )}
    </div>
  );
}
