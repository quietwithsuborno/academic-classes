import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ArchiveXIcon, ChevronLeftIcon, DownloadIcon } from "lucide-react";
import { focusRing, outlineButton } from "@/components/purchase/purchase-parts";
import { openQuestionConfig, routes, whatsappUrl } from "@/config/site";
import { getCurrentLocale } from "@/lib/current-locale";
import { formatNumber } from "@/lib/format";
import { localize } from "@/lib/localized";
import { getMockCourses } from "@/lib/mock-data/courses";
import { getMockPageSettings } from "@/lib/mock-data/pages";
import { formatDayMonth } from "@/lib/schedule-format";
import type { MarkedScript } from "@/lib/types";
import { cn } from "@/lib/utils";
import { ScriptView, type ScriptViewData } from "./script-view";

/**
 * D-16 দাগানো খাতার পুরো screen (server): উপরের বার (ফেরা, নাম, মোট নম্বর, PDF) আর অবস্থা অনুযায়ী ভেতর —
 * দেখা হয়েছে / এখনো দেখা হয়নি (শুধু নিজের খাতা) / মুছে গেছে। মনোযোগের page, menu নেই (SC-B01)।
 */
/** `backHref`: না দিলে পরীক্ষায় মার্কশিট, হোমওয়ার্কে হোমওয়ার্ক page */
export async function ScriptScreen({ script, backHref: back }: { script: MarkedScript; backHref?: string }) {
  const locale = await getCurrentLocale();
  const t = await getTranslations("Script");
  const n = (value: number) => formatNumber(value, locale);
  const mockPages = await getMockPageSettings();

  const course = getMockCourses().find((item) => item.slug === script.courseSlug);
  const courseName = course ? localize(course.title, locale) : "";
  const title = localize(script.title, locale);
  const backHref = back ?? (script.kind === "exam" ? routes.marksheet(script.id) : routes.homework);
  const subtitle =
    script.status === "pending"
      ? t("pendingSubtitle", { course: courseName, date: formatDayMonth(script.submittedAt, locale) })
      : script.kind === "exam"
        ? t("examSubtitle", { course: courseName })
        : t("homeworkSubtitle", { course: courseName, date: formatDayMonth(script.reviewedAt ?? script.submittedAt, locale) });

  const header = (
    <header className="flex items-center gap-3 border-b bg-background px-3 py-2.5 md:px-5">
      <Link
        href={backHref}
        aria-label={t("back")}
        className={cn(
          "flex size-11 shrink-0 items-center justify-center rounded-lg border bg-card transition-colors hover:border-primary hover:text-primary",
          focusRing
        )}
      >
        <ChevronLeftIcon aria-hidden="true" className="size-5" />
      </Link>
      <div className="min-w-0 flex-1">
        <h1 className="truncate text-[15px] font-bold lg:text-lg">{title}</h1>
        <p className="truncate text-xs text-muted-foreground lg:text-sm">{subtitle}</p>
      </div>
      {script.score !== null && (
        <p
          aria-label={t("scoreLabel", { score: n(script.score), total: n(script.totalMarks) })}
          className="shrink-0 text-right leading-none"
        >
          <span aria-hidden="true" className="text-[22px] font-bold text-primary lg:text-[26px]">
            {n(script.score)}
          </span>
          <span aria-hidden="true" className="text-sm font-semibold text-muted-foreground">
            /{n(script.totalMarks)}
          </span>
        </p>
      )}
      {script.pdfUrl && (
        <a
          href={script.pdfUrl}
          download
          aria-label={t("downloadLabel")}
          className={cn(
            "flex h-11 shrink-0 items-center gap-2 rounded-lg border bg-card px-3 text-sm font-semibold transition-colors hover:border-primary hover:text-primary lg:px-4",
            focusRing
          )}
        >
          <DownloadIcon aria-hidden="true" className="size-4" />
          <span className="hidden lg:inline">{t("download")}</span>
        </a>
      )}
    </header>
  );

  if (script.status === "gone") {
    return (
      <div className="flex min-h-dvh flex-col">
        {header}
        <div className="flex flex-1 items-start justify-center p-4 pt-10 md:pt-16">
          <div className="flex max-w-[460px] flex-col items-center gap-2 rounded-[10px] border border-dashed px-6 py-10 text-center">
            <ArchiveXIcon aria-hidden="true" className="size-8 text-muted-foreground" />
            <h2 className="text-lg font-bold">{t("goneTitle")}</h2>
            <p className="text-[15px] text-muted-foreground">{t("goneText", { years: openQuestionConfig.scriptKeepYears })}</p>
            <Link href={backHref} className={cn(outlineButton, "mt-2 min-h-11")}>
              {script.kind === "exam" ? t("goneExamCta") : t("goneHomeworkCta")}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const pageCount = script.pages.length;
  const data: ScriptViewData = {
    pending: script.status === "pending",
    pages: script.pages.map((page) => {
      const comments = page.comments.map((comment) => ({
        ...comment,
        numberText: n(comment.number),
        markerLabel: t("commentMarker", { n: n(comment.number) }),
      }));
      return {
        number: page.number,
        label: t("pageN", { n: n(page.number) }),
        pageOf: t("pageOf", { n: n(page.number), total: n(pageCount) }),
        imageUrl: page.imageUrl,
        imageAlt: t("pageImageAlt", { n: n(page.number) }),
        questionNumber: page.questionNumber,
        // Mock: দ্বিতীয় পাতা (বা এক পাতা হলে প্রথমটা) আনা যায় না
        error: mockPages.scriptPageError && page.number === Math.min(2, pageCount),
        marks: page.marks.map((mark) => (mark.kind === "score" ? { ...mark, text: `+${n(mark.value)}` } : mark)),
        comments,
        commentsTitle: t("pageComments", { count: n(comments.length) }),
        commentsButton: t("commentsButton", { count: n(comments.length) }),
      };
    }),
    questions:
      script.questions?.map((question) => ({
        number: question.number,
        label: t("questionN", { n: n(question.number) }),
        hereLabel: t("questionHere", { n: n(question.number) }),
        scoreText: `${n(question.score)}/${n(question.totalMarks)}`,
      })) ?? null,
    cqTotal:
      script.kind === "exam" && script.score !== null
        ? { label: t("cqTotal"), scoreText: `${n(script.score)}/${n(script.totalMarks)}` }
        : null,
    teacher:
      script.teacherComment && script.status === "reviewed"
        ? {
            comment: script.teacherComment,
            meta: [
              script.teacherName ? localize(script.teacherName, locale) : null,
              script.reviewedAt ? formatDayMonth(script.reviewedAt, locale) : null,
            ]
              .filter(Boolean)
              .join(" · "),
          }
        : null,
    whatsapp:
      script.status === "reviewed"
        ? {
            href: `${whatsappUrl()}?text=${encodeURIComponent(t("whatsappText", { title }))}`,
            label: t("askWhatsapp"),
          }
        : null,
    zoomSteps: openQuestionConfig.scriptZoomSteps.map((value) => ({ value, text: `${n(value)}%` })),
    labels: {
      pages: t("pages"),
      prevPage: t("prevPage"),
      nextPage: t("nextPage"),
      zoomIn: t("zoomIn"),
      zoomOut: t("zoomOut"),
      zoomLevel: t("zoomLevel"),
      teacherMarks: t("teacherMarks"),
      pinchHint: t("pinchHint"),
      marksTitle: t("marksTitle"),
      cqTotal: t("cqTotal"),
      noPageComments: t("noPageComments"),
      hiddenNote: t("hiddenNote"),
      teacherComment: t("teacherComment"),
      sheetTitle: t("sheetTitle"),
      close: t("close"),
      pendingTitle: t("pendingTitle"),
      pendingText: t("pendingText"),
      pendingNote: t("pendingNote"),
      pageErrorTitle: t("pageErrorTitle"),
      pageErrorText: t("pageErrorText"),
      retry: t("retry"),
    },
  };

  return (
    <div className="flex h-dvh flex-col">
      {header}
      <ScriptView data={data} />
    </div>
  );
}
