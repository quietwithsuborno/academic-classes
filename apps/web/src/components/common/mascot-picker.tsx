"use client";

import { useRef } from "react";
import { CheckIcon } from "lucide-react";
import { mascots } from "@/lib/mascot";
import type { Mascot } from "@/lib/types";
import { cn } from "@/lib/utils";
import { focusRing } from "./buttons";
import { MascotPicture } from "./mascot";

const tints: Record<Mascot, string> = { boy: "bg-tint-blue", girl: "bg-tint-violet" };

/** দুটো ছবি থেকে একটা বাছা (D-304): প্রথমবারের popup আর প্রোফাইলে। Keyboard-এ ← → দিয়েও। */
export function MascotPicker({
  value,
  onChoose,
  label,
  names,
  compact = false,
}: {
  value: Mascot | null;
  onChoose: (mascot: Mascot) => void;
  /** তালিকার পড়ার নাম */
  label: string;
  names: Record<Mascot, string>;
  /** প্রোফাইলের সরু box-এ একটু ছোট */
  compact?: boolean;
}) {
  const listRef = useRef<HTMLDivElement | null>(null);

  const move = (step: number, from: number) => {
    const next = (from + step + mascots.length) % mascots.length;
    onChoose(mascots[next]);
    listRef.current?.querySelectorAll<HTMLButtonElement>('[role="radio"]')[next]?.focus();
  };

  return (
    <div ref={listRef} role="radiogroup" aria-label={label} className="grid grid-cols-2 gap-3">
      {mascots.map((mascot, index) => {
        const chosen = value === mascot;
        return (
          <button
            key={mascot}
            type="button"
            role="radio"
            aria-checked={chosen}
            tabIndex={chosen || (value === null && index === 0) ? 0 : -1}
            onClick={() => onChoose(mascot)}
            onKeyDown={(event) => {
              if (event.key === "ArrowRight" || event.key === "ArrowDown") move(1, index);
              else if (event.key === "ArrowLeft" || event.key === "ArrowUp") move(-1, index);
              else return;
              event.preventDefault();
            }}
            className={cn(
              "group clay-tint relative cursor-pointer overflow-hidden rounded-[28px] border-4 transition-[border-color]",
              compact ? "h-40" : "h-[168px] sm:h-[190px]",
              tints[mascot],
              chosen ? "border-primary" : "border-transparent hover:border-primary/40",
              focusRing
            )}
          >
            <MascotPicture
              mascot={mascot}
              className={cn("absolute top-2.5 left-1/2 origin-bottom -translate-x-1/2 transition-transform duration-300 motion-safe:group-hover:scale-105 motion-safe:group-hover:-rotate-2", compact ? "w-28" : "w-[118px] sm:w-[136px]")}
            />
            <span className="absolute bottom-2 left-2 rounded-full bg-card px-3.5 py-0.5 font-bold text-card-foreground">{names[mascot]}</span>
            {chosen && (
              <span aria-hidden="true" className="absolute top-2 left-2 motion-safe:animate-pop grid size-7 place-items-center rounded-full bg-primary text-primary-foreground">
                <CheckIcon className="size-4" strokeWidth={3} />
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
