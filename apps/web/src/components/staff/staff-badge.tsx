import { cn } from "@/lib/utils";

/** সাইটে আছে (সবুজ) বা নেই (ধূসর) */
export function StaffBadge({ on, children }: { on: boolean; children: string }) {
  return (
    <span
      className={cn(
        "inline-flex min-h-[26px] shrink-0 items-center rounded-full px-2.5 text-[13px] font-semibold",
        on ? "bg-success text-success-foreground" : "bg-muted text-muted-foreground",
      )}
    >
      {children}
    </span>
  );
}
