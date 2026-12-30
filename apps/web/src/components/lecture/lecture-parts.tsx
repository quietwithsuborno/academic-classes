"use client";

import { focusRing } from "@/components/common/buttons";
import { cn } from "@/lib/utils";
import { useLectureView } from "./lecture-view";

/** এক লেকচারের ভিডিও কয়েক অংশে থাকলে নামের নিচে "অংশ ১, অংশ ২…"; কোনটা চলছে তা বাছা */
export function LectureParts({ label, names }: { label: string; names: string[] }) {
  const { part, setPart } = useLectureView();
  return (
    <div role="group" aria-label={label} className="mt-2.5 flex flex-wrap gap-2">
      {names.map((name, index) => (
        <button
          key={name}
          type="button"
          aria-pressed={part === index}
          onClick={() => setPart(index)}
          className={cn(
            "h-11 cursor-pointer rounded-[10px] border-[1.5px] px-4 text-sm font-semibold transition-colors",
            part === index ? "border-primary bg-secondary text-secondary-foreground" : "bg-card hover:border-primary hover:text-primary",
            focusRing
          )}
        >
          {name}
        </button>
      ))}
    </div>
  );
}
