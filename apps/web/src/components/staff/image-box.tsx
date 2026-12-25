"use client";

import { useRef } from "react";
import Image from "next/image";
import { CheckIcon } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { outlineButton } from "@/components/common/buttons";
import type { Locale } from "@/i18n/config";
import { imageTypes } from "@/lib/api/image-upload";
import { formatPercent } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { ImageUpload } from "./use-image-upload";

// একটা ছবি তোলা আর বদলানো (G-23 কোর্সের ছবি, G-08 শ্রেণির icon)। নতুনটা পুরো তৈরি না হওয়া পর্যন্ত আগেরটাই থাকে।
export function ImageBox({
  image: { upload, start, stop, undo },
  url,
  title,
  hint,
  square = false,
}: {
  image: ImageUpload;
  /** এখনকার ছবি */
  url: string | null;
  title: string;
  hint: string;
  /** ছোট চৌকো icon; নইলে ১৬:৯ */
  square?: boolean;
}) {
  const t = useTranslations("CourseAdmin.image");
  const tc = useTranslations("CourseAdmin");
  const locale = useLocale() as Locale;
  const input = useRef<HTMLInputElement>(null);
  const isUploading = upload.state === "uploading";
  const percent = isUploading ? Math.round(upload.part * 100) : 0;
  const kept = url ? ` ${t("kept")}` : "";

  return (
    <div className="flex flex-wrap items-center gap-5">
      <div
        className={cn(
          "relative grid max-w-full place-items-center overflow-hidden rounded-[10px] border bg-muted text-center text-sm text-muted-foreground",
          square ? "size-[88px]" : "aspect-video w-[300px]",
        )}
      >
        {url ? <Image src={url} alt="" fill sizes={square ? "88px" : "300px"} className="object-cover" /> : t("none")}
      </div>
      <div className="flex min-w-0 flex-[1_1_260px] flex-col gap-2 text-[15px]">
        <p>
          <b>{title}</b> · {t("rules")}
        </p>
        {/* একই file আবার বাছলেও যাতে ধরা পড়ে, তাই শেষে খালি করা */}
        <input
          ref={input}
          type="file"
          accept={imageTypes.join(",")}
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) void start(file);
          }}
        />
        <div role="status" className="flex flex-col gap-2">
          {isUploading && (
            <>
              <span>{percent < 100 ? t("uploading", { percent: formatPercent(percent, locale) }) : t("making")}</span>
              <span
                role="progressbar"
                aria-label={t("progress")}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={percent}
                className="h-2 max-w-[300px] overflow-hidden rounded-full bg-muted"
              >
                <span className="block h-full origin-left bg-primary" style={{ transform: `scaleX(${percent / 100})` }} />
              </span>
            </>
          )}
          {upload.state === "done" && (
            <span className="flex items-center gap-1.5 font-semibold text-success">
              <CheckIcon aria-hidden="true" className="size-[18px]" />
              {t("done")}
            </span>
          )}
          {upload.state === "rejected" && (
            <span className="text-destructive">
              <b>{t("badTitle")}</b> {t(`bad.${upload.why}`)}
              {kept}
            </span>
          )}
          {(upload.state === "failed" || upload.state === "loggedOut") && (
            <span className="text-destructive">
              <b>{t("failTitle")}</b> {t(upload.state === "failed" ? "fail" : "loggedOut")}
              {kept}
            </span>
          )}
          {upload.state === "undoFailed" && <span className="text-destructive">{t("undoFailed")}</span>}
        </div>
        <div className="flex flex-wrap gap-2.5">
          {isUploading ? (
            <button type="button" onClick={stop} className={cn(outlineButton, percent === 100 && "invisible")}>
              {t("stop")}
            </button>
          ) : (
            <>
              {(upload.state === "failed" || upload.state === "loggedOut") && (
                <button type="button" onClick={() => void start(upload.file)} className={outlineButton}>
                  {tc("retry")}
                </button>
              )}
              {upload.state === "done" && upload.before && (
                <button type="button" onClick={() => void undo(upload.before!)} className={outlineButton}>
                  {t("undo")}
                </button>
              )}
              <button type="button" onClick={() => input.current?.click()} className={outlineButton}>
                {t(!url ? "add" : upload.state === "idle" ? "change" : "another")}
              </button>
            </>
          )}
        </div>
        <span className="text-sm text-muted-foreground">{hint}</span>
      </div>
    </div>
  );
}
