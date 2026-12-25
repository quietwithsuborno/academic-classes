"use client";

import { CheckIcon, CircleAlertIcon, LoaderCircleIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { outlineButton } from "@/components/common/buttons";
import type { SyncState } from "@/lib/course-editor/course-saver";

// নিজে জমা হওয়া form-এর লেখা কোথায় আছে, সবসময় চোখে: ঠিক থাকলে এক লাইন, না হলে উপরে আটকে থাকা box।
export function SyncStatus({
  sync,
  isSending,
  isSaving,
  isHeld,
  isWaiting,
  onRetry,
  onOpenConflict,
}: {
  sync: SyncState;
  isSending: boolean;
  /** কিছু লেখা এখনো পথে, বা পাঠানোর অপেক্ষায় */
  isSaving: boolean;
  /** কোনো ঘরের লেখা ঠিক না করলে জমা হবে না */
  isHeld: boolean;
  /** জমা আছে, সাইটে যায়নি */
  isWaiting: boolean;
  onRetry: () => void;
  onOpenConflict: () => void;
}) {
  const t = useTranslations("CourseAdmin.sync");
  const tc = useTranslations("CourseAdmin.conflict");
  const ta = useTranslations("CourseAdmin");
  const isTrouble = sync !== "idle";

  return (
    <div role="status" className={isTrouble ? "sticky top-[76px] z-20 lg:top-[85px]" : "text-sm text-muted-foreground"}>
      {isTrouble ? (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2.5 rounded-[10px] border-[1.5px] border-destructive bg-card px-3.5 py-2.5 text-[15px] shadow-lg">
          <CircleAlertIcon aria-hidden="true" className="size-5 shrink-0 text-destructive" />
          <p className="min-w-0 flex-[1_1_240px]">{t(sync)}</p>
          {sync === "conflict" ? (
            <button type="button" onClick={onOpenConflict} className={outlineButton}>
              {tc("open")}
            </button>
          ) : (
            <button type="button" disabled={isSending} onClick={onRetry} className={outlineButton}>
              {isSending && <LoaderCircleIcon aria-hidden="true" className="size-4 animate-spin motion-reduce:animate-none" />}
              {ta("retry")}
            </button>
          )}
        </div>
      ) : (
        <p className="flex min-h-6 items-center gap-1.5">
          {isSaving ? (
            <>
              <LoaderCircleIcon aria-hidden="true" className="size-4 animate-spin motion-reduce:animate-none" />
              {t("saving")}
            </>
          ) : isHeld ? (
            <>
              <CircleAlertIcon aria-hidden="true" className="size-4 text-destructive" />
              <span className="font-medium text-destructive">{t("held")}</span>
            </>
          ) : (
            <>
              <CheckIcon aria-hidden="true" className="size-4 text-success" />
              {t(isWaiting ? "waiting" : "saved")}
            </>
          )}
        </p>
      )}
    </div>
  );
}
