"use client";

import { useState, useSyncExternalStore, useTransition } from "react";
import { useTranslations } from "next-intl";
import { filledButton, outlineButton } from "@/components/common/buttons";
import { showQbToast } from "@/components/question-bank/qb-toast";
import type { DraftResult, DraftSaver } from "@/lib/draft-saver";
import { cn } from "@/lib/utils";
import { StaffConfirm } from "./staff-confirm";
import { SyncStatus } from "./sync-status";

// নিজে জমা হওয়া form-এর (`DraftSaver`) দুটো অংশ, শ্রেণি, মেন্টর আর সাইটের লেখায় একই: লেখা কোথায় আছে, আর "সাইটে দিন"।

export const useDraft = <Form, Value>(saver: DraftSaver<Form, Value>) =>
  useSyncExternalStore(saver.subscribe, saver.getState, saver.getState);

/** `isHeld`: কোনো ঘরের লেখা ঠিক না করলে জমা হবে না */
export function DraftSync<Form, Value>({ saver, isHeld }: { saver: DraftSaver<Form, Value>; isHeld: boolean }) {
  const t = useTranslations("CourseAdmin.conflict");
  const ta = useTranslations("Admin");
  const { sync, sending, waiting } = useDraft(saver);
  const [isAsking, setIsAsking] = useState(false);
  return (
    <>
      <SyncStatus
        sync={sync}
        isSending={sending}
        isSaving={sending || (saver.isUnsaved() && !isHeld)}
        isHeld={isHeld}
        isWaiting={waiting}
        onRetry={() => void saver.save()}
        onOpenConflict={() => setIsAsking(true)}
      />
      {isAsking && (
        <StaffConfirm
          title={t("title")}
          confirmLabel={t("open")}
          cancelLabel={t("back")}
          onConfirm={async () => ((await saver.openNewest()) ? null : t("failed"))}
          onClose={() => setIsAsking(false)}
        >
          <p>{ta("conflictText")}</p>
          <p>{t("keep")}</p>
        </StaffConfirm>
      )}
    </>
  );
}

/** সাইটে যায়নি এমন কিছু থাকলে তবেই দেখা যায় */
export function DraftButtons<Form, Value>({
  saver,
  problem,
  onProblem,
  finish,
  className,
}: {
  saver: DraftSaver<Form, Value>;
  /** এখন সাইটে দেওয়া না গেলে কেন; "সাইটে দিন" চাপলে দেখায়, ঠিক হলে নিজে চলে যায় */
  problem: string | null;
  onProblem?: () => void;
  finish: (what: "apply" | "reset") => Promise<DraftResult>;
  className?: string;
}) {
  const t = useTranslations("CourseAdmin");
  const ta = useTranslations("Admin");
  const { waiting } = useDraft(saver);
  const [isDropping, setIsDropping] = useState(false);
  const [isTold, setIsTold] = useState(false);
  const [failure, setError] = useState<string | null>(null);
  const error = (isTold ? problem : null) ?? failure;
  const [isPending, startTransition] = useTransition();
  const explain = (result: DraftResult) => (result === "done" ? null : ta(`results.${result}`));

  const apply = () => {
    setError(null);
    setIsTold(problem !== null);
    if (problem) return onProblem?.();
    startTransition(async () => {
      const result = await finish("apply");
      if (result === "done") showQbToast(t("done.apply"));
      setError(explain(result));
    });
  };
  const drop = async () => {
    const result = await finish("reset");
    if (result === "done") {
      setError(null);
      showQbToast(t("done.drop"));
    }
    return explain(result);
  };

  return (
    <>
      {(waiting || saver.isUnsaved()) && (
        <div className={cn("flex flex-wrap items-center gap-2.5", className)}>
          <button type="button" disabled={isPending} onClick={() => setIsDropping(true)} className={outlineButton}>
            {t("drop")}
          </button>
          <button type="button" disabled={isPending} onClick={apply} className={filledButton}>
            {t("apply")}
          </button>
          {error && (
            <p role="alert" className="w-full text-[15px] font-medium text-destructive">
              {error}
            </p>
          )}
        </div>
      )}
      {isDropping && (
        <StaffConfirm title={t("dropAsk")} confirmLabel={t("drop")} cancelLabel={ta("cancel")} onConfirm={drop} onClose={() => setIsDropping(false)}>
          <p>{t("dropText")}</p>
        </StaffConfirm>
      )}
    </>
  );
}
