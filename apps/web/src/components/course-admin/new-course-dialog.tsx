"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { PlusIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { filledButton, outlineButton } from "@/components/common/buttons";
import { QbAiDialog } from "@/components/qb-ai/qb-ai-dialog";
import { QbSelect } from "@/components/qb-papers/qb-paper-fields";
import { showQbToast } from "@/components/question-bank/qb-toast";
import { StaffTextField } from "@/components/staff/staff-field";
import { routes } from "@/config/site";
import { api } from "@/lib/api/client";
import { answerTime, ask } from "@/lib/api/staff-call";
import { limits } from "@/lib/course-editor/course-form";
import { isSlug, slugFrom } from "@/lib/slug";
import { copyChoices } from "./course-list-actions";

type Option = { value: string; label: string };
type FieldError = { field: "name" | "slug" | "form"; text: string };

// G-22 নতুন কোর্স (AS-B04): নাম থেকে কিওয়ার্ড নিজে বসে; আগের কোর্স বাছলে শ্রেণি সেখান থেকেই আসে।
export function NewCourseButton({ grades }: { grades: Option[] }) {
  const t = useTranslations("CourseAdmin");
  const ta = useTranslations("Admin");
  const [open, setOpen] = useState(false);
  const [copies, setCopies] = useState<Option[]>([]);

  const show = () => {
    setOpen(true);
    // না এলে শুধু কপির তালিকা ফাঁকা থাকে, নতুন কোর্স তবু বানানো যায়
    void copyChoices().then(setCopies, () => undefined);
  };
  return (
    <>
      <button type="button" onClick={show} className={filledButton}>
        <PlusIcon aria-hidden="true" className="size-[18px]" />
        {t("newCourse")}
      </button>
      <QbAiDialog open={open} onClose={() => setOpen(false)} title={t("newCourse")} closeLabel={ta("close")}>
        <NewCourseForm grades={grades} copies={copies} onClose={() => setOpen(false)} />
      </QbAiDialog>
    </>
  );
}

function NewCourseForm({ grades, copies, onClose }: { grades: Option[]; copies: Option[]; onClose: () => void }) {
  const t = useTranslations("CourseAdmin");
  const ta = useTranslations("Admin");
  const router = useRouter();
  const [name, setName] = useState("");
  /** null: এখনো নাম থেকেই আসছে */
  const [ownSlug, setOwnSlug] = useState<string | null>(null);
  const [copyFrom, setCopyFrom] = useState("");
  const [gradeId, setGradeId] = useState(grades[0]?.value ?? "");
  const [error, setError] = useState<FieldError | null>(null);
  const [isPending, startTransition] = useTransition();
  const slug = ownSlug ?? slugFrom(name);
  const errorOf = (field: FieldError["field"]) => (error?.field === field ? error.text : null);

  const create = () => {
    const title = { bn: name.trim().normalize("NFC") };
    if (!title.bn) return setError({ field: "name", text: t("new.errors.name") });
    if (title.bn.length > limits.title) return setError({ field: "name", text: t("new.errors.nameLong") });
    if (!isSlug(slug)) return setError({ field: "slug", text: t("new.errors.slug") });
    if (!copyFrom && !gradeId) return setError({ field: "form", text: t("new.noGrades") });
    setError(null);
    startTransition(async () => {
      const signal = answerTime();
      const answer = copyFrom
        ? await ask(api.POST("/api/v1/staff/courses/{id}/copy", { params: { path: { id: copyFrom } }, body: { title, slug }, signal }))
        : await ask(api.POST("/api/v1/staff/courses", { body: { title, slug, gradeId }, signal }));
      if (!answer.ok) {
        if (answer.code === "SLUG_TAKEN") return setError({ field: "slug", text: t("new.errors.taken") });
        return setError({ field: "form", text: t(answer.reached ? "new.errors.failed" : "new.errors.offline") });
      }
      if ("imageFailed" in answer.data && answer.data.imageFailed) showQbToast(t("new.imageFailed"));
      const { id } = answer.data;
      // Next তালিকার page-টা লুকিয়ে রেখে দেয়। Dialog বন্ধ না করলে ফিরে এসে আবার খোলা পাওয়া যেত, আর এক চাপে দ্বিতীয় কোর্স হতো।
      // একই transition-এ, তাই নতুন page আসার আগে dialog সরে না।
      startTransition(() => {
        router.push(routes.staffCourse(id));
        onClose();
      });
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
      <StaffTextField label={t("new.name")} value={name} onChange={setName} error={errorOf("name")} autoFocus />
      <StaffTextField label={t("new.slug")} value={slug} onChange={setOwnSlug} hint={t("new.slugHint")} error={errorOf("slug")} lang="en" />
      <QbSelect
        label={t("new.copyFrom")}
        value={copyFrom}
        onChange={setCopyFrom}
        options={[{ value: "", label: t("new.noCopy") }, ...copies]}
      />
      {copyFrom ? (
        <p className="text-sm text-muted-foreground">{t("new.copyHint")}</p>
      ) : (
        <QbSelect label={t("grade")} value={gradeId} onChange={setGradeId} options={grades} />
      )}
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
