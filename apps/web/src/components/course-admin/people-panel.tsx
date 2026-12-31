"use client";

import { type ReactNode, useEffect, useState, useTransition } from "react";
import { PlusIcon, XIcon } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { focusRing, outlineButton } from "@/components/common/buttons";
import { showQbToast } from "@/components/question-bank/qb-toast";
import { StaffCard } from "@/components/staff/staff-card";
import { StaffConfirm } from "@/components/staff/staff-confirm";
import type { Locale } from "@/i18n/config";
import { api } from "@/lib/api/client";
import { answerTime, ask } from "@/lib/api/staff-call";
import type { CourseTeacher, StaffMentor, StaffPerson } from "@/lib/api/staff-types";
import { localize } from "@/lib/localized";
import { cn } from "@/lib/utils";
import { useEditor } from "./editor-context";
import { type Person, PersonPhoto, PersonPicker } from "./person-picker";

// G-23 "মেন্টর ও Teacher"। মেন্টর শুধু দেখানোর জন্য, বাকি লেখার মতোই জমা হয়। Teacher অনুমতির ব্যাপার: শুধু Super Admin,
// আর সাথে সাথে কার্যকর।
export function PeoplePanel({
  mentors,
  teachers,
  onTeachers,
  canAssign,
}: {
  mentors: StaffMentor[] | null;
  teachers: CourseTeacher[] | null;
  onTeachers: (teachers: CourseTeacher[]) => void;
  canAssign: boolean;
}) {
  return (
    <div className="grid items-start gap-5 md:grid-cols-2">
      <MentorCard mentors={mentors} teachers={teachers} />
      <TeacherCard teachers={teachers} onTeachers={onTeachers} canAssign={canAssign} />
    </div>
  );
}

function PersonRow({ person, children }: { person: Person; children?: ReactNode }) {
  return (
    <li className="flex items-center gap-3 border-b py-2.5 last:border-b-0">
      <PersonPhoto {...person} />
      <span className="min-w-0 flex-1">
        <b className="block text-[15px]">{person.name}</b>
        <span className="block text-sm break-words text-muted-foreground">{person.detail}</span>
      </span>
      {children}
    </li>
  );
}

function MentorCard({ mentors, teachers }: { mentors: StaffMentor[] | null; teachers: CourseTeacher[] | null }) {
  const t = useTranslations("CourseAdmin.people");
  const locale = useLocale() as Locale;
  const { state, edit } = useEditor();
  const { mentorIds } = state.form;
  const [search, setSearch] = useState<string | null>(null);

  const teacherIds = new Set(teachers?.map(({ id }) => id));
  const personOf = ({ id, name, subject, photo, isHidden, teacherUserId }: StaffMentor): Person => ({
    id,
    name: localize(name, locale),
    photoUrl: photo?.url,
    detail: [
      localize(subject, locale),
      teacherUserId && teacherIds.has(teacherUserId) ? t("fromTeacher") : null,
      isHidden ? t("hidden") : null,
    ]
      .filter(Boolean)
      .join(" · "),
  });
  const people = new Map(mentors?.map((mentor) => [mentor.id, personOf(mentor)]));
  const free = [...people.values()].filter(({ id }) => !mentorIds.includes(id));
  const wanted = (search ?? "").trim().normalize("NFC").toLowerCase();
  const found = free.filter(({ name, detail }) => `${name} ${detail}`.normalize("NFC").toLowerCase().includes(wanted));

  return (
    <StaffCard title={t("mentors")} hint={t("mentorsHint")}>
      {mentorIds.length > 0 ? (
        <ul className="flex flex-col">
          {mentorIds.map((id) => {
            const person = people.get(id) ?? { id, name: mentors ? t("unknown") : "…", detail: "" };
            return (
              <PersonRow key={id} person={person}>
                <button
                  type="button"
                  onClick={() => edit({ mentorIds: mentorIds.filter((other) => other !== id) })}
                  aria-label={t("removeMentor", { name: person.name })}
                  className={cn("grid size-11 shrink-0 place-items-center clay-soft rounded-full bg-card hover:text-primary dark:bg-muted", focusRing)}
                >
                  <XIcon aria-hidden="true" className="size-[18px]" />
                </button>
              </PersonRow>
            );
          })}
        </ul>
      ) : (
        <p className="text-[15px] text-muted-foreground">{t("noMentors")}</p>
      )}
      {mentors ? (
        <button type="button" onClick={() => setSearch("")} className={cn(outlineButton, "self-start")}>
          <PlusIcon aria-hidden="true" className="size-[18px]" />
          {t("addMentor")}
        </button>
      ) : (
        <p className="text-sm font-medium text-destructive">{t("mentorsFailed")}</p>
      )}
      {search !== null && (
        <PersonPicker
          title={t("addMentor")}
          searchLabel={t("pickSearch")}
          search={search}
          onSearch={setSearch}
          people={found}
          emptyText={t(free.length === 0 ? "allMentors" : "pickNone")}
          onPick={({ id }) => {
            edit({ mentorIds: [...mentorIds, id] });
            setSearch(null);
          }}
          onClose={() => setSearch(null)}
        />
      )}
    </StaffCard>
  );
}

function TeacherCard({
  teachers,
  onTeachers,
  canAssign,
}: {
  teachers: CourseTeacher[] | null;
  onTeachers: (teachers: CourseTeacher[]) => void;
  canAssign: boolean;
}) {
  const t = useTranslations("CourseAdmin.people");
  const tc = useTranslations("CourseAdmin");
  const ta = useTranslations("Admin");
  const { saver, state, explain } = useEditor();
  const [isPicking, setIsPicking] = useState(false);
  const [removing, setRemoving] = useState<CourseTeacher | null>(null);
  const courseId = state.course.id;

  /** যোগ বা বাদ, তারপর নতুন তালিকা। Draft-এ মেন্টরও যোগ হতে পারে, `act` তাই কোর্স আবার আনে। */
  const change = async (method: "PUT" | "DELETE", userId: string) => {
    const path = { params: { path: { id: courseId, userId } } };
    const result = await saver.act(
      () => {
        const options = { ...path, signal: answerTime() };
        return method === "PUT"
          ? ask<unknown>(api.PUT("/api/v1/staff/courses/{id}/teachers/{userId}", options))
          : ask<unknown>(api.DELETE("/api/v1/staff/courses/{id}/teachers/{userId}", options));
      },
      { needsSaved: false },
    );
    const list = await ask(
      api.GET("/api/v1/staff/courses/{id}/teachers", { params: { path: { id: courseId } }, signal: answerTime() }),
    );
    if (list.ok) onTeachers(list.data.teachers);
    if (result === "done") showQbToast(tc(method === "PUT" ? "done.teacherAdded" : "done.teacherRemoved"));
    return explain(result);
  };

  return (
    <StaffCard title={t("teachers")} hint={t("teachersHint")}>
      {!teachers ? (
        <p className="text-sm font-medium text-destructive">{t("teachersFailed")}</p>
      ) : teachers.length > 0 ? (
        <ul className="flex flex-col">
          {teachers.map((teacher) => (
            <PersonRow
              key={teacher.id}
              person={{
                id: teacher.id,
                name: teacher.name,
                detail: teacher.status === "active" ? teacher.email : `${teacher.email} · ${t("suspended")}`,
              }}
            >
              {canAssign && (
                <button
                  type="button"
                  onClick={() => setRemoving(teacher)}
                  aria-label={t("removeTeacher", { name: teacher.name })}
                  className={outlineButton}
                >
                  {t("remove")}
                </button>
              )}
            </PersonRow>
          ))}
        </ul>
      ) : (
        <p className="text-[15px] text-muted-foreground">{t("noTeachers")}</p>
      )}
      {canAssign && (
        <div className="flex flex-col items-start gap-2">
          <button type="button" onClick={() => setIsPicking(true)} className={outlineButton}>
            <PlusIcon aria-hidden="true" className="size-[18px]" />
            {t("addTeacher")}
          </button>
          <span className="text-sm text-muted-foreground">{t("addTeacherHint")}</span>
        </div>
      )}
      <p className="text-sm text-muted-foreground">{t("onlySuperAdmin")}</p>

      {isPicking && (
        <TeacherPicker taken={teachers ?? []} assign={(userId) => change("PUT", userId)} onClose={() => setIsPicking(false)} />
      )}
      {removing && (
        <StaffConfirm
          title={t("removeTitle", { name: removing.name })}
          confirmLabel={t("remove")}
          cancelLabel={ta("cancel")}
          onConfirm={() => change("DELETE", removing.id)}
          onClose={() => setRemoving(null)}
        >
          <p>{t("removeText")}</p>
        </StaffConfirm>
      )}
    </StaffCard>
  );
}

function TeacherPicker({
  taken,
  assign,
  onClose,
}: {
  taken: CourseTeacher[];
  assign: (userId: string) => Promise<string | null>;
  onClose: () => void;
}) {
  const t = useTranslations("CourseAdmin.people");
  const [search, setSearch] = useState("");
  const [found, setFound] = useState<{ users: StaffPerson[]; more: boolean } | "failed" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  // লেখা থামলে খোঁজা; পরের খোঁজ শুরু হলে আগেরটার উত্তর আর বসে না
  useEffect(() => {
    let isCurrent = true;
    const wanted = search.trim();
    const timer = setTimeout(
      async () => {
        const query = { role: "teacher" as const, ...(wanted && { search: wanted }) };
        const answer = await ask(api.GET("/api/v1/users", { params: { query }, signal: answerTime() }));
        if (isCurrent) setFound(answer.ok ? answer.data : "failed");
      },
      wanted ? 300 : 0,
    );
    return () => {
      isCurrent = false;
      clearTimeout(timer);
    };
  }, [search]);

  const takenIds = new Set(taken.map(({ id }) => id));
  const list = found === "failed" ? null : found;
  const people = list && list.users.filter(({ id, status }) => status === "active" && !takenIds.has(id));
  const pick = ({ id }: Person) =>
    startTransition(async () => {
      const problem = await assign(id);
      setError(problem);
      if (!problem) onClose();
    });
  return (
    <PersonPicker
      title={t("addTeacher")}
      searchLabel={t("pickSearchTeacher")}
      search={search}
      onSearch={setSearch}
      people={people && people.map(({ id, name, email }) => ({ id, name, detail: email }))}
      emptyText={t(search.trim() ? "pickNone" : "noFreeTeachers")}
      note={list?.more ? t("pickMore") : null}
      error={found === "failed" ? t("teachersFailed") : error}
      disabled={isPending}
      onPick={pick}
      onClose={onClose}
    />
  );
}
