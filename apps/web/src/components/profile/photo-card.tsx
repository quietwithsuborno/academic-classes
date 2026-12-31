"use client";

import { useState } from "react";
import { CameraIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { PhotoDialog, type PhotoDialogLabels } from "./photo-dialog";
import { Completeness } from "./profile-shell";
import { UserAvatar } from "./user-avatar";

export type PhotoLabels = PhotoDialogLabels & { change: string };

// D-12-এর ছবির card (PF-B01, PF-B02, PF-B07): গোল ছবি আর তার কোণে ক্যামেরার button, পাশে নাম, Gmail,
// Student ID; তথ্য বাকি থাকলে নিচে "৭টির মধ্যে ৪টি দেওয়া"। ক্যামেরা চাপলে "ছবি বদলাও" popup।
export function PhotoCard({
  person,
  canEdit,
  completeness,
  labels,
  maxBytes,
  className,
}: {
  person: { userId: string; name: string; email: string; studentId: string | null };
  canEdit: boolean;
  completeness: { percent: number; title: string; hint: string; label: string } | null;
  labels: PhotoLabels;
  maxBytes: number;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <section aria-label={person.name} className={cn("clay border bg-card p-4 lg:p-5", className)}>
      <div className="flex items-center gap-4">
        <div className="relative shrink-0">
          <UserAvatar userId={person.userId} name={person.name} className="size-[88px] bg-tint-yellow font-heading text-4xl font-bold" />
          {canEdit && <button
            type="button"
            onClick={() => setOpen(true)}
            aria-label={labels.change}
            className="absolute -right-1.5 -bottom-1.5 flex size-11 items-center justify-center rounded-full border-2 border-card bg-primary text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <CameraIcon aria-hidden="true" className="size-[18px]" />
          </button>}
        </div>
        <div className="min-w-0">
          <p className="text-xl leading-snug font-bold break-words">{person.name}</p>
          <p className="truncate text-sm text-muted-foreground">{person.email}</p>
          {person.studentId && <p className="text-sm text-muted-foreground">{person.studentId}</p>}
        </div>
      </div>
      {completeness && <Completeness completeness={completeness} />}
      {open && (
        <PhotoDialog
          userId={person.userId}
          name={person.name}
          labels={labels}
          maxBytes={maxBytes}
          onClose={() => setOpen(false)}
        />
      )}
    </section>
  );
}
