import { Suspense, type ReactNode } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { getLocale, getTranslations } from "next-intl/server";
import { ArrowLeftIcon, CheckCircle2Icon, CircleAlertIcon, LoaderCircleIcon, SearchXIcon, SkipForwardIcon } from "lucide-react";
import { filledButton, focusRing, outlineButton } from "@/components/common/buttons";
import { EmptyState } from "@/components/common/empty-state";
import { ProgressBar } from "@/components/common/progress-bar";
import { QbAiGive, type QbAiGiveLabels } from "@/components/qb-ai/qb-ai-give";
import { QbAiJobsList, qbAiJobTitle } from "@/components/qb-ai/qb-ai-jobs-list";
import { QbAiPoll, QbAiReadingActions, QbAiUnread, type QbAiUnreadLabels } from "@/components/qb-ai/qb-ai-reading";
import { QbAiSteps } from "@/components/qb-ai/qb-ai-steps";
import { QbAiStudio, type QbAiStudioItem, type QbAiStudioText } from "@/components/qb-ai/qb-ai-studio";
import type { QbAiFigureLabels } from "@/components/qb-ai/qb-ai-figure";
import { getQbRichLabels } from "@/components/qb-write/qb-rich-labels";
import { qbAiSettings, routes } from "@/config/site";
import { defaultLocale, isLocale, type Locale } from "@/i18n/config";
import { formatNumber, formatPercent, formatYear } from "@/lib/format";
import { getMockQbAiJob, getMockQbAiJobs, getMockQbAiLimit, type QbAiJobRecord } from "@/lib/mock-data/question-bank-ai";
import { QB_BOARDS } from "@/lib/mock-data/question-bank-list";
import { qbBatchDoubt } from "@/lib/mock-data/question-bank-review";
import { hasQbPermission, requireStaff, savesDirectly, getMockQbCatalogForStaff } from "@/lib/mock-data/staff";
import { QB_DIFFICULTIES } from "@/lib/qb-filters";
import { currentYear, formatDayMonth } from "@/lib/schedule-format";
import type { QbAiJob, QbAiSource, QbBatchCheck, QbBatchItem, StaffUser } from "@/lib/types";
import { cn } from "@/lib/utils";

export const instant = false; // কে login করা তা API থেকে জানা পর্যন্ত page অপেক্ষা করে (D-142)

// Q-06 AI দিয়ে প্রশ্ন যোগ (spec §৮, wireframe Q06-*): একই ঠিকানায় চার রূপ, URL দেখে —
// - কিছু না: পাতা দেওয়া (`?via=images|pdf|scan`), নিচে আগের কাজ;
// - `?job=`: AI পড়ছে (২ সেকেন্ড পরপর হালনাগাদ) → পড়া যায়নি এমন পাতা থাকলে সেগুলো → না হলে স্টুডিও;
//   `&view=studio` দিলে পড়ার মাঝেও স্টুডিও; সব প্রশ্নের কাজ শেষ হলে ছোট "শেষ" card।
// লেখা সব এখানে বানানো, click/state-এর অংশ `components/qb-ai/*`-এ।
export async function generateMetadata() {
  const t = await getTranslations("QuestionBank");
  return { title: `${t("nav.aiImport")} | ${t("title")} | Academic Classes` };
}

export default function QbAiImportPage({ searchParams }: PageProps<"/staff/question-bank/ai-import">) {
  return (
    <Suspense>
      <QbAiImportContent searchParams={searchParams} />
    </Suspense>
  );
}

async function QbAiImportContent({ searchParams }: { searchParams: PageProps<"/staff/question-bank/ai-import">["searchParams"] }) {
  const user = await requireStaff("aiImport");
  await connection();
  const rawLocale = await getLocale();
  const locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const params = await searchParams;
  const jobId = typeof params.job === "string" ? params.job : "";
  const via = params.via === "pdf" || params.via === "scan" ? params.via : "images";
  const digits = Array.from({ length: 10 }, (_, digit) => formatNumber(digit, locale)).join("");

  if (jobId) return <QbAiJobView user={user} jobId={jobId} studio={params.view === "studio"} locale={locale} digits={digits} />;
  return <QbAiGiveView user={user} via={via} locale={locale} digits={digits} />;
}

/** শিরোনাম (h1) আর নিচের ছোট লেখা */
async function Heading({ sub }: { sub: string }) {
  const t = await getTranslations("QuestionBank");
  return (
    <>
      <h1 className="text-[22px] font-bold lg:text-[30px]">{t("nav.aiImport")}</h1>
      <p className="mt-1 text-muted-foreground">{sub}</p>
    </>
  );
}

async function Steps({ current, running = false, digits }: { current: number; running?: boolean; digits: string }) {
  if (!qbAiSettings.showSteps) return null;
  const t = await getTranslations("QbAi");
  return (
    <QbAiSteps
      steps={t.raw("steps") as string[]}
      current={current}
      running={running}
      label={t("stepsLabel")}
      doneText={t("stepDone")}
      nowText={t("stepNow")}
      digits={digits}
    />
  );
}

// ---------- পাতা দেওয়া ----------
async function QbAiGiveView({ user, via, locale, digits }: { user: StaffUser; via: QbAiSource; locale: Locale; digits: string }) {
  const t = await getTranslations("QbAi");
  const [catalog, jobs, limit] = await Promise.all([getMockQbCatalogForStaff(), getMockQbAiJobs(user), getMockQbAiLimit()]);

  // এই ফাইলের কোন পাতা আগে পড়া হয়েছে ("আগে পড়া পাতা বাদ দিন")
  const readPages: Record<string, number[]> = {};
  for (const job of jobs) {
    if (job.source !== "pdf" || !job.fileName) continue;
    const pages = Array.from({ length: job.pagesDone }, (_, index) => job.pageFrom + index);
    readPages[job.fileName] = [...new Set([...(readPages[job.fileName] ?? []), ...pages])];
  }

  // আগের কাজের খোলা সারিতে "দেখতে হবে"-র প্রশ্ন আর কেন (প্রথম তিনটা)
  const doubts: Record<string, Pick<QbBatchItem, "no" | "checks">[]> = {};
  if (qbAiSettings.showPreviousJobs) {
    for (const job of jobs.filter((entry) => entry.status === "review")) {
      const found = await getMockQbAiJob(user, job.id);
      doubts[job.id] = (found?.items ?? []).filter(qbBatchDoubt).slice(0, 3);
    }
  }

  return (
    <div className="flex flex-col gap-8">
      <QbAiGive
        labels={t.raw("give") as QbAiGiveLabels}
        catalog={catalog}
        initialSource={via}
        remainingPercent={limit.remainingPercent}
        resetsOn={formatDayMonth(limit.resetsAt, locale)}
        readPages={readPages}
        hrefs={{
          excel: routes.qbExcel,
          write: routes.qbWrite,
          usage: hasQbPermission(user, "aiUsage") ? routes.qbAiUsage : null,
          job: `${routes.qbAiImport}?job=`,
        }}
        settings={{
          showKnown: qbAiSettings.showKnownFields,
          showUrgency: qbAiSettings.showUrgency,
          showEstimate: qbAiSettings.showLimitEstimate,
          showScan: qbAiSettings.showScan,
          maxImages: qbAiSettings.maxImages,
        }}
        locale={locale}
        digits={digits}
        heading={<Heading sub={t("sub")} />}
        steps={<Steps current={0} digits={digits} />}
      />
      {qbAiSettings.showPreviousJobs && <QbAiJobsList jobs={jobs} doubts={doubts} locale={locale} />}
    </div>
  );
}

// ---------- একটা কাজ ----------
async function QbAiJobView({ user, jobId, studio, locale, digits }: { user: StaffUser; jobId: string; studio: boolean; locale: Locale; digits: string }) {
  const t = await getTranslations("QbAi");
  const found = await getMockQbAiJob(user, jobId);
  const back = (
    <Link href={routes.qbAiImport} className={cn("inline-flex min-h-11 items-center gap-1.5 self-start font-semibold text-primary hover:underline", focusRing)}>
      <ArrowLeftIcon aria-hidden="true" className="size-[18px]" />
      {t("back")}
    </Link>
  );
  if (!found) {
    return (
      <div className="flex flex-col gap-4">
        {back}
        <EmptyState
          icon={<SearchXIcon aria-hidden="true" />}
          action={
            <Link href={routes.qbAiImport} className={outlineButton}>
              {t("back")}
            </Link>
          }
        >
          {t("notFound")}
        </EmptyState>
      </div>
    );
  }
  const { job } = found;
  const title = await qbAiJobTitle(job, locale);

  if (job.status === "saved" || job.status === "sent") return <QbAiFinished job={job} title={title} user={user} locale={locale} digits={digits} back={back} />;
  if (job.status === "reading" && !studio) return <QbAiReadingView job={job} all={found.all} title={title} locale={locale} digits={digits} />;
  if (job.unread.length > 0 && !studio) return <QbAiUnreadView job={job} made={found.items.length} title={title} locale={locale} digits={digits} />;
  return (
    <QbAiStudioView job={job} items={found.items} cls={found.record.cls ?? null} draft={found.record.dr ?? null} title={title} user={user} locale={locale} digits={digits} />
  );
}

async function QbAiReadingView({ job, all, title, locale, digits }: { job: QbAiJob; all: QbBatchItem[]; title: string; locale: Locale; digits: string }) {
  const t = await getTranslations("QbAi");
  const tr = await getTranslations("QbAi.reading");
  const n = (value: number) => formatNumber(value, locale);
  const total = job.pageTo - job.pageFrom + 1;
  const unread = new Set(job.unread.map((page) => page.page));
  const pages = Array.from({ length: total }, (_, index) => job.pageFrom + index);
  const href = `${routes.qbAiImport}?job=${job.id}`;

  const status = (page: number, index: number): { text: string; icon: ReactNode; tone: string } => {
    if (index < job.pagesDone) {
      if (unread.has(page)) return { text: tr("pageUnread"), icon: <CircleAlertIcon aria-hidden="true" className="size-4" />, tone: "text-primary" };
      const count = all.filter((item) => item.page === page).length;
      if (count === 0) return { text: tr("pageSkipped"), icon: <SkipForwardIcon aria-hidden="true" className="size-4" />, tone: "text-muted-foreground" };
      return { text: tr("pageQuestions", { n: n(count) }), icon: <CheckCircle2Icon aria-hidden="true" className="size-4" />, tone: "text-success" };
    }
    if (index === job.pagesDone)
      return { text: tr("pageReading"), icon: <LoaderCircleIcon aria-hidden="true" className="size-4 animate-spin motion-reduce:animate-none" />, tone: "text-foreground" };
    return { text: tr("pageWaiting"), icon: null, tone: "text-muted-foreground" };
  };

  return (
    <div className="flex flex-col gap-5">
      <QbAiPoll />
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <Heading sub={title} />
        </div>
        <QbAiReadingActions
          jobId={job.id}
          canStop
          hasMade={job.questionsMade > 0}
          hrefs={{ another: routes.qbAiImport, studio: `${href}&view=studio` }}
          labels={{ stop: tr("stop"), another: tr("another"), seeMade: tr("seeMade"), stopped: tr("stopped"), failed: t("failed") }}
        />
      </div>
      <Steps current={1} running digits={digits} />
      <section className="flex flex-col gap-3 rounded-[10px] border bg-card px-4 py-4 md:px-5">
        <p className="text-lg font-bold" aria-live="polite">
          {tr("progress", { total: n(total), done: n(job.pagesDone), n: n(job.questionsMade) })}
        </p>
        <ProgressBar value={(job.pagesDone / total) * 100} label={tr("progressLabel")} />
        <p className="text-[15px] text-muted-foreground">{tr("keepsRunning")}</p>
        {job.urgent && <p className="text-sm font-semibold text-primary">{tr("urgent")}</p>}
      </section>
      {qbAiSettings.showPageList && (
        <ul aria-label={tr("pagesLabel")} className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
          {pages.map((page, index) => {
            const state = status(page, index);
            return (
              <li key={page} className="flex flex-col gap-0.5 rounded-[10px] border bg-card px-3 py-2.5">
                <b className="text-[15px]">{job.source === "pdf" ? tr("page", { n: n(page) }) : tr("image", { n: n(index + 1) })}</b>
                <span className={cn("inline-flex items-center gap-1.5 text-sm font-semibold", state.tone)}>
                  {state.icon}
                  {state.text}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

async function QbAiUnreadView({ job, made, title, locale, digits }: { job: QbAiJob; made: number; title: string; locale: Locale; digits: string }) {
  const t = await getTranslations("QbAi");
  const tu = await getTranslations("QbAi.unread");
  const n = (value: number) => formatNumber(value, locale);
  const total = job.pageTo - job.pageFrom + 1;
  const ok = total - job.unread.length;
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <Heading sub={title} />
        </div>
        {made > 0 && (
          <Link href={`${routes.qbAiImport}?job=${job.id}&view=studio`} className={cn(filledButton, "max-sm:w-full")}>
            {tu("seeN", { n: n(made) })}
          </Link>
        )}
      </div>
      <Steps current={2} digits={digits} />
      <div>
        <p className="text-lg font-bold">{tu("summary", { total: n(total), ok: n(ok), bad: n(job.unread.length) })}</p>
        {made > 0 && <p className="text-[15px] text-muted-foreground">{tu("made", { ok: n(ok), n: n(made) })}</p>}
      </div>
      <QbAiUnread jobId={job.id} pages={job.unread} writeHref={routes.qbWrite} labels={t.raw("unread") as QbAiUnreadLabels} failed={t("failed")} digits={digits} />
    </div>
  );
}

async function QbAiFinished({ job, title, user, locale, digits, back }: { job: QbAiJob; title: string; user: StaffUser; locale: Locale; digits: string; back: ReactNode }) {
  const ts = await getTranslations("QbAi.studio");
  const tj = await getTranslations("QbAi.give.jobs");
  const n = (value: number) => formatNumber(value, locale);
  const questions = savesDirectly(user) ? routes.qbQuestions : `${routes.qbQuestions}?by=${user.id}&status=pending`;
  return (
    <div className="flex flex-col gap-5">
      {back}
      <div>
        <Heading sub={title} />
      </div>
      <Steps current={4} digits={digits} />
      <section className="flex flex-col items-center gap-3 rounded-[10px] border bg-card px-5 py-10 text-center">
        <CheckCircle2Icon aria-hidden="true" className="qb-ai-pop size-12 text-success" />
        <h2 className="text-xl font-bold">{job.status === "saved" ? ts("finishedSaved") : ts("finishedSent")}</h2>
        <ul className="flex flex-wrap justify-center gap-x-6 gap-y-1 text-[15px] text-muted-foreground">
          <li>{tj(job.status === "saved" ? "saved" : "sent", { n: n(job.result?.saved ?? 0) })}</li>
          {(job.result?.removed ?? 0) > 0 && <li>{tj("removed", { n: n(job.result?.removed ?? 0) })}</li>}
        </ul>
        <div className="mt-2 flex flex-wrap justify-center gap-2">
          <Link href={routes.qbAiImport} className={outlineButton}>
            {ts("morePages")}
          </Link>
          <Link href={questions} className={filledButton}>
            {savesDirectly(user) ? ts("seeQuestions") : ts("seeMine")}
          </Link>
        </div>
      </section>
    </div>
  );
}

async function QbAiStudioView({
  job,
  items,
  cls,
  draft,
  title,
  user,
  locale,
  digits,
}: {
  job: QbAiJob;
  draft: QbAiJobRecord["dr"] | null;
  items: QbBatchItem[];
  cls: { c: string; s: string; ch: string } | null;
  title: string;
  user: StaffUser;
  locale: Locale;
  digits: string;
}) {
  const t = await getTranslations("QbAi");
  const ts = await getTranslations("QbAi.studio");
  const tb = await getTranslations("QbReview.batch");
  const tm = await getTranslations("QbDashboard.mine");
  const tl = await getTranslations("QbList");
  const tk = await getTranslations("QbAi.give.known");
  const tw = await getTranslations("QbWrite");
  const n = (value: number) => formatNumber(value, locale);
  const [catalog, rich] = await Promise.all([getMockQbCatalogForStaff(), getQbRichLabels(digits)]);
  const letters = [tm("opt.0"), tm("opt.1"), tm("opt.2"), tm("opt.3")];
  const boardName = (board: string | null) => QB_BOARDS.find((item) => item.id === board)?.name ?? null;

  // শুরুর শ্রেণি-বিষয়-অধ্যায়: আগে সেভে বাছা থাকলে সেটা, না হলে প্রশ্নের টপিক যে অধ্যায়ের
  const topicId = items[0]?.topicId;
  const home = catalog.subjects.flatMap((subject) => subject.chapters.map((chapter) => ({ subject, chapter }))).find(({ chapter }) => chapter.topics.some((topic) => topic.id === topicId));
  const initialPlace = cls
    ? { classId: cls.c, subjectId: cls.s, chapterId: cls.ch }
    : { classId: home?.subject.classId ?? catalog.classes[0]?.id ?? "", subjectId: home?.subject.id ?? "", chapterId: home?.chapter.id ?? "" };

  const checkText = (check: QbBatchCheck) =>
    check.kind === "answerMismatch" || check.kind === "blurry" ? tb(`checks.${check.kind}`, { option: letters[check.option] }) : tb(`checks.${check.kind}`);
  const flagText = (check: QbBatchCheck) =>
    check.kind === "blurry" ? tb("flags.blurry", { option: letters[check.option] }) : check.ok ? null : tb(`flags.${check.kind}`);

  const views: QbAiStudioItem[] = items.map((item) => {
    const board = boardName(item.board);
    const year = item.year ? formatYear(item.year, locale) : null;
    return {
      id: item.id,
      no: item.no,
      noText: n(item.no),
      page: item.page,
      type: item.type,
      typeLabel: tm(`types.${item.type}`),
      text: item.text,
      options: item.options,
      answer: item.answer,
      explanation: item.explanation,
      aiSolution: item.aiSolution,
      topicId: item.topicId,
      board: item.board,
      year: item.year,
      difficulty: item.difficulty,
      source: board && year ? `[${board} ${year}]` : null,
      checks: item.checks.map((check) => ({ ok: check.ok, text: checkText(check) })),
      flags: item.checks.map(flagText).filter((flag): flag is string => Boolean(flag)),
      similar: item.similar
        ? {
            text: item.similar.text,
            meta: [
              boardName(item.similar.board) && item.similar.year
                ? tl("boardYear", { board: boardName(item.similar.board) ?? "", year: formatYear(item.similar.year, locale) })
                : null,
              tl(`status.${item.similar.status}`),
            ]
              .filter(Boolean)
              .join(" · "),
            score: formatPercent(Math.round(item.similar.score * 100), locale),
          }
        : null,
      doubt: qbBatchDoubt(item),
    };
  });

  const thisYear = currentYear();
  const years = Array.from({ length: thisYear - 2009 }, (_, index) => thisYear - index).map((value) => ({ value, label: formatYear(value, locale) }));
  const total = job.pageTo - job.pageFrom + 1;
  const nibir = {
    ...rich.nibir,
    ...(qbAiSettings.showVoice ? {} : { voice: undefined }),
  };

  return (
    <>
      {job.status === "reading" && <QbAiPoll every={4000} />}
      <QbAiStudio
        jobId={job.id}
        items={views}
        pageFrom={job.pageFrom}
        pageTo={job.pageTo}
        imagesSource={job.source !== "pdf"}
        canSendToEditor={user.role !== "editor"}
        direct={savesDirectly(user)}
        readingNote={job.status === "reading" ? ts("stillReading", { total: n(total), done: n(job.pagesDone) }) : null}
        catalog={catalog}
        initialPlace={initialPlace}
        draft={draft ?? null}
        placeLabels={{ class: tk("class"), subject: tk("subject"), chapter: tk("chapter") }}
        boards={QB_BOARDS.map((board) => ({ id: board.id, name: board.name }))}
        years={years}
        difficulties={QB_DIFFICULTIES.map((value) => ({ value, label: tl(`difficulty.${value}`) }))}
        settings={{
          showChecks: qbAiSettings.showChecks,
          showInfo: qbAiSettings.showQuestionInfo,
          showPins: qbAiSettings.showNibirTasks,
          okRowsFirst: qbAiSettings.okRowsFirst,
        }}
        hrefs={{ more: routes.qbAiImport, questions: savesDirectly(user) ? routes.qbQuestions : `${routes.qbQuestions}?by=${user.id}&status=pending` }}
        labels={t.raw("studio") as QbAiStudioText}
        figure={{ ...(t.raw("figure") as Omit<QbAiFigureLabels, "send">), send: tw("nibir.send") }}
        nibir={nibir}
        rich={rich}
        letters={letters}
        digits={digits}
        fallback={tw("fig.button")}
        heading={<Heading sub={ts("sub", { file: title, n: n(items.length) })} />}
        steps={<Steps current={2} digits={digits} />}
      />
    </>
  );
}
