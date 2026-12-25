"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { PlusIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { filledButton, outlineButton } from "@/components/common/buttons";
import { QbAiDialog } from "@/components/qb-ai/qb-ai-dialog";
import { StaffTextField } from "@/components/staff/staff-field";
import { routes } from "@/config/site";
import { api } from "@/lib/api/client";
import { answerTime, ask } from "@/lib/api/staff-call";
import type { MentorSubject } from "@/lib/api/staff-types";
import { textOf } from "@/lib/course-editor/text";
import { wordsProblem } from "@/lib/site-editor/field-problems";
import { mentorLimits } from "@/lib/site-editor/mentor-form";
import { isSlug, slugFrom } from "@/lib/slug";
import { SubjectField } from "./subject-field";

type Props = { subjects: MentorSubject[]; onSubjects: (subjects: MentorSubject[]) => void };
type FieldError = { field: "name" | "university" | "subject" | "slug" | "form"; text: string };

// G-24 নতুন মেন্টর: শুধু যেটুকু ছাড়া তৈরি হয় না, বাকিটা পরের page-এ।
export function NewMentorButton(props: Props) {
  const t = useTranslations("MentorAdmin.new");
  const ta = useTranslations("Admin");
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={filledButton}>
        <PlusIcon aria-hidden="true" className="size-[18px]" />
        {t("title")}
      </button>
      <QbAiDialog open={open} onClose={close} title={t("title")} closeLabel={ta("close")}>
        <NewMentorForm {...props} onClose={close} />
      </QbAiDialog>
    </>
  );
}

function NewMentorForm({ subjects, onSubjects, onClose }: Props & { onClose: () => void }) {
  const t = useTranslations("MentorAdmin");
  const ta = useTranslations("Admin");
  const router = useRouter();
  const [name, setName] = useState("");
  const [university, setUniversity] = useState("");
  const [subjectId, setSubjectId] = useState<string | null>(null);
  const [ownSlug, setOwnSlug] = useState<string | null>(null);
  const [error, setError] = useState<FieldError | null>(null);
  const [isPending, startTransition] = useTransition();
  const slug = ownSlug ?? slugFrom(name);
  const errorOf = (field: FieldError["field"]) => (error?.field === field ? error.text : null);

  const create = () => {
    const words = { name: { bn: name, en: "" }, university: { bn: university, en: "" } };
    for (const field of ["name", "university"] as const) {
      const problem = wordsProblem(words[field], mentorLimits[field], { required: true });
      if (problem) return setError({ field, text: ta(`problems.${problem}`) });
    }
    if (!subjectId) return setError({ field: "subject", text: ta("problems.missing") });
    if (!isSlug(slug)) return setError({ field: "slug", text: t("new.slugError") });
    setError(null);
    startTransition(async () => {
      const body = { slug, name: textOf(words.name), university: textOf(words.university), subjectId };
      const answer = await ask(api.POST("/api/v1/staff/mentors", { body, signal: answerTime() }));
      if (answer.ok) return router.push(routes.staffMentor(answer.data.id));
      if (answer.code === "SLUG_TAKEN") return setError({ field: "slug", text: t("new.slugTaken") });
      setError({ field: "form", text: t(answer.reached ? "new.failed" : "new.offline") });
    });
  };

  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        create();
      }}
    >
      <StaffTextField label={t("name")} value={name} onChange={setName} error={errorOf("name")} lang="bn" autoFocus />
      <StaffTextField label={t("university")} value={university} onChange={setUniversity} error={errorOf("university")} lang="bn" />
      <div className="flex flex-col gap-1.5">
        <SubjectField subjects={subjects} value={subjectId} onChange={setSubjectId} onSubjects={onSubjects} />
        {errorOf("subject") && <p className="text-sm font-medium text-destructive">{errorOf("subject")}</p>}
      </div>
      <StaffTextField label={t("new.slug")} value={slug} onChange={setOwnSlug} hint={t("new.slugHint")} error={errorOf("slug")} lang="en" />
      <p className="text-sm text-muted-foreground">{t("new.hint")}</p>
      {errorOf("form") && (
        <p role="alert" className="text-sm font-medium text-destructive">
          {errorOf("form")}
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-2.5">
        <button type="button" onClick={onClose} className={outlineButton}>
          {ta("cancel")}
        </button>
        <button type="submit" disabled={isPending} className={filledButton}>
          {t("new.create")}
        </button>
      </div>
    </form>
  );
}
