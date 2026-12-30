"use client";

import { useRef, useState, useTransition, type ComponentProps } from "react";
import { NoticeDialog, type LectureNotice } from "@/components/course-learn/notice-button";
import { routes } from "@/config/site";
import { mockCompleteLecture } from "@/lib/mock-data/lecture-progress-actions";
import { LecturePlayer } from "./lecture-player";
import { useLectureView } from "./lecture-view";

type PlayerProps = Omit<ComponentProps<typeof LecturePlayer>, "videoId" | "onProgress" | "onEnded" | "onNextBlocked">;

const wait = (ms: number) => new Promise((resolve) => window.setTimeout(resolve, ms));

/** Player + তার ফলাফল: অবস্থান save, শেষ হলে ✓, আর পরের লেকচার প্রকাশ না হলে popup (wireframe 5, 6) */
export function LectureSession({
  courseSlug,
  lectureId,
  videoIds,
  savesProgress,
  startAt,
  durationSeconds,
  endNotice,
  nextNotice,
  ...player
}: PlayerProps & {
  courseSlug: string;
  lectureId: string;
  /** ভিডিওর অংশগুলো, ক্রমে; একটা শেষ হলে নিজে পরেরটা */
  videoIds: string[];
  /** কোথায় থামল আর শেষ হলো কি না, জমা রাখা হয় কি না */
  savesProgress: boolean;
  /** বিষয়ের পরের লেকচার এখনো প্রকাশ না হলে; ভিডিও শেষে নিজে আসে */
  endNotice: LectureNotice | null;
  /** একই অধ্যায়ের পরের লেকচার বন্ধ থাকলে "পরের ভিডিও" চাপলে */
  nextNotice: LectureNotice | null;
}) {
  const { part, setPart } = useLectureView();
  const [notice, setNotice] = useState<LectureNotice | null>(null);
  const [open, setOpen] = useState(false);
  const [, startTransition] = useTransition();
  const saving = useRef<Promise<unknown>>(Promise.resolve());

  const show = (value: LectureNotice) => {
    setNotice(value);
    setOpen(true);
  };

  return (
    <>
      <LecturePlayer
        {...player}
        key={part}
        videoId={videoIds[part]}
        startAt={part === 0 ? startAt : 0}
        durationSeconds={videoIds.length === 1 ? durationSeconds : 0}
        onProgress={(seconds) => {
          if (!savesProgress) return;
          // Internet না থাকলে চুপচাপ বাদ; পরের বার আবার যাবে
          saving.current = fetch(routes.lectureProgressApi, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ course: courseSlug, lecture: lectureId, seconds }),
            keepalive: true,
          }).catch(() => undefined);
        }}
        onEnded={() => {
          if (part < videoIds.length - 1) return setPart(part + 1);
          if (endNotice) show(endNotice);
          if (!savesProgress) return;
          startTransition(async () => {
            // আগের save পথে থাকলে সেটা পরে পৌঁছে "শেষ"-কে মুছে দিতে পারে
            await saving.current;
            for (const delay of [0, 2000, 8000]) {
              if (delay) await wait(delay);
              const reached = await mockCompleteLecture(courseSlug, lectureId).then(
                () => true,
                () => false
              );
              if (reached) return;
            }
          });
        }}
        onNextBlocked={nextNotice ? () => show(nextNotice) : undefined}
      />
      {notice && <NoticeDialog notice={notice} open={open} onOpenChange={setOpen} />}
    </>
  );
}
