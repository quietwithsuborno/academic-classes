"use client";

import { useSyncExternalStore } from "react";
import { focusRing } from "@/components/common/buttons";
import { cn } from "@/lib/utils";
import { NibirFace } from "./nibir-face";
import { getNibir, getServerNibir, openNibir, placeNibir, subscribeNibir } from "./nibir-store";

export type NibirTargetLabels = {
  /** ঘরের নাম ("প্রশ্ন", "অপশন খ") */
  name: string;
  /** ঘর বাছার মোডে: "প্রশ্ন: এখানে নিবিড়কে বসান" */
  place: string;
  /** বসানো থাকলে: "প্রশ্ন-এ বসানো নিবিড়: কথা খুলুন" */
  open: string;
  /** টেনে আনার সময়: "এখানে বসবে" */
  dropHere: string;
};

// নিবিড় যে ঘরে বসতে পারে (spec ২.৪)। ভাসমান নিবিড় `data-nibir-target` দেখে ঘর চেনে।
// - টেনে আনার সময় ভাসমান নিবিড় এই div-এ `data-nibir-over` বসায় → দাগ আর "এখানে বসবে"।
// - ঘর বাছার মোডে পুরো ঘর ঢেকে একটা button (keyboard-এ Tab দিয়েও বাছা যায়; ভেতরের input তখন inert)।
// - বসানো থাকলে কোণে নিবিড়ের ছোট মুখ আর নম্বর; চাপলে কথা বলার box।
export function NibirTarget({
  targetId,
  labels,
  className,
  inline = false,
  children,
}: {
  targetId: string;
  labels: NibirTargetLabels;
  className?: string;
  /** ঘর নিজেই কথার box দেখায় (Q3-6) */
  inline?: boolean;
  children: React.ReactNode;
}) {
  const nibir = useSyncExternalStore(subscribeNibir, getNibir, getServerNibir);
  const pin = nibir.pins.find((item) => item.targetId === targetId);
  const active = nibir.activeTargetId === targetId;

  return (
    <div
      data-nibir-target={targetId}
      data-nibir-label={labels.name}
      data-nibir-inline={inline ? "true" : undefined}
      className={cn(
        "group/nibir relative rounded-[10px] outline-offset-4 data-[nibir-over]:outline-2 data-[nibir-over]:outline-primary data-[nibir-over]:outline-dashed",
        active && "outline-2 outline-primary",
        className
      )}
    >
      {/* বাছার মোডে ভেতরের ঘর inert: Tab সরাসরি এক "এখানে বসান" থেকে পরেরটায় যায় */}
      <div inert={nibir.picking} className="contents">
        {children}
      </div>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -top-3 right-3 z-10 hidden rounded-full bg-primary px-2.5 py-0.5 text-xs font-bold text-primary-foreground group-data-[nibir-over]/nibir:block"
      >
        {labels.dropHere}
      </span>
      {nibir.picking && (
        <button
          type="button"
          data-nibir-place=""
          onClick={() => placeNibir(targetId, labels.name, undefined, inline)}
          className={cn(
            "absolute -inset-1 z-10 flex items-start justify-end rounded-[10px] border-2 border-dashed border-primary bg-primary/5 p-1.5 text-xs font-bold text-primary hover:bg-primary/10",
            focusRing
          )}
        >
          <span className="rounded-full bg-background px-2 py-0.5">{labels.place}</span>
        </button>
      )}
      {pin && !nibir.picking && (
        <button
          type="button"
          onClick={() => openNibir(targetId)}
          aria-label={labels.open}
          aria-expanded={active}
          className={cn(
            "absolute -top-3.5 -right-2 z-10 flex min-h-8 items-center gap-1 rounded-full bg-foreground py-0.5 pr-2.5 pl-1 text-[13px] font-bold text-background shadow-md",
            focusRing
          )}
        >
          <NibirFace className="size-6" />
          {pin.n}
        </button>
      )}
    </div>
  );
}
