"use client";

import { CheckIcon, CircleAlertIcon, LoaderCircleIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { outlineButton } from "@/components/common/buttons";
import { useEditor } from "./editor-context";

// G-23 লেখা কোথায় আছে, সবসময় চোখে: ঠিক থাকলে এক লাইন, না হলে উপরে আটকে থাকা box।
export function SaveStatus({ onOpenConflict }: { onOpenConflict: () => void }) {
  const t = useTranslations("CourseAdmin");
  const { saver, state, view } = useEditor();
  const { sync } = state;
  const isHeld = view.held.content || view.held.listing;
  const isTrouble = sync !== "idle";
  // এক সেকেন্ডের অপেক্ষাটাও "জমা হচ্ছে": তখনো পুরোটা জমা হয়নি
  const isSaving = state.sending || view.dirty.content || view.dirty.listing;

  return (
    <div role="status" className={isTrouble ? "sticky top-[76px] z-20 lg:top-[85px]" : "text-sm text-muted-foreground"}>
      {isTrouble ? (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2.5 rounded-[10px] border-[1.5px] border-destructive bg-card px-3.5 py-2.5 text-[15px] shadow-lg">
          <CircleAlertIcon aria-hidden="true" className="size-5 shrink-0 text-destructive" />
          <p className="min-w-0 flex-[1_1_240px]">{t(`sync.${sync}`)}</p>
          {sync === "conflict" ? (
            <button type="button" onClick={onOpenConflict} className={outlineButton}>
              {t("conflict.open")}
            </button>
          ) : (
            <button type="button" disabled={state.sending} onClick={() => void saver.save()} className={outlineButton}>
              {state.sending && <LoaderCircleIcon aria-hidden="true" className="size-4 animate-spin motion-reduce:animate-none" />}
              {t("retry")}
            </button>
          )}
        </div>
      ) : (
        <p className="flex min-h-6 items-center gap-1.5">
          {isSaving ? (
            <>
              <LoaderCircleIcon aria-hidden="true" className="size-4 animate-spin motion-reduce:animate-none" />
              {t("sync.saving")}
            </>
          ) : isHeld ? (
            <>
              <CircleAlertIcon aria-hidden="true" className="size-4 text-destructive" />
              <span className="font-medium text-destructive">{t("sync.held")}</span>
            </>
          ) : (
            <>
              <CheckIcon aria-hidden="true" className="size-4 text-success" />
              {t(view.waiting ? "sync.waiting" : "sync.saved")}
            </>
          )}
        </p>
      )}
    </div>
  );
}
