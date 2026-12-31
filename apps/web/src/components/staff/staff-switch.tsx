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
      className={cn("group flex min-h-12 w-full items-center justify-between gap-4 rounded-md py-1.5 text-left text-[15px]", focusRing)}
    >
      <span className="min-w-0">{children}</span>
      <span
        aria-hidden="true"
        className={cn("relative h-[26px] w-11 shrink-0 rounded-full transition-[background-color,box-shadow] duration-200 group-hover:shadow-[0_0_0_4px_color-mix(in_srgb,var(--primary)_16%,transparent)] motion-reduce:transition-none", checked ? "bg-primary" : "bg-input")}
      >
        <span
          className={cn(
            "absolute top-[3px] left-[3px] size-5 rounded-full bg-white shadow-sm transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] motion-reduce:transition-none",
            checked && "translate-x-[18px]",
          )}
        />
      </span>
    </button>
  );
}
