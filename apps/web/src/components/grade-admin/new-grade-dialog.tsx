"use client";

import { useState, useTransition } from "react";
import { PlusIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { filledButton, outlineButton } from "@/components/common/buttons";
import { QbAiDialog } from "@/components/qb-ai/qb-ai-dialog";
import { QbTick } from "@/components/qb-papers/qb-paper-fields";
import { StaffTextField } from "@/components/staff/staff-field";
import { api } from "@/lib/api/client";
import { answerTime, ask } from "@/lib/api/staff-call";
import type { QbClass, StaffGrade } from "@/lib/api/staff-types";
import { cleaned, textOf, tooLong } from "@/lib/course-editor/text";
import { isSlug, slugFrom } from "@/lib/slug";
import { gradeLimits } from "./grade-saver";
import { InstitutionSelect } from "./institution-select";
import { fetchClasses } from "./subjects-card";

type Props = {
  /** যেগুলো কোনো শ্রেণির সাথে জোড়া আছে */
  usedClasses: string[];
  onClasses: (classes: QbClass[]) => void;
  onAdded: (grades: StaffGrade[]) => void;
};
type FieldError = { field: "name" | "description" | "slug" | "form"; text: string };

// G-08 নতুন শ্রেণি। প্রশ্নব্যাংকের শ্রেণিটাও এখানেই তৈরি হয়, তাই দুই জায়গায় দুবার লিখতে হয় না। শুরুতে সাইটে লুকানো।
export function NewGradeButton(props: Props) {
  const t = useTranslations("GradeAdmin.new");
  const ta = useTranslations("Admin");
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={outlineButton}>
        <PlusIcon aria-hidden="true" className="size-[18px]" />
        {t("title")}
      </button>
      <QbAiDialog open={open} onClose={close} title={t("title")} closeLabel={ta("close")}>
        <NewGradeForm {...props} onClose={close} />
      </QbAiDialog>
    </>
  );
}

function NewGradeForm({ usedClasses, onClasses, onAdded, onClose }: Props & { onClose: () => void }) {
  const t = useTranslations("GradeAdmin");
  const tc = useTranslations("CourseAdmin");
  const ta = useTranslations("Admin");
  const [name, setName] = useState({ bn: "", en: "" });
  const [description, setDescription] = useState("");
  const [ownSlug, setOwnSlug] = useState<string | null>(null);
  const [institution, setInstitution] = useState<StaffGrade["institution"]>("school");
  const [hasGroups, setHasGroups] = useState(false);
  const [error, setError] = useState<FieldError | null>(null);
  const [isPending, startTransition] = useTransition();
  const slug = ownSlug ?? slugFrom(name.bn);
  const errorOf = (field: FieldError["field"]) => (error?.field === field ? error.text : null);
  const failed = (reached: boolean) => setError({ field: "form", text: t(reached ? "new.failed" : "new.offline") });

  /** আগেরবার মাঝপথে থেমে থাকলে প্রশ্নব্যাংকের শ্রেণিটা তৈরি হয়ে আছে; সেটাই নেওয়া, নইলে NAME_TAKEN-এ আটকে যেত */
  const findOrAddClass = async () => {
    const list = await fetchClasses();
    if (!list.ok) return list;
    const same = list.data.classes.find((one) => cleaned(one.name.bn) === cleaned(name.bn));
    if (same) {
      const isFree = !same.archived && !usedClasses.includes(same.id);
      return isFree ? { ok: true as const, data: { id: same.id } } : { ok: false as const, reached: true, code: "NAME_TAKEN" as const };
    }
    return ask(api.POST("/api/v1/staff/qb/classes", { body: { name: textOf(name) }, signal: answerTime() }));
  };
  const create = () => {
    const words = { bn: description, en: "" };
    if (!name.bn.trim()) return setError({ field: "name", text: tc("problems.title") });
    if (tooLong(name, gradeLimits.name)) return setError({ field: "name", text: tc("problems.tooLong") });
    if (!description.trim()) return setError({ field: "description", text: tc("problems.missing") });
    if (tooLong(words, gradeLimits.description)) return setError({ field: "description", text: tc("problems.tooLong") });
    if (!isSlug(slug)) return setError({ field: "slug", text: t("new.slugError") });
    setError(null);
    startTransition(async () => {
      const qbClass = await findOrAddClass();
      if (!qbClass.ok) {
        return qbClass.code === "NAME_TAKEN" ? setError({ field: "name", text: t("new.nameTaken") }) : failed(qbClass.reached);
      }
      const body = { slug, name: textOf(name), description: textOf(words), institution, hasGroups, qbClassId: qbClass.data.id };
      const answer = await ask(api.POST("/api/v1/staff/grades", { body, signal: answerTime() }));
      if (!answer.ok) {
        return answer.code === "SLUG_TAKEN" ? setError({ field: "slug", text: t("new.slugTaken") }) : failed(answer.reached);
      }
      const classes = await fetchClasses();
      if (classes.ok) onClasses(classes.data.classes);
      onAdded(answer.data.grades);
      onClose();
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
      <StaffTextField label={t("nameBn")} value={name.bn} onChange={(bn) => setName({ ...name, bn })} error={errorOf("name")} lang="bn" autoFocus />
      <StaffTextField label={t("nameEn")} value={name.en} onChange={(en) => setName({ ...name, en })} lang="en" />
      <StaffTextField
        label={t("description")}
        value={description}
        onChange={setDescription}
        hint={t("descriptionHint")}
        error={errorOf("description")}
        lang="bn"
      />
      <StaffTextField label={t("new.slug")} value={slug} onChange={setOwnSlug} hint={t("new.slugHint")} error={errorOf("slug")} lang="en" />
      <InstitutionSelect value={institution} onChange={setInstitution} />
      <QbTick checked={hasGroups} onChange={setHasGroups}>
        {t("hasGroups")}
      </QbTick>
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
