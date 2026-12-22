import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { TimerIcon } from "lucide-react";
import { FocusHeader } from "@/components/common/focus-header";
import { filledButtonLg, outlineButtonLg } from "@/components/common/buttons";
import { examStartSettings, routes } from "@/config/site";
import { getCurrentLocale } from "@/lib/current-locale";
import { formatDecimal, formatNumber } from "@/lib/format";
import { localize } from "@/lib/localized";
import { getMockCourseSubjects } from "@/lib/mock-data/course-subjects";
import { getMockCourses } from "@/lib/mock-data/courses";
import { mockStartExam } from "@/lib/mock-data/exam-attempt-actions";
import type { ExamToTake } from "@/lib/mock-data/exam-attempt";
import { formatClock, formatClockRange } from "@/lib/schedule-format";
import { cn } from "@/lib/utils";

// D-08 "শুরুর আগে" (XM-B02): পরীক্ষার তথ্য, দেরিতে এলে কত সময় পাবে, নিয়ম, "পরীক্ষা শুরু করো"।
// মনোযোগের page (XM-B01): portal-এর menu, tab bar, WhatsApp নেই — শুধু উপরের সরু বার।

/** জানা সংখ্যার ঘর → নির্দিষ্ট কলাম (auto-fit না) */
const factColumns: Record<number, string> = { 1: "md:grid-cols-1", 2: "md:grid-cols-2", 3: "md:grid-cols-3", 4: "md:grid-cols-4", 5: "md:grid-cols-5" };

export async function ExamStart({ toTake, now }: { toTake: ExamToTake; now: string }) {
  const t = await getTranslations("ExamTake");
  const tExams = await getTranslations("Exams");
  const locale = await getCurrentLocale();
  const n = (value: number) => formatNumber(value, locale);
  const { exam, availableSeconds, isLate } = toTake;
  const { setup } = exam;

  const course = getMockCourses().find((item) => item.slug === exam.courseSlug);
  const courseName = course ? localize(course.title, locale) : "";
  const subject = getMockCourseSubjects(exam.courseSlug).find((item) => item.id === exam.subjectId);
  const subjectLine = [subject && localize(subject.name, locale), courseName].filter(Boolean).join(" · ");

  const facts = [
    setup.mcqCount > 0 && { value: t("facts.count", { count: n(setup.mcqCount) }), label: t("facts.mcq") },
    setup.cqCount > 0 && { value: t("facts.count", { count: n(setup.cqCount) }), label: t("facts.cq") },
    { value: n(setup.totalMarks), label: t("facts.marks") },
    { value: t("facts.minutes", { minutes: n(setup.durationMinutes) }), label: t("facts.time") },
    examStartSettings.showNegative &&
      setup.mcqCount > 0 &&
      (setup.negativePerWrong > 0
        ? { value: t("facts.negative", { mark: formatDecimal(setup.negativePerWrong, locale, 2) }), label: t("facts.perWrong") }
        : { value: t("facts.noNegativeValue"), label: t("facts.noNegativeLabel") }),
  ].filter((fact) => fact !== false);

  const rules = [
    t("rules.timer"),
    t("rules.autosave"),
    t("rules.change"),
    ...(setup.cqCount > 0 ? [t("rules.cqPhotos")] : []),
    t("rules.autoSubmit"),
    t("rules.once"),
  ];

  return (
    <div className="flex min-h-dvh flex-col">
      <FocusHeader title={t("header")} subtitle={courseName} backHref={routes.liveExams} backLabel={t("back")} />
      <main className="mx-auto flex w-full max-w-[760px] flex-1 flex-col px-4 pt-3.5 md:p-6">
        <div className="flex flex-1 flex-col gap-3 md:flex-none md:gap-4 md:rounded-[10px] md:border md:bg-card md:p-8">
          {(examStartSettings.showTags || examStartSettings.showWindow) && (
            <div className="flex flex-wrap items-center gap-2">
              {examStartSettings.showTags && (
                <>
                  <span className="inline-flex items-center gap-1.5 rounded bg-primary px-2 py-px text-xs font-semibold text-primary-foreground">
                    <span aria-hidden="true" className="size-1.5 rounded-full bg-current motion-safe:animate-pulse" />
                    {t("live")}
                  </span>
                  <span className="rounded bg-muted px-2 py-px text-xs font-medium">{tExams(`format.${setup.format}`)}</span>
                </>
              )}
              {examStartSettings.showWindow && (
                <span className="text-sm text-muted-foreground">{formatClockRange(exam.startsAt, exam.endsAt, locale)}</span>
              )}
            </div>
          )}

          <div className="flex flex-col gap-1">
            <h1 className="text-[22px] leading-snug font-bold lg:text-[30px]">{localize(exam.title, locale)}</h1>
            {examStartSettings.showSubject && subjectLine && <p className="text-sm text-muted-foreground">{subjectLine}</p>}
          </div>

          {examStartSettings.showFacts && facts.length > 0 && (
            <dl className={cn("grid grid-cols-2 gap-2 md:gap-3", factColumns[facts.length])}>
              {facts.map((fact) => (
                <div key={fact.label} className="flex flex-col-reverse rounded-lg bg-muted px-3.5 py-2.5">
                  <dt className="text-[13px] text-muted-foreground">{fact.label}</dt>
                  <dd className="text-lg font-bold">{fact.value}</dd>
                </div>
              ))}
            </dl>
          )}

          {isLate && (
            <div role="note" className="flex items-start gap-2.5 rounded-lg border border-primary/30 bg-accent px-3.5 py-3 text-[15px]">
              <TimerIcon aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-primary" />
              <p>
                <b>{t("late", { minutes: n(Math.floor(availableSeconds / 60)) })}</b>{" "}
                {t("lateDetail", { end: formatClock(exam.endsAt, locale), now: formatClock(now, locale) })}
              </p>
            </div>
          )}

          {examStartSettings.showRules && (
            <section aria-labelledby="exam-rules" className="flex flex-col gap-1">
              <h2 id="exam-rules" className="text-[19px] font-bold">
                {t("rulesTitle")}
              </h2>
              <ul>
                {rules.map((rule) => (
                  <li key={rule} className="flex gap-2.5 py-1 text-[15px]">
                    <span aria-hidden="true" className="mt-[9px] size-[7px] shrink-0 rounded-full bg-muted-foreground" />
                    {rule}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* Mobile-এ নিচে আটকে থাকা বার (শুধু শুরু), desktop-এ card-এর ভেতরে দুটো button */}
          <form
            action={mockStartExam.bind(null, exam.examId)}
            className="sticky bottom-0 -mx-4 mt-auto flex gap-2.5 border-t bg-background px-4 pt-2.5 pb-3.5 md:static md:mx-0 md:mt-2 md:border-0 md:bg-transparent md:p-0"
          >
            <button type="submit" className={cn(filledButtonLg, "flex-1 md:flex-none md:px-5")}>
              {t("start")}
            </button>
            <Link href={routes.liveExams} className={cn(outlineButtonLg, "hidden md:flex md:px-5")}>
              {t("later")}
            </Link>
          </form>
        </div>
      </main>
    </div>
  );
}
