"use client";

import { useOptimistic, useTransition } from "react";
import { ThumbsDownIcon, ThumbsUpIcon } from "lucide-react";
import { focusRing } from "@/components/common/buttons";
import type { Locale } from "@/i18n/config";
import { formatNumber } from "@/lib/format";
import { mockReactToLecture } from "@/lib/mock-data/lecture-watch-actions";
import type { LectureWatch } from "@/lib/types";
import { cn } from "@/lib/utils";

type Reactions = LectureWatch["reactions"];

/** একটাই বাছা যায়; একই button আবার চাপলে উঠে যায়। চাপার সাথে সাথে বদলায়, server না পারলে আগের মানে ফেরে। */
export function LectureReactions({
  lectureId,
  reactions,
  locale,
  labels,
}: {
  lectureId: string;
  reactions: Reactions;
  locale: Locale;
  labels: { group: string; like: string; dislike: string };
}) {
  const [shown, setShown] = useOptimistic(reactions);
  const [, startTransition] = useTransition();

  const press = (reaction: "like" | "dislike") => {
    const mine = shown.mine === reaction ? null : reaction;
    startTransition(async () => {
      setShown({ mine, likes: shown.likes - (shown.mine === "like" ? 1 : 0) + (mine === "like" ? 1 : 0) });
      await mockReactToLecture(lectureId, mine).catch(() => undefined);
    });
  };
  const button = cn(
    "flex h-11 min-w-11 cursor-pointer items-center justify-center gap-1.5 rounded-full px-2.5 text-[15px] font-semibold transition-colors hover:bg-muted motion-reduce:transition-none",
    focusRing
  );

  return (
    <div role="group" aria-label={labels.group} className="flex shrink-0 items-center rounded-full border">
      <button type="button" aria-label={`${labels.like} (${formatNumber(shown.likes, locale)})`} aria-pressed={shown.mine === "like"} onClick={() => press("like")} className={button}>
        <ThumbsUpIcon aria-hidden="true" className={cn("size-5", shown.mine === "like" && "fill-primary/20 text-primary")} />
        <span className="tabular-nums">{formatNumber(shown.likes, locale)}</span>
      </button>
      <span aria-hidden="true" className="h-6 w-px bg-border" />
      <button type="button" aria-label={labels.dislike} aria-pressed={shown.mine === "dislike"} onClick={() => press("dislike")} className={button}>
        <ThumbsDownIcon aria-hidden="true" className={cn("size-5", shown.mine === "dislike" && "fill-primary/20 text-primary")} />
      </button>
    </div>
  );
}
