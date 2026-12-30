import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { getLocale, getTranslations } from "next-intl/server";
import type { HomeworkItem } from "@/components/homework/homework-data";
import { HomeworkView } from "@/components/homework/homework-view";
import { routes, siteConfig } from "@/config/site";
import { defaultLocale, isLocale, type Locale } from "@/i18n/config";
import { formatFileSize, formatNumber } from "@/lib/format";
import { localize } from "@/lib/localized";
import { requireDemoStudent } from "@/lib/mock-data/auth";
import { getMockFilterCourses } from "@/lib/mock-data/filter-courses";
import { getMockHomework } from "@/lib/mock-data/homework";
import { currentTime, formatClock, formatDayMonth, formatSessionDay } from "@/lib/schedule-format";
import type { Homework } from "@/lib/types";

type Props = { searchParams: Promise<{ course?: string | string[]; subject?: string | string[] }> };

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Homework");
  return { title: `${t("pageTitle")} | ${siteConfig.name}` };
}

// Portal-এর page-এর ভেতরের navigation-ও cookie-নির্ভর আর blocking (D-142)
export const instant = false;

// URL-এর `?course=` পড়া অংশ Suspense-এর ভেতরে (cacheComponents, D-78)
export default function HomeworkPage({ searchParams }: Props) {
  return (
    <Suspense
      fallback={<div aria-busy="true" className="h-[480px] animate-pulse rounded-[10px] border bg-card motion-reduce:animate-none" />}
    >
      <HomeworkContent searchParams={searchParams} />
    </Suspense>
  );
}

// D-05 হোমওয়ার্ক (spec, 8 Dec 2026): কোর্স ও বিষয়ের filter, তারপর বাকি / জমা দেওয়া tab। সব লেখা এখানে, server-এ।
async function HomeworkContent({ searchParams }: Props) {
  await requireDemoStudent();
  // শেষ সময় এখনকার থেকে (D-96)
  await connection();
  const params = await searchParams;
  const rawLocale = await getLocale();
  const locale: Locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const t = await getTranslations("Homework");
  const n = (value: number) => formatNumber(value, locale);

  const [courses, homework] = await Promise.all([getMockFilterCourses(locale), getMockHomework()]);
  const courseBySlug = new Map(courses.map((course) => [course.slug, course]));
  const initialCourse = courses.find((course) => course.slug === params.course);

  const toItem = (item: Homework): HomeworkItem[] => {
    const course = courseBySlug.get(item.courseSlug);
    // মেয়াদ শেষ কোর্সের হোমওয়ার্ক দেখায় না
    if (!course) return [];
    const { submission } = item;
    const review = submission?.review;
    const day = formatSessionDay(item.dueAt, locale, { today: t("today"), tomorrow: t("tomorrow") });
    return [
      {
        id: item.id,
        courseSlug: item.courseSlug,
        subjectId: item.subjectId,
        title: localize(item.title, locale),
        subjectName: course.subjects.find((subject) => subject.id === item.subjectId)?.name ?? "",
        courseName: course.name,
        marksText: t("marks", { marks: n(item.totalMarks) }),
        dueAt: Date.parse(item.dueAt),
        dueText: `${day}, ${formatClock(item.dueAt, locale)}`,
        missedText: t("dueWas", { date: formatDayMonth(item.dueAt, locale) }),
        question: {
          text: item.question.text && localize(item.question.text, locale),
          pdfUrl: item.question.pdfUrl,
        },
        submission: submission && {
          at: Date.parse(submission.submittedAt),
          text: t("submittedOn", {
            date: formatDayMonth(submission.submittedAt, locale),
            count: n(submission.files.length),
          }),
          files: submission.files.map((file) => ({ name: file.name, size: formatFileSize(file.sizeBytes, locale) })),
          scriptHref: routes.homeworkScript(item.id),
          review: review
            ? {
                score: n(review.score),
                total: n(item.totalMarks),
                scoreLabel: t("score", { score: n(review.score), total: n(item.totalMarks) }),
                scriptHref: review.hasAnnotatedScript ? routes.homeworkScript(item.id) : null,
                comment: review.comment,
              }
            : null,
        },
      },
    ];
  };

  return (
    <HomeworkView
      // অন্য link থেকে এলে (`?course=`, `?subject=`) বাছাই নতুন করে
      key={`${params.course ?? ""}/${params.subject ?? ""}`}
      locale={locale}
      serverNow={currentTime()}
      courses={courses}
      initialCourse={initialCourse?.slug ?? ""}
      initialSubject={initialCourse?.subjects.find((subject) => subject.id === params.subject)?.id}
      items={homework.flatMap(toItem)}
      labels={{
        title: t("pageTitle"),
        tabs: t("tabs"),
        tab: { pending: t("tab.pending"), submitted: t("tab.submitted") },
        filter: { course: t("filter.course"), subject: t("filter.subject"), allSubjects: t("filter.allSubjects") },
        allCourses: t("filter.allCourses"),
        more: t("more"),
        emptyPending: t("emptyPending"),
        emptySubmitted: t("emptySubmitted"),
        success: t("success"),
        close: t("close"),
        questionTitle: t("questionDialog.title"),
        questionPdf: t("questionDialog.pdf"),
        filesTitle: t("filesDialog.title"),
        filesView: t("filesDialog.view"),
        card: {
          days: t.raw("left.days"),
          hours: t.raw("left.hours"),
          minutes: t.raw("left.minutes"),
          due: t("due"),
          question: t("question"),
          submit: t("submit"),
          reviewed: t("status.reviewed"),
          reviewing: t("status.reviewing"),
          missed: t("status.missed"),
          timeOver: t("timeOver"),
          script: t("script"),
          seeFiles: t("seeFiles"),
          comment: t("comment"),
        },
        submit: {
          title: t("dialog.title"),
          back: t("dialog.back"),
          dueShort: t("dialog.dueShort"),
          choose: t("dialog.choose"),
          chooseHint: t("dialog.chooseHint"),
          mergeHint: t("dialog.mergeHint"),
          chooseMobile: t("dialog.chooseMobile"),
          chooseMobileHint: t("dialog.chooseMobileHint"),
          camera: t("dialog.camera"),
          cameraHint: t("dialog.cameraHint"),
          phoneHint: t.rich("dialog.phoneHint", { b: (chunks) => <b>{chunks}</b> }),
          files: t.raw("dialog.files"),
          remove: t.raw("dialog.remove"),
          page: t.raw("dialog.page"),
          cancel: t("dialog.cancel"),
          submit: t("dialog.submit"),
          submitCount: t.raw("dialog.submitCount"),
          errorType: t.raw("dialog.errorType"),
          errorSize: t.raw("dialog.errorSize"),
          errorCount: t.raw("dialog.errorCount"),
          errorSubmit: t("dialog.errorSubmit"),
        },
      }}
    />
  );
}
