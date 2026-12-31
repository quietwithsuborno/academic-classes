"use client";

import { type ReactNode, useEffect, useState, useTransition } from "react";
import { PlusIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { filledButton, focusRing, outlineButton } from "@/components/common/buttons";
import { QbAiDialog } from "@/components/qb-ai/qb-ai-dialog";
import { qbInputClass } from "@/components/qb-papers/qb-paper-fields";
import { showQbToast } from "@/components/question-bank/qb-toast";
import { StaffCard } from "@/components/staff/staff-card";
import { StaffConfirm } from "@/components/staff/staff-confirm";
import { StaffNote } from "@/components/staff/staff-note";
import { routes } from "@/config/site";
import { defaultLocale, isLocale } from "@/i18n/config";
import { api } from "@/lib/api/client";
import { answerTime, ask } from "@/lib/api/staff-call";
import type { StaffCourseRow } from "@/lib/api/staff-types";
import { localize } from "@/lib/localized";
import { giveCourses } from "@/lib/member-courses";
import { resultOf } from "@/lib/member-form";
import { cn } from "@/lib/utils";

/** লেখা server-এ তৈরি */
export type MemberCourseRow = { id: string; title: string; detail: string };
type Teacher = {
  id: string;
  name: string;
  /** "নিজের কোর্স বদলানো" বা "সব কোর্স চালানো" চালু; না থাকলে কোর্স দিলেও তিনি ঢুকতে পারেন না */
  canOpenCourses: boolean;
};

/** Teacher যে কোর্সে কাজ করেন (ST-B12); চাপলেই জমা */
export function MemberCourses({ teacher, courses }: { teacher: Teacher; courses: MemberCourseRow[] | null }) {
  const t = useTranslations("MemberAdmin.courses");
  const ta = useTranslations("Admin");
  const router = useRouter();
  const [isGiving, setIsGiving] = useState(false);
  const [removing, setRemoving] = useState<MemberCourseRow | null>(null);
  const { id, name } = teacher;

  const remove = async (course: MemberCourseRow) => {
    const answer = await ask<unknown>(
      api.DELETE("/api/v1/staff/courses/{id}/teachers/{userId}", { params: { path: { id: course.id, userId: id } }, signal: answerTime() }),
    );
    // NOT_FOUND: এর মাঝে আরেকজন সরিয়েছেন
    const isGone = answer.ok || answer.code === "NOT_FOUND";
    if (isGone) showQbToast(t("removed", { name, course: course.title }));
    if (answer.ok || answer.reached) router.refresh();
    return isGone ? null : ta(`results.${resultOf(answer)}`);
  };

  return (
    <StaffCard title={t("title", { name })}>
      {!courses ? (
        <p className="text-[15px] font-medium text-destructive">{t("failed")}</p>
      ) : courses.length === 0 ? (
        <p className="text-[15px] text-muted-foreground">{t("none", { name })}</p>
      ) : (
        <ul className="flex flex-col">
          {courses.map((course) => (
            <li key={course.id} className="flex items-center gap-3 border-b py-2.5 last:border-b-0">
              <span className="min-w-0 flex-1">
                <Link href={routes.staffCourse(course.id)} className={cn("text-[15px] font-semibold wrap-anywhere hover:text-primary", focusRing)}>
                  {course.title}
                </Link>
                <span className="block text-sm text-muted-foreground">{course.detail}</span>
              </span>
              <button type="button" onClick={() => setRemoving(course)} aria-label={t("removeOne", { course: course.title })} className={outlineButton}>
                {t("remove")}
              </button>
            </li>
          ))}
        </ul>
      )}
      {courses && (
        <button
          type="button"
          onClick={() => {
            setIsGiving(true);
            // উপরের switch চাপলে বা আরেকজন কোর্স দিলে page নতুন করে আসে না; dialog-এ যেন এখনকারটা থাকে
            router.refresh();
          }}
          className={cn(outlineButton, "self-start")}
        >
          <PlusIcon aria-hidden="true" className="size-[18px]" />
          {t("give")}
        </button>
      )}
      {isGiving && courses && <GiveDialog teacher={teacher} given={courses} onClose={() => setIsGiving(false)} />}
      {removing && (
        <StaffConfirm
          title={t("removeTitle", { name })}
          confirmLabel={t("removeConfirm")}
          cancelLabel={t("no")}
          onConfirm={() => remove(removing)}
          onClose={() => setRemoving(null)}
        >
          <p className="font-semibold">{removing.title}</p>
          <p>{t("removeText", { name })}</p>
        </StaffConfirm>
      )}
    </StaffCard>
  );
}

/** একসাথে কয়েকটা কোর্স; আগেই দেওয়াগুলো টিক দেওয়া আর বন্ধ */
function GiveDialog({ teacher: { id: userId, name, canOpenCourses }, given, onClose }: { teacher: Teacher; given: MemberCourseRow[]; onClose: () => void }) {
  const t = useTranslations("MemberAdmin.courses");
  const tc = useTranslations("CourseAdmin");
  const ta = useTranslations("Admin");
  const rawLocale = useLocale();
  const locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [found, setFound] = useState<{ courses: StaffCourseRow[]; more: boolean } | "failed" | null>(null);
  /** id থেকে নাম: অন্য কিছু খুঁজলেও বাছা কোর্স থেকে যায় */
  const [picked, setPicked] = useState<ReadonlyMap<string, string>>(new Map());
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  // লেখা থামলে খোঁজা; পরের খোঁজ শুরু হলে আগেরটার উত্তর আর বসে না
  useEffect(() => {
    let isCurrent = true;
    const wanted = search.trim();
    const timer = setTimeout(
      async () => {
        const query = wanted ? { search: wanted } : {};
        const answer = await ask(api.GET("/api/v1/staff/courses", { params: { query }, signal: answerTime() }));
        if (isCurrent) setFound(answer.ok ? answer.data : "failed");
      },
      wanted ? 300 : 0,
    );
    return () => {
      isCurrent = false;
      clearTimeout(timer);
    };
  }, [search]);

  const list = found === "failed" ? null : found;
  const givenIds = new Set(given.map(({ id }) => id));
  const chosen = [...picked].filter(([id]) => !givenIds.has(id));
  const toggle = (id: string, title: string) =>
    setPicked((now) => {
      const next = new Map(now);
      if (!next.delete(id)) next.set(id, title);
      return next;
    });

  const give = () =>
    startTransition(async () => {
      setError(null);
      const { done, failed } = await giveCourses(chosen.map(([id]) => id), (id) =>
        ask<unknown>(api.PUT("/api/v1/staff/courses/{id}/teachers/{userId}", { params: { path: { id, userId } }, signal: answerTime() })),
      );
      if (done.length > 0) showQbToast(t("given", { name, count: done.length }));
      if (done.length > 0 || failed?.answer.reached) router.refresh();
      if (!failed) return onClose();
      setPicked((now) => new Map([...now].filter(([id]) => !done.includes(id))));
      setError(`${picked.get(failed.id)}: ${ta(`results.${resultOf(failed.answer)}`)}`);
    });

  const bold = { b: (text: ReactNode) => <b>{text}</b> };
  return (
    <QbAiDialog open onClose={() => !isPending && onClose()} title={t("giveTitle", { name })} closeLabel={ta("close")}>
      <input
        type="search"
        value={search}
        maxLength={100}
        onChange={(event) => setSearch(event.target.value)}
        aria-label={t("search")}
        placeholder={t("search")}
        className={cn(qbInputClass, "shrink-0")}
      />
      <div role="status" className="text-[15px] text-muted-foreground empty:hidden">
        {found === null ? t("loading") : list?.courses.length === 0 ? t(search.trim() ? "noMatch" : "noCourses") : null}
      </div>
      {found === "failed" && (
        <p role="alert" className="text-[15px] font-medium text-destructive">
          {t("listFailed")}
        </p>
      )}
      {list && list.courses.length > 0 && (
        <ul aria-label={t("list")} className="-mx-1 flex max-h-[42dvh] min-h-24 flex-col divide-y overflow-y-auto px-1">
          {list.courses.map((course) => {
            const isGiven = givenIds.has(course.id);
            const title = localize(course.title, locale) || tc("noName");
            const detail = [
              localize(course.grade.name, locale),
              course.status === "published" ? null : tc(`status.${course.status}`),
              isGiven ? t("already") : null,
            ];
            return (
              <li key={course.id}>
                <label className={cn("flex min-h-14 items-center gap-3 rounded-lg px-1.5 py-2", isGiven ? "text-muted-foreground" : "cursor-pointer hover:bg-muted")}>
                  <input
                    type="checkbox"
                    checked={isGiven || picked.has(course.id)}
                    disabled={isGiven || isPending}
                    onChange={() => toggle(course.id, title)}
                    className={cn("size-5 shrink-0 accent-primary", focusRing)}
                  />
                  <span className="min-w-0">
                    <b className="block text-[15px] wrap-anywhere">{title}</b>
                    <span className="block text-sm text-muted-foreground">{detail.filter(Boolean).join(" · ")}</span>
                  </span>
                </label>
              </li>
            );
          })}
        </ul>
      )}
      {list?.more && <p className="text-sm text-muted-foreground">{t("more")}</p>}
      {canOpenCourses ? (
        <p className="text-sm text-muted-foreground">
          {t("canDo", { name })} {t("mentor")}
        </p>
      ) : (
        <StaffNote>{t.rich("cannotOpen", { ...bold, name })}</StaffNote>
      )}
      {error && (
        <p role="alert" className="text-[15px] font-medium text-destructive">
          {error}
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-2.5">
        <button type="button" disabled={isPending} onClick={onClose} className={outlineButton}>
          {ta("cancel")}
        </button>
        <button type="button" disabled={isPending || chosen.length === 0} onClick={give} className={filledButton}>
          {chosen.length > 0 ? t("giveCount", { count: chosen.length }) : t("give")}
        </button>
      </div>
    </QbAiDialog>
  );
}
