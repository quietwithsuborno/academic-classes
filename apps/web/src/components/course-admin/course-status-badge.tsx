import { cn } from "@/lib/utils";
import type { StaffCourse } from "@/lib/api/staff-types";

const looks: Record<StaffCourse["status"], string> = {
  draft: "border-[1.5px] border-muted-foreground",
  published: "bg-success text-success-foreground",
  archived: "bg-muted text-muted-foreground",
  discarded: "border-[1.5px] border-dashed border-muted-foreground text-muted-foreground",
};

export function CourseStatusBadge({ status, label }: { status: StaffCourse["status"]; label: string }) {
  return (
    <span className={cn("inline-flex min-h-[26px] shrink-0 items-center rounded-full px-2.5 text-[13px] font-semibold", looks[status])}>
      {label}
    </span>
  );
}
