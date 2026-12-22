"use client";

import { useRef, useState, useTransition, type ChangeEvent, type DragEvent, type ReactNode } from "react";
import { CameraIcon, FileIcon, SmartphoneIcon, UploadIcon, XIcon } from "lucide-react";
import { filledButtonLg, outlineButtonLg } from "@/components/common/buttons";
import { openQuestionConfig } from "@/config/site";
import { fillText } from "@/lib/fill-text";
import { formatFileSize, formatNumber } from "@/lib/format";
import { HOMEWORK_ACCEPT, checkHomeworkFile } from "@/lib/homework-files";
import { mockSubmitHomework } from "@/lib/mock-data/homework-actions";
import type { HomeworkFile, Locale } from "@/lib/types";
import { cn } from "@/lib/utils";
import type { HomeworkItem } from "./homework-data";

export type SubmitLabels = {
  title: string;
  back: string;
  dueShort: string;
  choose: string;
  chooseHint: string;
  mergeHint: string;
  chooseMobile: string;
  chooseMobileHint: string;
  camera: string;
  cameraHint: string;
  phoneHint: ReactNode;
  files: string;
  remove: string;
  page: string;
  cancel: string;
  submit: string;
  submitCount: string;
  errorType: string;
  errorSize: string;
  errorCount: string;
  errorSubmit: string;
};

type Picked = HomeworkFile & { key: number };

const EXTENSION: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png" };

const pickerBox =
  "relative flex cursor-pointer flex-col items-center gap-1.5 rounded-[10px] px-4 text-center hover:bg-accent has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-primary";

const toFiles = (list: FileList | null): HomeworkFile[] =>
  Array.from(list ?? [], (file) => ({ name: file.name, sizeBytes: file.size }));

// জমা দেওয়ার popup-এর ভেতরটা (HW-B04)। Desktop: একটা ঘর (টেনেও আনা যায়); mobile/tablet: file বাছা বা camera।
// Camera-র প্রতিটা ছবি "পাতা-১.jpg", "পাতা-২.jpg"…; ছবি মিলিয়ে PDF বানানো backend-এর কাজ।
export function SubmitHomework({
  item,
  labels,
  locale,
  onFilesChange,
  onCancel,
  onSubmitted,
}: {
  item: HomeworkItem;
  labels: SubmitLabels;
  locale: Locale;
  /** File বাছা আছে কি না (থাকলে বাইরে চাপলে popup বন্ধ হয় না) */
  onFilesChange: (hasFiles: boolean) => void;
  onCancel: () => void;
  onSubmitted: () => void;
}) {
  const [files, setFiles] = useState<Picked[]>([]);
  const [errors, setErrors] = useState<string[]>([]);
  const [dragging, setDragging] = useState(false);
  const [pending, startTransition] = useTransition();
  const nextKey = useRef(0);
  const shots = useRef(0);
  const n = (value: number) => formatNumber(value, locale);

  const update = (next: Picked[]) => {
    setFiles(next);
    onFilesChange(next.length > 0);
  };

  const add = (chosen: HomeworkFile[]) => {
    const problems: string[] = [];
    const good: Picked[] = [];
    for (const file of chosen) {
      const problem = checkHomeworkFile(file);
      if (problem) {
        problems.push(
          fillText(problem === "type" ? labels.errorType : labels.errorSize, {
            name: file.name,
            max: n(openQuestionConfig.homeworkMaxFileMb),
          })
        );
      } else {
        good.push({ ...file, key: nextKey.current });
        nextKey.current += 1;
      }
    }
    const all = [...files, ...good];
    if (all.length > openQuestionConfig.homeworkMaxFiles) {
      problems.push(fillText(labels.errorCount, { max: n(openQuestionConfig.homeworkMaxFiles) }));
    }
    setErrors(problems);
    update(all.slice(0, openQuestionConfig.homeworkMaxFiles));
  };

  const onChoose = (event: ChangeEvent<HTMLInputElement>) => {
    add(toFiles(event.target.files));
    // একই file সরিয়ে আবার বাছা যেন যায়
    event.target.value = "";
  };

  const onShot = (event: ChangeEvent<HTMLInputElement>) => {
    const photos = Array.from(event.target.files ?? [], (file) => {
      const extension = EXTENSION[file.type];
      if (!extension) return { name: file.name, sizeBytes: file.size };
      shots.current += 1;
      return { name: `${fillText(labels.page, { number: n(shots.current) })}.${extension}`, sizeBytes: file.size };
    });
    add(photos);
    event.target.value = "";
  };

  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    setDragging(false);
    if (!pending) add(toFiles(event.dataTransfer.files));
  };

  const submit = () => {
    setErrors([]);
    startTransition(async () => {
      let ok = false;
      try {
        ok = await mockSubmitHomework(
          item.id,
          files.map(({ name, sizeBytes }) => ({ name, sizeBytes }))
        );
      } catch {
        // network গেলে নিচের বার্তা
      }
      if (ok) onSubmitted();
      else setErrors([labels.errorSubmit]);
    });
  };

  return (
    // ঘরের বাইরে file ফেললেও browser যেন page ছেড়ে file না খোলে
    <div
      className="flex min-h-0 flex-1 flex-col"
      onDragOver={(event) => {
        event.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false);
      }}
      onDrop={onDrop}
    >
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 py-4 lg:px-6 lg:py-2 [&>*]:shrink-0">
        <div>
          <p className="text-[17px] leading-snug font-bold">{item.title}</p>
          <p className="mt-1 text-sm text-muted-foreground">
            {item.subjectName} · {labels.dueShort} <b className="text-foreground">{item.dueText}</b>
          </p>
        </div>

        <label
          className={cn(
            pickerBox,
            "border-2 border-dashed border-muted-foreground/60 py-6",
            dragging && "border-primary bg-accent"
          )}
        >
          <input type="file" multiple accept={HOMEWORK_ACCEPT} disabled={pending} onChange={onChoose} className="sr-only" />
          <UploadIcon aria-hidden="true" className="size-7 text-primary" />
          <span className="text-base font-bold lg:hidden">{labels.chooseMobile}</span>
          <span className="hidden text-base font-bold lg:inline">{labels.choose}</span>
          <span className="text-sm text-muted-foreground lg:hidden">{labels.chooseMobileHint}</span>
          <span className="hidden text-sm text-muted-foreground lg:inline">{labels.chooseHint}</span>
          <span className="hidden text-sm text-muted-foreground lg:inline">{labels.mergeHint}</span>
        </label>

        <label className={cn(pickerBox, "border border-primary py-4 lg:hidden")}>
          <input
            type="file"
            accept="image/jpeg,image/png"
            capture="environment"
            disabled={pending}
            onChange={onShot}
            className="sr-only"
          />
          <CameraIcon aria-hidden="true" className="size-7 text-primary" />
          <span className="text-base font-bold">{labels.camera}</span>
          <span className="text-sm text-muted-foreground">{labels.cameraHint}</span>
        </label>

        <p className="hidden items-start gap-2.5 rounded-[10px] bg-muted px-3.5 py-2.5 text-sm lg:flex">
          <SmartphoneIcon aria-hidden="true" className="mt-0.5 size-[18px] shrink-0" />
          <span>{labels.phoneHint}</span>
        </p>

        {errors.length > 0 && (
          <ul role="alert" className="text-sm font-medium text-destructive">
            {errors.map((error, index) => (
              <li key={index} className="break-words">
                {error}
              </li>
            ))}
          </ul>
        )}

        {files.length > 0 && (
          <div className="flex flex-col gap-1.5">
            <p aria-live="polite" className="text-sm font-bold">
              {fillText(labels.files, { count: n(files.length) })}
            </p>
            <ul className="flex flex-col gap-1.5">
              {files.map((file) => (
                <li key={file.key} className="flex items-center gap-2.5 rounded-lg border py-1 pr-1.5 pl-3">
                  <FileIcon aria-hidden="true" className="size-[18px] shrink-0" />
                  <span className="flex min-w-0 flex-1 text-[15px]">
                    <span className="truncate">{file.name}</span>
                    <span className="shrink-0 text-muted-foreground">&nbsp;· {formatFileSize(file.sizeBytes, locale)}</span>
                  </span>
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => update(files.filter((other) => other.key !== file.key))}
                    aria-label={fillText(labels.remove, { name: file.name })}
                    className="flex size-11 shrink-0 items-center justify-center rounded-lg hover:bg-accent focus-visible:outline-2 focus-visible:outline-primary"
                  >
                    <XIcon aria-hidden="true" className="size-[18px]" />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <div className="flex justify-end gap-2.5 border-t px-4 pt-3 pb-[max(12px,env(safe-area-inset-bottom))] lg:border-t-0 lg:px-6 lg:pb-5">
        <button type="button" disabled={pending} onClick={onCancel} className={cn(outlineButtonLg, "hidden lg:flex")}>
          {labels.cancel}
        </button>
        <button
          type="button"
          disabled={files.length === 0 || pending}
          aria-busy={pending}
          onClick={submit}
          className={cn(filledButtonLg, "w-full lg:w-auto lg:px-6")}
        >
          <span className="lg:hidden">
            {files.length > 0 ? fillText(labels.submitCount, { count: n(files.length) }) : labels.submit}
          </span>
          <span className="hidden lg:inline">{labels.submit}</span>
        </button>
      </div>
    </div>
  );
}
