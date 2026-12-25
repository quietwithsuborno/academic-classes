"use client";

import { focusRing } from "@/components/common/buttons";
import { cn } from "@/lib/utils";

/** নামসহ চালু/বন্ধ; পুরো সারিটাই চাপা যায় */
export function StaffSwitch({ checked, onChange, children }: { checked: boolean; onChange: (checked: boolean) => void; children: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={cn("flex min-h-12 w-full items-center justify-between gap-4 rounded-md py-1.5 text-left text-[15px]", focusRing)}
    >
      <span className="min-w-0">{children}</span>
      <span
        aria-hidden="true"
        className={cn("relative h-[26px] w-11 shrink-0 rounded-full transition-colors motion-reduce:transition-none", checked ? "bg-primary" : "bg-input")}
      >
        <span
          className={cn(
            "absolute top-[3px] left-[3px] size-5 rounded-full bg-white shadow-sm transition-transform motion-reduce:transition-none",
            checked && "translate-x-[18px]",
          )}
        />
      </span>
    </button>
  );
}
