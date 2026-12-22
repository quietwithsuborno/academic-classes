import { BookOpenIcon } from "lucide-react";
import { cn } from "@/lib/utils";

// ই-বুকের প্রচ্ছদ। আসল ছবি এখনো নেই (spec-এর Open items: "প্রচ্ছদ"), তাই বিষয়ের নামসহ একটা সাধারণ
// প্রচ্ছদ (বইয়ের নাম card-এ নিচেই আছে, তাই এখানে আবার না)। Admin প্রচ্ছদ দিলে এখানে `next/image` বসবে;
// card-এর মাপ একই থাকবে।
export function EbookCover({ subject, className }: { subject: string; className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "flex aspect-[9/8] flex-col items-center justify-center gap-2 overflow-hidden border-b bg-linear-to-br from-secondary to-muted p-3",
        className
      )}
    >
      <span className="flex size-12 items-center justify-center rounded-xl bg-card/80 text-primary lg:size-14">
        <BookOpenIcon className="size-6 lg:size-7" />
      </span>
      <span className="text-center text-sm font-semibold text-primary lg:text-[15px]">{subject}</span>
    </div>
  );
}
