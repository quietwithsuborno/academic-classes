"use client";

import { useState, useTransition } from "react";
import { PlusIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { outlineButton } from "@/components/common/buttons";
import { WordsField } from "@/components/staff/words-field";
import type { MentorSubject } from "@/lib/api/staff-types";
import type { Words } from "@/lib/course-editor/text";
import { addSubject, type SubjectProblem } from "@/lib/site-editor/mentor-subjects";
import { cn } from "@/lib/utils";

// নতুন বিষয়। নিজে <form> না, কারণ নতুন মেন্টরের form-এর ভেতরেও বসে।
export function NewSubject({
  subjects,
  autoFocus,
  picks,
  onAdded,
}: {
  subjects: MentorSubject[];
  autoFocus?: boolean;
  /** যোগ করে সাথে সাথে বেছেও নেয়, তাই আগে থেকে থাকা বিষয় দিলেও কাজ হয় */
  picks?: boolean;
  onAdded: (subjects: MentorSubject[], id: string) => void;
}) {
  const t = useTranslations("MentorAdmin.subjects");
  const [name, setName] = useState<Words>({ bn: "", en: "" });
  const [problem, setProblem] = useState<SubjectProblem | "exists" | null>(null);
  const [isPending, startTransition] = useTransition();
  const add = () =>
    startTransition(async () => {
      const result = await addSubject(subjects, name);
      if (!result.ok) return setProblem(result.problem);
      if (!result.id) return setProblem("failed");
      if (!picks && subjects.some(({ id }) => id === result.id)) return setProblem("exists");
      setName({ bn: "", en: "" });
      onAdded(result.subjects, result.id);
    });

  return (
    <div
      className="flex flex-col items-start gap-3 rounded-[10px] border p-3.5"
      onKeyDown={(event) => {
        if (event.key !== "Enter" || !(event.target instanceof HTMLInputElement)) return;
        event.preventDefault();
        if (!isPending) add();
      }}
    >
      <div className="w-full">
        <WordsField
          label={t("newName")}
          value={name}
          onChange={(next) => {
            setName(next);
            setProblem(null);
          }}
          english
          hint={t("newHint")}
          error={problem && t(`problems.${problem}`)}
          autoFocus={autoFocus}
        />
      </div>
      <button type="button" disabled={isPending || !name.bn.trim()} onClick={add} className={cn(outlineButton)}>
        <PlusIcon aria-hidden="true" className="size-[18px]" />
        {t("add")}
      </button>
    </div>
  );
}
