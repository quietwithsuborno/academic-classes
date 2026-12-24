import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Staff-এর page-এর একটা অংশ: border-ওয়ালা box, উপরে শিরোনাম */
export function StaffCard({ title, hint, className, children }: { title?: string; hint?: string; className?: string; children: ReactNode }) {
  return (
    <section className={cn("flex min-w-0 flex-col gap-4 rounded-[10px] border bg-card p-4 lg:p-5", className)}>
      {title && (
        <div className="flex flex-col gap-1">
          <h2 className="text-[19px] leading-snug font-bold">{title}</h2>
          {hint && <p className="text-sm text-muted-foreground">{hint}</p>}
        </div>
      )}
      {children}
    </section>
  );
}
