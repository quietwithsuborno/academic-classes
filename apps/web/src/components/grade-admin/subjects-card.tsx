"use client";

import { type FormEvent, useState, useTransition } from "react";
import { PlusIcon } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { filledButton, outlineButton } from "@/components/common/buttons";
import { qbInputClass } from "@/components/qb-papers/qb-paper-fields";
import { showQbToast } from "@/components/question-bank/qb-toast";
import { SortGroup, SortHandle, sortItem, useSortClass } from "@/components/staff/sort";
import { StaffCard } from "@/components/staff/staff-card";
import { StaffConfirm } from "@/components/staff/staff-confirm";
import { StaffTextField } from "@/components/staff/staff-field";
import type { Locale } from "@/i18n/config";
import { api } from "@/lib/api/client";
import { type Answered, answerTime, ask } from "@/lib/api/staff-call";
import type { QbClass, SubjectUsage } from "@/lib/api/staff-types";
import { same, textOf, type Words, wordsOf } from "@/lib/course-editor/text";
import { localize } from "@/lib/localized";
import { cn } from "@/lib/utils";

const NAME_MAX = 100;
type Subject = QbClass["subjects"][number];
type Problem = "missing" | "tooLong" | "taken" | "offline" | "loggedOut" | "failed";

function problemOf(answer: Extract<Answered<unknown>, { ok: false }>): Problem {
  if (!answer.reached) return "offline";
  if (answer.code === "NAME_TAKEN") return "taken";
  return answer.code === "UNAUTHENTICATED" || answer.code === "SESSION_REVOKED" ? "loggedOut" : "failed";
}
const checkName = ({ bn, en }: Words): Problem | null =>
  !bn.trim() ? "missing" : Math.max(bn.trim().normalize("NFC").length, en.trim().normalize("NFC").length) > NAME_MAX ? "tooLong" : null;

export const fetchClasses = () => ask(api.GET("/api/v1/staff/qb/classes", { signal: answerTime() }));

// G-08 শ্রেণির বিষয়। তালিকাটা প্রশ্নব্যাংকের, কোর্স আর প্রশ্ন দুটোতেই লাগে; তাই প্রতিটা বদল সাথে সাথে বসে, "সাইটে দিন" লাগে না।
export function SubjectsCard({
  qbClass,
  usage,
  canEdit,
  onClasses,
}: {
  qbClass: QbClass;
  usage: SubjectUsage | null;
  canEdit: boolean;
  onClasses: (classes: QbClass[]) => void;
}) {
  const t = useTranslations("GradeAdmin.subjects");
  const ta = useTranslations("Admin");
  const locale = useLocale() as Locale;
  /** ক্রম জমা হওয়ার আগেই page-এ দেখা যায় */
  const [order, setOrder] = useState<string[] | null>(null);
  const [archiving, setArchiving] = useState<Subject | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [queue, setQueue] = useState<Promise<unknown>>(() => Promise.resolve());
  const all = order ? order.flatMap((id) => qbClass.subjects.find((subject) => subject.id === id) ?? []) : qbClass.subjects;
  const active = all.filter(({ archived }) => !archived);
  const archived = all.filter((subject) => subject.archived);
  const coursesOf = (id: string) => usage?.find(({ subjectId }) => subjectId === id)?.courses ?? 0;

  const refresh = async () => {
    const answer = await fetchClasses();
    if (answer.ok) onClasses(answer.data.classes);
    return answer.ok;
  };
  const move = (id: string, to: number) => {
    const rest = active.filter((subject) => subject.id !== id);
    const moved = active.find((subject) => subject.id === id);
    if (!moved) return;
    const ids = [...rest.toSpliced(to, 0, moved), ...archived].map((subject) => subject.id);
    if (same(ids, all.map((subject) => subject.id))) return;
    setOrder(ids);
    setError(null);
    // পরপর চাপলে একটার পরে একটা, যাতে শেষেরটাই থাকে
    setQueue(
      queue.then(async () => {
        const answer = await ask(
          api.PUT("/api/v1/staff/qb/subjects/order", { body: { classId: qbClass.id, ids }, signal: answerTime() }),
        );
        await refresh();
        setOrder((now) => (now === ids ? null : now));
        if (!answer.ok) setError(t("orderFailed"));
      }),
    );
  };
  const step = (id: string, by: -1 | 1) => {
    const to = active.findIndex((subject) => subject.id === id) + by;
    if (to < 0 || to >= active.length) return null;
    move(id, to);
    return t("moved", { place: to + 1, total: active.length });
  };

  return (
    <StaffCard title={t("title")} hint={t("hint")}>
      {!canEdit && <p className="rounded-[10px] border bg-muted px-3.5 py-3 text-[15px]">{t("readOnly")}</p>}
      {active.length === 0 && <p className="text-[15px] text-muted-foreground">{t("none")}</p>}
      <SortGroup kind="subject" onMove={(id, { index }) => move(id, index)} onStep={step}>
        <ul className="divide-y empty:hidden">
          {active.map((subject, index) =>
            canEdit ? (
              <SubjectRow
                key={subject.id}
                subject={subject}
                number={index + 1}
                courses={usage && coursesOf(subject.id)}
                sortable={active.length > 1}
                onSaved={refresh}
                onArchive={() => setArchiving(subject)}
              />
            ) : (
              <li key={subject.id} className="flex min-h-12 flex-wrap items-center justify-between gap-x-4 py-2 text-[15px]">
                {localize(subject.name, locale)}
                {usage && <span className="text-sm text-muted-foreground">{t("courses", { count: coursesOf(subject.id) })}</span>}
              </li>
            ),
          )}
        </ul>
      </SortGroup>
      {error && (
        <p role="alert" className="text-[15px] font-medium text-destructive">
          {error}
        </p>
      )}
      {canEdit && <AddSubject classId={qbClass.id} onAdded={refresh} />}
      {archived.length > 0 && (
        <p className="text-sm text-muted-foreground">
          {t("archived", { names: archived.map(({ name }) => localize(name, locale)).join(", ") })}
        </p>
      )}
      {archiving && (
        <StaffConfirm
          title={t("archiveAsk", { name: localize(archiving.name, locale) })}
          confirmLabel={t("archive")}
          cancelLabel={ta("cancel")}
          onConfirm={async () => {
            const answer = await ask(
              api.POST("/api/v1/staff/qb/subjects/{id}/archive", { params: { path: { id: archiving.id } }, signal: answerTime() }),
            );
            if (!answer.ok) return t(`problems.${problemOf(answer)}`);
            await refresh();
            showQbToast(t("archiveDone"));
            return null;
          }}
          onClose={() => setArchiving(null)}
        >
          {coursesOf(archiving.id) > 0 && <p>{t("archiveUsed", { count: coursesOf(archiving.id) })}</p>}
          <p>{t("archiveText")}</p>
        </StaffConfirm>
      )}
    </StaffCard>
  );
}

function SubjectRow({
  subject,
  number,
  courses,
  sortable,
  onSaved,
  onArchive,
}: {
  subject: Subject;
  number: number;
  courses: number | null;
  sortable: boolean;
  onSaved: () => Promise<boolean>;
  onArchive: () => void;
}) {
  const t = useTranslations("GradeAdmin.subjects");
  const sortClass = useSortClass("subject", subject.id);
  const [name, setName] = useState(() => wordsOf(subject.name));
  const [problem, setProblem] = useState<Problem | null>(null);
  const [isPending, startTransition] = useTransition();

  const save = () => {
    if (isPending || same(textOf(name), subject.name)) return setProblem(null);
    const wrong = checkName(name);
    setProblem(wrong);
    if (wrong) return;
    startTransition(async () => {
      const answer = await ask(
        api.PUT("/api/v1/staff/qb/subjects/{id}", { params: { path: { id: subject.id } }, body: { name: textOf(name) }, signal: answerTime() }),
      );
      if (!answer.ok) return setProblem(problemOf(answer));
      await onSaved();
      showQbToast(t("renamed"));
    });
  };
  const field = (language: "bn" | "en", label: string) => (
    <input
      type="text"
      value={name[language]}
      onChange={(event) => setName({ ...name, [language]: event.target.value })}
      onKeyDown={(event) => event.key === "Enter" && save()}
      aria-label={label}
      placeholder={language === "en" ? t("english") : undefined}
      aria-invalid={problem !== null}
      lang={language}
      autoComplete="off"
      className={cn(qbInputClass, problem && "border-destructive")}
    />
  );
  return (
    <li {...sortItem("subject", "subjects", subject.id)} className={cn("flex flex-wrap items-center gap-2 bg-card py-2", sortClass)}>
      {sortable && <SortHandle kind="subject" itemKey={subject.id} label={t("handle", { name: subject.name.bn })} />}
      <div
        className="grid min-w-0 flex-[1_1_220px] gap-2 md:grid-cols-2"
        // দুই ঘরের মাঝে গেলে না, সারি ছাড়লে তবে জমা
        onBlur={(event) => !event.currentTarget.contains(event.relatedTarget) && save()}
      >
        {field("bn", t("name", { number }))}
        {field("en", t("nameEn", { number }))}
      </div>
      <div className="flex w-full items-center justify-between gap-3 pl-10 md:w-auto md:pl-0">
        <span className="text-sm text-muted-foreground">{courses !== null && t("courses", { count: courses })}</span>
        <button type="button" onClick={onArchive} className={outlineButton}>
          {t("archive")}
        </button>
      </div>
      {problem && (
        <p role="alert" className="w-full text-sm font-medium text-destructive md:pl-12">
          {t(`problems.${problem}`)}
        </p>
      )}
    </li>
  );
}

function AddSubject({ classId, onAdded }: { classId: string; onAdded: () => Promise<boolean> }) {
  const t = useTranslations("GradeAdmin.subjects");
  const [name, setName] = useState("");
  const [problem, setProblem] = useState<Problem | null>(null);
  const [isPending, startTransition] = useTransition();
  const add = (event: FormEvent) => {
    event.preventDefault();
    const words = { bn: name, en: "" };
    const wrong = checkName(words);
    setProblem(wrong);
    if (wrong) return;
    startTransition(async () => {
      const answer = await ask(api.POST("/api/v1/staff/qb/subjects", { body: { classId, name: textOf(words) }, signal: answerTime() }));
      if (!answer.ok) return setProblem(problemOf(answer));
      await onAdded();
      setName("");
    });
  };
  return (
    <form noValidate onSubmit={add} className="flex flex-wrap items-start gap-2.5">
      <StaffTextField
        label={t("new")}
        value={name}
        onChange={(next) => {
          setName(next);
          setProblem(null);
        }}
        hint={t("newHint")}
        error={problem && t(`problems.${problem}`)}
        lang="bn"
        className="flex-[1_1_240px]"
      />
      <button type="submit" disabled={isPending || !name.trim()} className={cn(filledButton, "md:mt-[27px]")}>
        <PlusIcon aria-hidden="true" className="size-[18px]" />
        {t("add")}
      </button>
    </form>
  );
}
