"use client";

import { useEffect, useState, useSyncExternalStore, useTransition } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeftIcon, ExternalLinkIcon } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { filledButton, focusRing, outlineButton } from "@/components/common/buttons";
import { showQbToast } from "@/components/question-bank/qb-toast";
import { StaffCard } from "@/components/staff/staff-card";
import { StaffConfirm } from "@/components/staff/staff-confirm";
import { StaffTextField } from "@/components/staff/staff-field";
import { useImageUpload } from "@/components/staff/use-image-upload";
import { routes } from "@/config/site";
import type { Locale } from "@/i18n/config";
import { api } from "@/lib/api/client";
import { answerTime, ask } from "@/lib/api/staff-call";
import type { CourseTeacher, QbClass, StaffCourse, StaffGrade, StaffMentor, StaffOutline } from "@/lib/api/staff-types";
import type { FormField } from "@/lib/course-editor/course-form";
import { type ActionResult, CourseSaver, type EditorState, viewOf } from "@/lib/course-editor/course-saver";
import { localize } from "@/lib/localized";
import { isSlug, slugFrom } from "@/lib/slug";
import { cn } from "@/lib/utils";
import { ContentPanel } from "./content-panel";
import { CourseStatusBadge } from "./course-status-badge";
import { readinessOf } from "./course-readiness";
import { type Editor, EditorContext, useEditor } from "./editor-context";
import { ListingPanel } from "./listing-panel";
import { PeoplePanel } from "./people-panel";
import { PricePanel } from "./price-panel";
import { SaveStatus } from "./save-status";
import { SyllabusPanel } from "./syllabus-panel";

// G-23 কোর্স বদলের page। সব অংশ এক client component-এ, তাই অংশ বদলালে লেখা হারায় না; কোন অংশ খোলা তা ঠিকানায় (`?part=`)।
// Teacher শুধু বর্ণনা আর সিলেবাস দেখেন (AS-B16); আসল পাহারা API-তে।

const allParts = ["listing", "content", "syllabus", "people", "price"] as const;
const teacherParts = ["content", "syllabus"] as const;
const fieldsOf: Record<(typeof allParts)[number], FormField[]> = {
  listing: ["title"],
  content: ["description", "video", "features", "faqs"],
  syllabus: [],
  people: [],
  price: ["price"],
};

const versionsOf = ({ course, outline }: EditorState) => ({
  version: course.version,
  contentVersion: course.drafts.contentVersion,
  listingVersion: course.drafts.listingVersion,
  outlineVersion: outline.version,
  outlineDraftVersion: outline.draftVersion,
});

export type CourseEditorProps = {
  userId: string;
  course: StaffCourse;
  outline: StaffOutline;
  mentors: StaffMentor[] | null;
  teachers: CourseTeacher[] | null;
  /** শ্রেণি বদলের জন্য; Teacher-এর লাগে না, না এলে null */
  grades: StaffGrade[] | null;
  /** বিষয় বাছার জন্য */
  qbClasses: QbClass[] | null;
  /** Super Admin */
  canAssign: boolean;
  canRemove: boolean;
};

export function CourseEditor({
  userId,
  course,
  outline,
  mentors,
  teachers: firstTeachers,
  grades,
  qbClasses,
  canAssign,
  canRemove,
}: CourseEditorProps) {
  const t = useTranslations("CourseAdmin");
  const locale = useLocale() as Locale;
  const [saver] = useState(() => new CourseSaver(userId, course, outline));
  const state = useSyncExternalStore(saver.subscribe, saver.getState, saver.getState);
  useEffect(() => saver.start(), [saver]);
  const image = useImageUpload({
    purpose: "courseImage",
    currentId: () => saver.getState().form.imageFileId,
    setImage: saver.setImage,
  });
  const [teachers, setTeachers] = useState(firstTeachers);
  const [conflictHidden, setConflictHidden] = useState(false);
  const asked = useSearchParams().get("part");
  const can = { manage: state.course.access === "manage", remove: canRemove };
  const parts = can.manage ? allParts : teacherParts;
  const part = parts.find((name) => name === asked) ?? parts[0];
  const view = viewOf(state);

  const explain = (result: ActionResult) => {
    if (result === "done") return null;
    const key = `results.${result}` as const;
    return t.has(key) ? t(key) : t("results.failed");
  };
  const editor: Editor = { saver, state, view, can, explain, edit: (change) => saver.edit(() => change) };
  const { status } = state.course;
  // আর্কাইভ করা কোর্স Teacher শুধু দেখেন
  const isReadOnly = !can.manage && status === "archived";

  return (
    <EditorContext value={editor}>
      <div className="flex flex-col gap-4 lg:gap-5">
        <Link href={routes.staffCourses} className={cn("inline-flex min-h-11 items-center gap-1.5 self-start text-[15px] hover:text-primary", focusRing)}>
          <ArrowLeftIcon aria-hidden="true" className="size-[18px]" />
          {t("back")}
        </Link>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="min-w-0 text-[22px] leading-snug font-bold break-words lg:text-[30px]">
            {localize(view.parts.listing.title, locale) || t("noName")}
          </h1>
          <CourseStatusBadge status={status} label={t(`status.${status}`)} />
          {status !== "discarded" && <HeaderActions />}
        </div>

        {status === "discarded" ? (
          <RestoreCard />
        ) : (
          <>
            {!can.manage && status !== "draft" && (
              <p className="rounded-[10px] border bg-muted px-3.5 py-3 text-[15px]">{t(isReadOnly ? "teacherArchived" : "teacherNote")}</p>
            )}
            <SaveStatus onOpenConflict={() => setConflictHidden(false)} />
            {state.restored && (
              <p role="status" className="flex flex-wrap items-center gap-3 rounded-[10px] border bg-muted px-3.5 py-2 text-[15px]">
                <span className="min-w-0 flex-1">{t("sync.restored")}</span>
                <button type="button" onClick={saver.hideRestored} className={outlineButton}>
                  {t("sync.ok")}
                </button>
              </p>
            )}
            <nav aria-label={t("parts.label")} className="overflow-x-auto border-b [scrollbar-width:none]">
              <ul className="flex">
                {parts.map((name) => {
                  const hasProblem =
                    (name === "syllabus" && view.outlineProblems > 0) ||
                    fieldsOf[name].some((field) => {
                      const problem = view.problems[field];
                      return problem && !(field === "price" && problem === "missing");
                    });
                  return (
                    <li key={name}>
                      <a
                        href={`?part=${name}`}
                        aria-current={name === part ? "page" : undefined}
                        onClick={(event) => {
                          if (event.ctrlKey || event.metaKey || event.shiftKey) return;
                          event.preventDefault();
                          if (name !== part) window.history.pushState(null, "", `?part=${name}`);
                        }}
                        className={cn(
                          "flex min-h-12 items-center gap-1.5 px-3 text-[15px] whitespace-nowrap md:px-4 md:text-base",
                          focusRing,
                          "focus-visible:-outline-offset-2",
                          name === part ? "font-bold shadow-[inset_0_-3px_0_var(--primary)]" : "font-medium text-muted-foreground hover:text-foreground",
                        )}
                      >
                        {t(`parts.${name}`)}
                        {hasProblem && <span aria-hidden="true" className="size-2 rounded-full bg-destructive" />}
                      </a>
                    </li>
                  );
                })}
              </ul>
            </nav>
            {part === "listing" && <ListingPanel image={image} grades={grades} />}
            <fieldset disabled={isReadOnly} className="contents">
              {part === "content" && <ContentPanel />}
              {part === "syllabus" && <SyllabusPanel qbClasses={qbClasses} />}
            </fieldset>
            {part === "people" && (
              <PeoplePanel mentors={mentors} teachers={teachers} onTeachers={setTeachers} canAssign={canAssign} />
            )}
            {part === "price" && <PricePanel canDiscard={canRemove} />}
          </>
        )}
      </div>
      {state.sync === "conflict" && !conflictHidden && <ConflictDialog onHide={() => setConflictHidden(true)} />}
      <LeaveGuard />
    </EditorContext>
  );
}

function HeaderActions() {
  const t = useTranslations("CourseAdmin");
  const ta = useTranslations("Admin");
  const editor = useEditor();
  const { saver, state, view, can, explain } = editor;
  const [isDropping, setIsDropping] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const { id } = state.course;
  const canApply = state.course.status !== "draft" && (can.manage || state.course.status === "published") && (view.waiting || view.unsaved);

  // Click-এর সাথে সাথে tab না খুললে browser আটকে দেয়; লেখা জমা হলে তবে page-টা খোলে
  const preview = async () => {
    const tab = window.open("", "_blank");
    await saver.save();
    const href = routes.staffCoursePreview(id);
    if (tab) tab.location.href = href;
    else window.location.assign(href);
  };
  const apply = () => {
    const { listing, content } = view.parts;
    if (view.outlineProblems > 0 || Object.entries(view.problems).some(([field, problem]) => !(field === "price" && problem === "missing"))) {
      return setError(t("applyFirst"));
    }
    if (!readinessOf(editor).isReady || !listing.title.bn || !content.description) return setError(t("applyNeeds"));
    setError(null);
    startTransition(async () => {
      const result = await saver.act((now) =>
        ask<unknown>(
          api.POST("/api/v1/staff/courses/{id}/apply", { params: { path: { id } }, body: versionsOf(now), signal: answerTime() }),
        ),
      );
      if (result === "done") showQbToast(t("done.apply"));
      setError(explain(result));
    });
  };
  const drop = async () => {
    const result = await saver.dropChanges((now) =>
      ask<unknown>(
        api.POST("/api/v1/staff/courses/{id}/reset", { params: { path: { id } }, body: versionsOf(now), signal: answerTime() }),
      ),
    );
    if (result === "done") showQbToast(t("done.drop"));
    return explain(result);
  };

  return (
    <>
      <div className="flex flex-wrap gap-2.5 md:ml-auto">
        <button type="button" onClick={() => void preview()} aria-label={t("previewNew")} className={outlineButton}>
          {t("preview")}
          <ExternalLinkIcon aria-hidden="true" className="size-4" />
        </button>
        {canApply && (
          <>
            <button type="button" disabled={isPending} onClick={() => setIsDropping(true)} className={outlineButton}>
              {t("drop")}
            </button>
            <button type="button" disabled={isPending} onClick={apply} className={filledButton}>
              {t("apply")}
            </button>
          </>
        )}
      </div>
      {error && canApply && (
        <p role="alert" className="w-full text-[15px] font-medium text-destructive">
          {error}
        </p>
      )}
      {isDropping && (
        <StaffConfirm
          title={t("dropAsk")}
          confirmLabel={t("drop")}
          cancelLabel={ta("cancel")}
          onConfirm={drop}
          onClose={() => setIsDropping(false)}
        >
          <p>{t("dropText")}</p>
        </StaffConfirm>
      )}
    </>
  );
}

/** বাতিল খসড়া: শুধু ফেরানো যায়। কিওয়ার্ড ছেড়ে দেওয়া হয়েছিল, তাই নতুন করে। */
function RestoreCard() {
  const t = useTranslations("CourseAdmin");
  const { saver, state, explain } = useEditor();
  const [slug, setSlug] = useState(() => slugFrom(state.course.title.bn));
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const restore = () => {
    if (!isSlug(slug)) return setError(t("new.errors.slug"));
    startTransition(async () => {
      const result = await saver.act(
        ({ course: { id, version } }) =>
          ask<unknown>(
            api.POST("/api/v1/staff/courses/{id}/restore", { params: { path: { id } }, body: { version, slug }, signal: answerTime() }),
          ),
        { needsSaved: false },
      );
      if (result === "done") showQbToast(t("done.restore"));
      setError(result === "SLUG_TAKEN" ? t("new.errors.taken") : explain(result));
    });
  };
  return (
    <StaffCard title={t("restore.title")} hint={t("restore.text")} className="max-w-[560px]">
      <StaffTextField label={t("new.slug")} value={slug} onChange={setSlug} error={error} lang="en" />
      <button type="button" disabled={isPending} onClick={restore} className={cn(filledButton, "self-start")}>
        {t("restore.button")}
      </button>
    </StaffCard>
  );
}

function ConflictDialog({ onHide }: { onHide: () => void }) {
  const t = useTranslations("CourseAdmin.conflict");
  const { saver } = useEditor();
  return (
    <StaffConfirm
      title={t("title")}
      confirmLabel={t("open")}
      cancelLabel={t("back")}
      onConfirm={async () => ((await saver.openNewest()) ? null : t("failed"))}
      onClose={() => {
        if (saver.getState().sync === "conflict") onHide();
      }}
    >
      <p>{t("text")}</p>
      <p>{t("keep")}</p>
    </StaffConfirm>
  );
}

/**
 * জমা আটকে থাকলে page ছাড়ার আগে জিজ্ঞেস করা। শুধু জমা হওয়া বাকি থাকলে না: অন্য page-এ গেলেও সেটা পেছনে শেষ হয়।
 * Tab বন্ধ বা reload `CourseSaver` ধরে।
 */
function LeaveGuard() {
  const t = useTranslations("CourseAdmin.leave");
  const router = useRouter();
  const { state, view } = useEditor();
  const [target, setTarget] = useState<string | null>(null);
  const isStuck =
    view.unsaved && (Object.values(view.held).includes(true) || state.sync !== "idle");

  useEffect(() => {
    if (!isStuck) return;
    const onClick = (event: MouseEvent) => {
      if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>("a[href]") : null;
      if (!link || link.target === "_blank" || link.origin !== location.origin || link.pathname === location.pathname) return;
      event.preventDefault();
      event.stopPropagation();
      setTarget(link.pathname + link.search);
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [isStuck]);

  if (!target) return null;
  return (
    <StaffConfirm
      title={t("title")}
      confirmLabel={t("go")}
      cancelLabel={t("stay")}
      onConfirm={async () => {
        router.push(target);
        return null;
      }}
      onClose={() => setTarget(null)}
    >
      <p>{t("text")}</p>
    </StaffConfirm>
  );
}
