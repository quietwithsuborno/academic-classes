"use client";

import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Dialog } from "radix-ui";
import { ChevronDownIcon, LockIcon, XIcon } from "lucide-react";
import { useLoginDialog } from "@/components/auth/login-dialog";
import { CourseThumb, focusRing, textLink } from "@/components/purchase/purchase-parts";
import { filledButtonLg, outlineButtonLg } from "@/components/common/buttons";
import { cn } from "@/lib/utils";
import { EbookCover } from "./ebook-cover";

/** Card-এর সব লেখা server-এ চালু ভাষায় তৈরি (D-32) */
export type EbookCardData = {
  id: string;
  gradeSlug: string;
  subjectKey: string;
  title: string;
  /** "এইচএসসি · পদার্থবিজ্ঞান" */
  meta: string;
  pagesText: string;
  subjectName: string;
  /** ফ্রি, বা কোর্সের সাথে কিন্তু কোর্সটা কেনা: সরাসরি পড়া */
  readHref: string | null;
  isFree: boolean;
  /** কোর্সের সাথে আর কেনা হয়নি: কোন কোর্স কিনলে পাওয়া যাবে (popup, wireframe 11) */
  courses: { slug: string; title: string; priceText: string; imageUrl: string; href: string }[];
};

type Option = { value: string; name: string };

type Labels = {
  title: string;
  subtitle: string;
  gradeLabel: string;
  subjectLabel: string;
  allGrades: string;
  allSubjects: string;
  listLabel: string;
  free: string;
  withCourse: string;
  read: string;
  details: string;
  /** "আরো ই-বুক দেখুন (+N)", N = ০…মোট (server-এ তৈরি) */
  loadMore: string[];
  /** "Nটি ই-বুক", N = ০…মোট */
  count: string[];
  emptyTitle: string;
  emptyText: string;
  emptyCta: string;
  lockedText: string;
  viewCourse: string;
  /** কোর্সের নাম বসানোর জায়গা `{title}` */
  viewCourseLabel: string;
  alreadyBought: string;
  login: string;
  close: string;
};

type Props = {
  ebooks: EbookCardData[];
  grades: Option[];
  subjects: Option[];
  pageSize: number;
  coursesHref: string;
  /** Visitor হলে popup-এ "আগেই কিনেছেন? লগইন করুন" */
  isVisitor: boolean;
  labels: Labels;
};

function ebookListHref(grade: string | null, subject: string | null) {
  const params = new URLSearchParams();
  if (grade) params.set("grade", grade);
  if (subject) params.set("subject", subject);
  const query = params.toString();
  return query ? `?${query}` : window.location.pathname;
}

// P-13-এর filter আর ই-বুকের তালিকা (spec 11 Dec: সার্চ আর chip-এর বদলে দুইটা dropdown)।
// - বাছাই URL-এ (?grade=hsc&subject=chemistry), P-02-এর মতো replaceState + useSearchParams (D-67)।
// - বাছলে dropdown-এর border গাঢ়, আর শিরোনামের নিচের লাইনে "এইচএসসি · রসায়ন · ১টি ই-বুক"।
// - প্রথমে pageSize-টা, "আরো ই-বুক দেখুন (+N)" চাপলে বাকি (D-70-এর মতো focus নতুন প্রথম card-এ)।
export function EbookList({ ebooks, grades, subjects, pageSize, coursesHref, isVisitor, labels }: Props) {
  const searchParams = useSearchParams();
  const rawGrade = searchParams.get("grade");
  const rawSubject = searchParams.get("subject");
  const grade = grades.some((option) => option.value === rawGrade) ? rawGrade : null;
  const subject = subjects.some((option) => option.value === rawSubject) ? rawSubject : null;
  const filterKey = `${grade ?? "all"}-${subject ?? "all"}`;

  const [shown, setShown] = useState({ key: filterKey, count: pageSize });
  const visibleCount = shown.key === filterKey ? shown.count : pageSize;
  const [lockedId, setLockedId] = useState<string | null>(null);
  const openLogin = useLoginDialog();

  const filtered = ebooks.filter(
    (ebook) => (grade === null || ebook.gradeSlug === grade) && (subject === null || ebook.subjectKey === subject)
  );
  const visible = filtered.slice(0, visibleCount);
  const remaining = filtered.length - visible.length;
  const locked = ebooks.find((ebook) => ebook.id === lockedId) ?? null;

  const listRef = useRef<HTMLUListElement>(null);
  function loadMore() {
    const firstNewIndex = visibleCount;
    flushSync(() => setShown({ key: filterKey, count: visibleCount + pageSize }));
    const item = listRef.current?.children[firstNewIndex];
    if (!(item instanceof HTMLElement)) return;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    item.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
    item.querySelector<HTMLElement>("a, button")?.focus({ preventScroll: true });
  }

  function setFilters(nextGrade: string | null, nextSubject: string | null) {
    window.history.replaceState(null, "", ebookListHref(nextGrade, nextSubject));
  }

  const countText = labels.count[Math.min(filtered.length, labels.count.length - 1)];
  const isFiltered = grade !== null || subject !== null;
  const summary = [
    grade && grades.find((option) => option.value === grade)?.name,
    subject && subjects.find((option) => option.value === subject)?.name,
    countText,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <>
      <div className="mb-5 flex flex-col gap-4 lg:mb-6 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="text-[22px] font-bold lg:text-[30px]">{labels.title}</h1>
          {/* বাছলে সারাংশ; চোখে দেখা লাইনই screen reader-কে বদল জানায় */}
          <p aria-live="polite" className="mt-1 text-sm text-muted-foreground lg:text-[15px]">
            {isFiltered ? summary : `${labels.subtitle} ${countText}`}
          </p>
        </div>
        {ebooks.length > 0 && (
          <div className="grid grid-cols-2 gap-2 sm:gap-3 lg:flex">
            <FilterSelect
              label={labels.gradeLabel}
              value={grade}
              allLabel={labels.allGrades}
              options={grades}
              onChange={(value) => setFilters(value, subject)}
            />
            <FilterSelect
              label={labels.subjectLabel}
              value={subject}
              allLabel={labels.allSubjects}
              options={subjects}
              onChange={(value) => setFilters(grade, value)}
            />
          </div>
        )}
      </div>

      {filtered.length > 0 ? (
        <>
          <ul
            ref={listRef}
            key={filterKey}
            aria-label={labels.listLabel}
            className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4 lg:gap-[22px]"
          >
            {visible.map((ebook) => (
              <li
                key={ebook.id}
                className="scroll-mt-24 animate-in duration-300 fade-in slide-in-from-bottom-2 motion-reduce:animate-none"
              >
                <article className="flex h-full flex-col overflow-hidden rounded-[10px] border bg-card text-card-foreground">
                  <div className="relative">
                    <EbookCover subject={ebook.subjectName} />
                    <span
                      className={cn(
                        "absolute top-2 left-2 inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-semibold",
                        ebook.isFree
                          ? "border bg-card text-foreground"
                          : "bg-foreground text-background"
                      )}
                    >
                      {!ebook.isFree && <LockIcon aria-hidden="true" className="size-3" />}
                      {ebook.isFree ? labels.free : labels.withCourse}
                    </span>
                  </div>
                  <div className="flex flex-1 flex-col gap-1 p-3 lg:p-4">
                    <h2 className="text-[15px] leading-snug font-bold lg:text-[17px]">{ebook.title}</h2>
                    <p className="text-[13px] text-muted-foreground lg:text-sm">{ebook.meta}</p>
                    <p className="text-[13px] text-muted-foreground lg:text-sm">{ebook.pagesText}</p>
                    <div className="mt-auto pt-3">
                      {ebook.readHref ? (
                        <Link href={ebook.readHref} className={cn(filledButtonLg, "min-h-11 w-full px-3")}>
                          {labels.read}
                        </Link>
                      ) : (
                        <button
                          type="button"
                          aria-haspopup="dialog"
                          onClick={() => setLockedId(ebook.id)}
                          className={cn(outlineButtonLg, "min-h-11 w-full px-3")}
                        >
                          {labels.details}
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              </li>
            ))}
          </ul>
          {remaining > 0 && (
            <div className="mt-6 flex justify-center lg:mt-7">
              <button type="button" onClick={loadMore} className={cn(outlineButtonLg, "w-full sm:w-auto")}>
                {labels.loadMore[Math.min(remaining, labels.loadMore.length - 1)]}
              </button>
            </div>
          )}
        </>
      ) : (
        // ফিল্টারে কিছু নেই, বা কোনো ই-বুক প্রকাশ হয়নি (wireframe 05–08)
        <div className="flex flex-col items-center gap-2 rounded-[10px] border border-dashed px-4 py-14 text-center">
          <p className="text-lg font-bold">{labels.emptyTitle}</p>
          <p className="text-muted-foreground">{labels.emptyText}</p>
          <Link href={coursesHref} className={cn(filledButtonLg, "mt-3")}>
            {labels.emptyCta}
          </Link>
        </div>
      )}

      {/* "কোর্সের সাথে" ই-বুকের popup (wireframe 11, 12) */}
      <Dialog.Root open={locked !== null} onOpenChange={(open) => !open && setLockedId(null)}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-[rgb(40_40_40/0.45)] backdrop-blur-[4px] data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0 motion-reduce:animate-none!" />
          {locked && (
            <Dialog.Content
              aria-describedby={undefined}
              className="fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-24px)] w-[calc(100%-24px)] max-w-[460px] -translate-x-1/2 -translate-y-1/2 flex-col gap-3 overflow-y-auto rounded-2xl bg-card p-5 text-card-foreground shadow-[0_20px_50px_rgb(0_0_0/0.35)] outline-none data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95 motion-reduce:animate-none! sm:p-6 dark:border"
            >
              <div className="flex items-start justify-between gap-3">
                <span className="inline-flex items-center gap-1 rounded-md bg-foreground px-2 py-0.5 text-xs font-semibold text-background">
                  <LockIcon aria-hidden="true" className="size-3" />
                  {labels.withCourse}
                </span>
                <Dialog.Close
                  aria-label={labels.close}
                  className={cn(
                    "-mt-1 -mr-1 flex size-11 shrink-0 items-center justify-center rounded-full border transition-colors hover:bg-muted",
                    focusRing
                  )}
                >
                  <XIcon aria-hidden="true" className="size-[18px]" />
                </Dialog.Close>
              </div>
              <Dialog.Title className="text-xl font-bold">{locked.title}</Dialog.Title>
              <p className="text-[15px]">{labels.lockedText}</p>
              <ul className="divide-y rounded-[10px] border">
                {locked.courses.map((course) => (
                  <li key={course.slug} className="flex items-center gap-3 p-3">
                    <CourseThumb src={course.imageUrl} className="h-12 w-[72px]" />
                    <div className="min-w-0 flex-1">
                      <p className="leading-snug font-semibold">{course.title}</p>
                      <p className="text-sm text-muted-foreground">{course.priceText}</p>
                    </div>
                    <Link
                      href={course.href}
                      aria-label={labels.viewCourseLabel.replace("{title}", course.title)}
                      className={cn(outlineButtonLg, "min-h-11 shrink-0 px-4")}
                    >
                      {labels.viewCourse}
                    </Link>
                  </li>
                ))}
              </ul>
              {isVisitor && (
                <p className="text-sm text-muted-foreground">
                  {labels.alreadyBought}{" "}
                  <button
                    type="button"
                    onClick={() => {
                      setLockedId(null);
                      // কেনা থাকলে login-এর পর page নিজেই নতুন করে আসে, তখন "পড়ুন" দেখায়
                      openLogin({ type: "stay" });
                    }}
                    className={cn(textLink, "inline-flex min-h-11 items-center text-foreground")}
                  >
                    {labels.login}
                  </button>
                </p>
              )}
            </Dialog.Content>
          )}
        </Dialog.Portal>
      </Dialog.Root>
    </>
  );
}

/** শ্রেণি/বিষয়ের dropdown: native `<select>` (phone-এ system-এর তালিকা, keyboard নিজে থেকেই চলে) */
function FilterSelect({
  label,
  value,
  allLabel,
  options,
  onChange,
}: {
  label: string;
  value: string | null;
  allLabel: string;
  options: Option[];
  onChange: (value: string | null) => void;
}) {
  return (
    <label className="relative block lg:w-[260px]">
      <span className="sr-only">{label}</span>
      <select
        value={value ?? ""}
        onChange={(event) => onChange(event.target.value || null)}
        className={cn(
          "h-12 w-full appearance-none rounded-lg border bg-card pr-10 pl-3.5 text-base transition-colors",
          // বাছা থাকলে গাঢ় border (spec)
          value ? "border-2 border-foreground font-semibold" : "border-input hover:border-foreground/50",
          focusRing
        )}
      >
        <option value="">{allLabel}</option>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.name}
          </option>
        ))}
      </select>
      <ChevronDownIcon
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 right-3 size-5 -translate-y-1/2 text-muted-foreground"
      />
    </label>
  );
}
