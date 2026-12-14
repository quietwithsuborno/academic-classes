"use client";

import { useState } from "react";
import Link from "next/link";
import { CircleCheckIcon, FileIcon, FileTextIcon } from "lucide-react";
import { CourseSubjectFilter, type FilterCourse, type FilterLabels } from "@/components/portal/course-subject-filter";
import { EmptyNote } from "@/components/common/empty-state";
import { LoadMoreButton } from "@/components/portal/load-more-button";
import { outlineButton } from "@/components/common/buttons";
import { PortalTabPanel, PortalTabs } from "@/components/portal/portal-tabs";
import { HOMEWORK_PAGE_SIZE } from "@/config/site";
import { formatNumber } from "@/lib/format";
import type { Locale } from "@/lib/types";
import { useNow } from "@/lib/use-now";
import { PendingCard, SubmittedCard, type CardLabels } from "./homework-card";
import type { HomeworkItem } from "./homework-data";
import { HomeworkDialog } from "./homework-dialog";
import { SubmitHomework, type SubmitLabels } from "./submit-homework";

type HomeworkTab = "pending" | "submitted";
type DialogKind = "question" | "files" | "submit";

export type HomeworkLabels = {
  title: string;
  tabs: string;
  tab: Record<HomeworkTab, string>;
  filter: FilterLabels;
  allCourses: string;
  more: string;
  emptyPending: string;
  emptySubmitted: string;
  success: string;
  close: string;
  questionTitle: string;
  questionPdf: string;
  filesTitle: string;
  /** "খাতাটা দেখো" (D-16) */
  filesView: string;
  card: CardLabels;
  submit: SubmitLabels;
};

const START_LIMITS: Record<HomeworkTab, number> = { pending: HOMEWORK_PAGE_SIZE, submitted: HOMEWORK_PAGE_SIZE };

// D-05 হোমওয়ার্ক: filter দুই tab-এই খাটে। বাকি না সময় শেষ, তা চলতি সময় ধরে (`useNow`): page খোলা অবস্থায় সময় পার হলে
// হোমওয়ার্ক নিজে থেকে "জমা দেওয়া" tab-এ "জমা দাওনি" হয়ে যায়।
export function HomeworkView({
  courses,
  initialCourse,
  initialSubject = "",
  items,
  serverNow,
  labels,
  locale,
}: {
  courses: FilterCourse[];
  initialCourse: string;
  /** D-09-এর "এই বিষয়ের" link থেকে এলে (`?subject=`) বাছাই করা বিষয় (D-198); filter-এ "সব বিষয়" দিলে উঠে যায় */
  initialSubject?: string;
  items: HomeworkItem[];
  serverNow: number;
  labels: HomeworkLabels;
  locale: Locale;
}) {
  const now = useNow(serverNow);
  const [tab, setTab] = useState<HomeworkTab>("pending");
  const [course, setCourse] = useState(initialCourse);
  const [subject, setSubject] = useState(initialSubject);
  const [limits, setLimits] = useState(START_LIMITS);
  const [dialog, setDialog] = useState<{ kind: DialogKind; item: HomeworkItem } | null>(null);
  const [hasFiles, setHasFiles] = useState(false);
  const [justSubmitted, setJustSubmitted] = useState(false);

  const shown = items.filter(
    (item) => (!course || item.courseSlug === course) && (!subject || item.subjectId === subject)
  );
  const isPending = (item: HomeworkItem) => !item.submission && item.dueAt > now;
  const doneAt = (item: HomeworkItem) => item.submission?.at ?? item.dueAt;
  const pending = shown.filter(isPending).sort((a, b) => a.dueAt - b.dueAt);
  const submitted = shown.filter((item) => !isPending(item)).sort((a, b) => doneAt(b) - doneAt(a));
  const n = (value: number) => formatNumber(value, locale);

  const open = (kind: DialogKind, item: HomeworkItem) => {
    setJustSubmitted(false);
    setHasFiles(false);
    setDialog({ kind, item });
  };
  const close = () => setDialog(null);
  const showMore = (id: HomeworkTab) => setLimits((current) => ({ ...current, [id]: current[id] + HOMEWORK_PAGE_SIZE }));

  return (
    <div className="flex flex-col gap-3 lg:gap-[18px]">
      {/* শিরোনাম বামে, কোর্স-বিষয়ের dropdown একই সারিতে ডানে (developer, D-210; পরীক্ষা page-এর মতো); mobile-এ নিচে */}
      <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between md:gap-4">
        <h1 className="text-[22px] font-bold md:pb-1.5 lg:text-[30px]">{labels.title}</h1>
        <CourseSubjectFilter
          courses={courses}
          course={course}
          subject={subject}
          onChange={(nextCourse, nextSubject) => {
            setCourse(nextCourse);
            setSubject(nextSubject);
            setLimits(START_LIMITS);
          }}
          labels={labels.filter}
          allCourses={labels.allCourses}
        />
      </div>
      <PortalTabs<HomeworkTab>
        label={labels.tabs}
        selected={tab}
        onSelect={(id) => {
          setTab(id);
          setJustSubmitted(false);
        }}
        tabs={[
          { id: "pending", label: labels.tab.pending, countText: n(pending.length) },
          { id: "submitted", label: labels.tab.submitted, countText: n(submitted.length) },
        ]}
      />
      <div role="status" className={justSubmitted ? undefined : "sr-only"}>
        {justSubmitted && (
          <p className="flex items-center gap-2 rounded-lg bg-accent px-4 py-3 text-[15px] font-semibold text-accent-foreground">
            <CircleCheckIcon aria-hidden="true" className="size-5 shrink-0" />
            {labels.success}
          </p>
        )}
      </div>

      <PortalTabPanel id="pending" selected={tab}>
        {pending.length > 0 ? (
          <div className="flex flex-col gap-3">
            <ul className="flex flex-col gap-3">
              {pending.slice(0, limits.pending).map((item) => (
                <li key={item.id}>
                  <PendingCard
                    item={item}
                    now={now}
                    labels={labels.card}
                    locale={locale}
                    onQuestion={() => open("question", item)}
                    onSubmit={() => open("submit", item)}
                  />
                </li>
              ))}
            </ul>
            {pending.length > limits.pending && <LoadMoreButton label={labels.more} onClick={() => showMore("pending")} />}
          </div>
        ) : (
          <EmptyNote>{labels.emptyPending}</EmptyNote>
        )}
      </PortalTabPanel>

      <PortalTabPanel id="submitted" selected={tab}>
        {submitted.length > 0 ? (
          <div className="flex flex-col gap-3">
            <ul className="flex flex-col gap-3">
              {submitted.slice(0, limits.submitted).map((item) => (
                <li key={item.id}>
                  <SubmittedCard item={item} labels={labels.card} onFiles={() => open("files", item)} />
                </li>
              ))}
            </ul>
            {submitted.length > limits.submitted && (
              <LoadMoreButton label={labels.more} onClick={() => showMore("submitted")} />
            )}
          </div>
        ) : (
          <EmptyNote>{labels.emptySubmitted}</EmptyNote>
        )}
      </PortalTabPanel>

      <HomeworkDialog
        open={dialog !== null}
        onClose={close}
        title={
          dialog?.kind === "question" ? labels.questionTitle : dialog?.kind === "files" ? labels.filesTitle : labels.submit.title
        }
        closeLabel={labels.close}
        backLabel={labels.submit.back}
        fullScreen={dialog?.kind === "submit"}
        keepOnOutsideClick={dialog?.kind === "submit" && hasFiles}
        returnFocusId={justSubmitted ? "tab-submitted" : undefined}
      >
        {dialog?.kind === "submit" && (
          <SubmitHomework
            item={dialog.item}
            labels={labels.submit}
            locale={locale}
            onFilesChange={setHasFiles}
            onCancel={close}
            onSubmitted={() => {
              setJustSubmitted(true);
              setTab("submitted");
              close();
            }}
          />
        )}
        {dialog?.kind === "question" && (
          <div className="flex flex-col gap-3 overflow-y-auto px-5 pb-5">
            <p className="font-bold">{dialog.item.title}</p>
            {dialog.item.question.text && (
              <p className="text-[15px] leading-relaxed whitespace-pre-line">{dialog.item.question.text}</p>
            )}
            {dialog.item.question.pdfUrl && (
              <a href={dialog.item.question.pdfUrl} target="_blank" rel="noopener" className={outlineButton}>
                <FileTextIcon aria-hidden="true" className="size-[18px]" />
                {labels.questionPdf}
              </a>
            )}
          </div>
        )}
        {dialog?.kind === "files" && (
          <div className="flex flex-col gap-3 overflow-y-auto px-5 pb-5">
            <p className="font-bold">{dialog.item.title}</p>
            <ul className="flex flex-col gap-1.5">
              {dialog.item.submission?.files.map((file, index) => (
                <li key={index} className="flex min-h-12 items-center gap-2.5 rounded-lg border px-3 text-[15px]">
                  <FileIcon aria-hidden="true" className="size-[18px] shrink-0" />
                  <span className="truncate">{file.name}</span>
                  <span className="-ml-1.5 shrink-0 text-muted-foreground">· {file.size}</span>
                </li>
              ))}
            </ul>
            {dialog.item.submission && (
              <Link href={dialog.item.submission.scriptHref} className={outlineButton}>
                <FileTextIcon aria-hidden="true" className="size-[18px]" />
                {labels.filesView}
              </Link>
            )}
          </div>
        )}
      </HomeworkDialog>
    </div>
  );
}
