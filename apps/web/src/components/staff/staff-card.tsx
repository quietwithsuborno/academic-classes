import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Staff-এর page-এর একটা অংশ: border-ওয়ালা box, উপরে শিরোনাম */
export function StaffCard({
  title,
  hint,
  action,
  className,
  children,
}: {
  title?: string;
  hint?: string;
  /** শিরোনামের ডানে; জায়গা না হলে নিচে */
  action?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section className={cn("flex min-w-0 flex-col gap-4 clay border bg-card p-4 lg:p-5", className)}>
      {title && (
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5">
          <div className="flex min-w-0 flex-col gap-1">
            <h2 className="text-[19px] leading-snug font-bold wrap-anywhere">{title}</h2>
            {hint && <p className="text-sm text-muted-foreground">{hint}</p>}
          </div>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}
