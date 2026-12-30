"use client";

import { useCallback, useMemo, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { LectureViewContext, type PlayerControl } from "./lecture-view";

type Section = "chapters" | "notes" | "comments" | "files";

/**
 * D-10-এর সাজানো। Desktop (lg): বাঁয়ে ভিডিও, নাম, নিজের নোট, মন্তব্য; ডানে ৩৮০px-এ অধ্যায় আর পাঁচ button।
 * Mobile/tablet: ভিডিও উপরে আটকে থাকে, নিচে নাম, তারপর tab (অধ্যায় · আমার নোট · মন্তব্য · নোট ও পরীক্ষা), একবারে একটা।
 * প্রতিটা অংশ একবারই DOM-এ; কোনটা দেখাবে তা শুধু CSS-এ (`max-lg:hidden`), তাই desktop-এ সব দেখা যায়।
 */
export function LectureLayout({
  video,
  title,
  chapters,
  notes,
  comments,
  files,
  labels,
}: {
  video: ReactNode;
  title: ReactNode;
  chapters: ReactNode;
  /** "আমার নোট" (D-240); admin বন্ধ রাখলে null */
  notes: ReactNode | null;
  /** Admin মন্তব্য বন্ধ রাখলে null → tab-ও নেই */
  comments: ReactNode | null;
  /** সাথে কিছুই না থাকলে (আর্কাইভে হতে পারে, D-243) null → tab-ও নেই */
  files: ReactNode | null;
  labels: { group: string; chapters: string; notes: string; comments: string; files: string };
}) {
  // Page খুললে "অধ্যায়" tab খোলা (spec)
  const [section, setSection] = useState<Section>("chapters");
  // "বড় করে দেখো" (desktop): ভিডিও দুই কলাম জুড়ে, অধ্যায় আর button নামের পাশে নেমে আসে (YouTube-এর theater)
  const [theater, setTheater] = useState(false);
  const [ended, setEnded] = useState(false);
  const [part, setPart] = useState(0);
  const player = useRef<PlayerControl | null>(null);
  const registerPlayer = useCallback((control: PlayerControl | null) => {
    player.current = control;
  }, []);
  const getTime = useCallback(() => player.current?.getTime() ?? 0, []);
  const playFrom = useCallback((seconds: number) => player.current?.playFrom(seconds), []);
  const view = useMemo(
    () => ({ theater, setTheater, ended, setEnded, registerPlayer, getTime, playFrom, part, setPart }),
    [theater, ended, part, registerPlayer, getTime, playFrom]
  );
  const tabs: { key: Section; label: string }[] = [
    { key: "chapters", label: labels.chapters },
    ...(notes ? [{ key: "notes" as const, label: labels.notes }] : []),
    ...(comments ? [{ key: "comments" as const, label: labels.comments }] : []),
    ...(files ? [{ key: "files" as const, label: labels.files }] : []),
  ];
  const shown = (key: Section) => section !== key && "max-lg:hidden";

  return (
    <LectureViewContext value={view}>
    <main
      className={cn(
        "mx-auto w-full pb-10 lg:grid lg:grid-cols-[minmax(0,1fr)_380px] lg:grid-rows-[auto_auto_1fr] lg:gap-x-6 lg:px-6",
        theater ? "lg:pt-0" : "max-w-[1600px] lg:pt-5"
      )}
    >
      {/* Mobile/tablet-এ উপরের বারের ঠিক নিচে আটকে থাকে */}
      <div
        className={cn(
          // Grid item-এর z-index নিজের stacking context বানায়; পুরো screen-এ player উপরের বারের (z-30) উপরে যেতে
          // wrapper-ও উঠে যায়, desktop-এ context-ই নেই (ছোট window তখন পুরো page-এর উপরে)
          "sticky top-[60px] z-20 md:top-16 lg:static lg:z-auto lg:row-start-1 has-[[data-full]]:z-[80]",
          theater ? "lg:col-span-2 lg:-mx-6 lg:bg-black" : "lg:col-start-1"
        )}
      >
        {video}
      </div>
      <div className="px-4 pt-3 md:px-6 lg:col-start-1 lg:row-start-2 lg:px-0 lg:pt-4">{title}</div>

      <div
        role="group"
        aria-label={labels.group}
        className="sticky top-[calc(60px+56.25vw)] z-10 mt-2 flex border-b bg-background px-2 md:top-[calc(64px+56.25vw)] md:px-4 lg:hidden"
      >
        {tabs.map((tab) => (
          <button
            key={tab.key}
            type="button"
            aria-pressed={section === tab.key}
            onClick={() => setSection(tab.key)}
            className={cn(
              // ৪টা tab ৩৬০px-এ ধরাতে চওড়া লেখা অনুযায়ী
              "h-12 min-w-0 flex-auto truncate border-b-[3px] px-1 text-[13px] transition-colors min-[390px]:text-sm focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary",
              section === tab.key
                ? "border-primary font-bold text-foreground"
                : "border-transparent font-medium text-muted-foreground hover:text-foreground"
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {(notes || comments) && (
        <div className="lg:col-start-1 lg:row-start-3 lg:flex lg:flex-col lg:gap-5 lg:pt-4">
          {notes && <div className={cn("px-4 pt-3 md:px-6 lg:px-0 lg:pt-0", shown("notes"))}>{notes}</div>}
          {comments && <div className={cn("px-4 pt-3 md:px-6 lg:px-0 lg:pt-0", shown("comments"))}>{comments}</div>}
        </div>
      )}
      <aside
        className={cn(
          "flex flex-col gap-4 px-4 pt-3 md:px-6 lg:col-start-2 lg:px-0",
          theater ? "lg:row-span-2 lg:row-start-2 lg:pt-4" : "lg:row-span-3 lg:row-start-1 lg:pt-0"
        )}
      >
        <div className={cn(shown("chapters"))}>{chapters}</div>
        {files && <div className={cn(shown("files"))}>{files}</div>}
      </aside>
    </main>
    </LectureViewContext>
  );
}
