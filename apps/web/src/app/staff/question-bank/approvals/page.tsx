import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { getLocale, getTranslations } from "next-intl/server";
import { CheckIcon, ChevronRightIcon, InboxIcon, LayersIcon } from "lucide-react";
import { focusRing } from "@/components/common/buttons";
import { cardHover } from "@/components/common/card";
import { EmptyState } from "@/components/common/empty-state";
import { QbRow, QbRows } from "@/components/question-bank/qb-rows";
import { QbChangeView } from "@/components/qb-review/qb-change-view";
import { QbReviewItem, type QbReviewItemLabels } from "@/components/qb-review/qb-review-item";
import { QbReviewSubject } from "@/components/qb-review/qb-review-subject";
import { getQbRichLabels } from "@/components/qb-write/qb-rich-labels";
import { QbRichView } from "@/components/qb-write/qb-rich-view";
import { qbReviewSettings, routes } from "@/config/site";
import { defaultLocale, isLocale } from "@/i18n/config";
import { formatNumber, formatYear } from "@/lib/format";
import { getMockQbCatalog } from "@/lib/mock-data/question-bank";
import { QB_BOARDS } from "@/lib/mock-data/question-bank-list";
import { QB_RETURN_REASONS, getMockQbReviewQueue } from "@/lib/mock-data/question-bank-review";
import { requireStaff } from "@/lib/mock-data/staff";
import { qbPlainText } from "@/lib/qb-diff";
import { daysFromToday } from "@/lib/schedule-format";
import type { QbReviewQuestion } from "@/lib/types";
import { cn } from "@/lib/utils";

export const instant = false; // কে login করা তা API থেকে জানা পর্যন্ত page অপেক্ষা করে (D-142)

// Q-04 অনুমোদন (spec §৬, wireframe Q04-List/Review/Changed/Return/Nibir)।
// - তালিকা: AI ব্যাচ আগে (এক সারি, ব্যাচের পাতায় যায়), তারপর আলাদা প্রশ্ন, যেটা বেশি দিন অপেক্ষায় সেটা আগে।
// - ছাঁকা URL-এ (`?view=all|single|batch`, `?subject=`), server-এ; তাই প্রথম HTML-এই ঠিক তালিকা।
// - সারি জায়গায় খোলে (D-251); খোলা সারির কাজ `QbReviewItem`-এ (client)।
// দেখার অংশ (অপশন, ব্যাখ্যা, আগে-পরে, তথ্য) এখানে server-এ বানিয়ে ReactNode হিসেবে পাঠানো।
export async function generateMetadata() {
  const t = await getTranslations("QuestionBank");
  return { title: `${t("nav.approvals")} | ${t("title")} | Academic Classes` };
}

export default function QbApprovalsPage({ searchParams }: PageProps<"/staff/question-bank/approvals">) {
  return (
    <Suspense>
      <QbApprovalsContent searchParams={searchParams} />
    </Suspense>
  );
}

const VIEWS = ["all", "single", "batch"] as const;
type View = (typeof VIEWS)[number];

async function QbApprovalsContent({ searchParams }: { searchParams: PageProps<"/staff/question-bank/approvals">["searchParams"] }) {
  const user = await requireStaff("approve");
  await connection();
  const rawLocale = await getLocale();
  const locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const t = await getTranslations("QbReview");
  const tm = await getTranslations("QbDashboard.mine");
  const tl = await getTranslations("QbList");
  const troles = await getTranslations("Staff.roles");
  const s = qbReviewSettings;
  const params = await searchParams;
  const rawView = typeof params.view === "string" ? params.view : "";
  const view: View = (VIEWS as readonly string[]).includes(rawView) ? (rawView as View) : "all";
  const subject = typeof params.subject === "string" ? params.subject : "";
  const [catalog, queue] = await Promise.all([getMockQbCatalog(), getMockQbReviewQueue(user)]);
  const n = (value: number) => formatNumber(value, locale);
  const digits = Array.from({ length: 10 }, (_, digit) => formatNumber(digit, locale)).join("");
  const rich = await getQbRichLabels(digits);
  const letters = [tm("opt.0"), tm("opt.1"), tm("opt.2"), tm("opt.3")];

  const batchItems = queue.batches.reduce((sum, batch) => sum + batch.items.length, 0);
  const total = queue.questions.length + batchItems;
  const bySubject = <T extends { subjectId: string }>(list: T[]) => (subject ? list.filter((item) => item.subjectId === subject) : list);
  const questions = view === "batch" ? [] : bySubject(queue.questions);
  const batches = view === "single" ? [] : bySubject(queue.batches);

  const href = (next: { view?: View; subject?: string }) => {
    const query = new URLSearchParams();
    const v = next.view ?? view;
    const sub = next.subject ?? subject;
    if (v !== "all") query.set("view", v);
    if (sub) query.set("subject", sub);
    const text = query.toString();
    return text ? `${routes.qbApprovals}?${text}` : routes.qbApprovals;
  };
  const subjectIds = new Set([...queue.questions, ...queue.batches].map((item) => item.subjectId));
  const subjectOptions = [
    { value: "", label: t("allSubjects"), href: href({ subject: "" }) },
    ...catalog.subjects.filter((item) => subjectIds.has(item.id)).map((item) => ({ value: item.id, label: item.name, href: href({ subject: item.id }) })),
  ];

  const where = (item: { subjectId: string; chapterId: string; topicId?: string }) => {
    const sub = catalog.subjects.find((entry) => entry.id === item.subjectId);
    const chapter = sub?.chapters.find((entry) => entry.id === item.chapterId);
    const topic = chapter?.topics.find((entry) => entry.id === item.topicId);
    return { subject: sub?.name ?? "", chapter: chapter?.name ?? "", chapterShort: (chapter?.name ?? "").replace(/^[০-৯0-9]+\.\s*/, ""), topic: topic?.name ?? "" };
  };
  const when = (iso: string) => {
    const days = -daysFromToday(iso);
    return days <= 0 ? t("today") : days === 1 ? t("yesterday") : t("daysAgo", { n: n(days) });
  };
  const boardYear = (board: string | null, year: number | null) => {
    const name = QB_BOARDS.find((item) => item.id === board)?.name;
    return name && year ? `${name}, ${formatYear(year, locale)}` : t("notBoard");
  };
  const explanationName = (question: QbReviewQuestion) => (question.type === "mcq" ? t("explanation") : t("answer"));

  const viewChips: { key: View; label: string }[] = [
    { key: "all", label: t("views.all", { n: n(total) }) },
    { key: "single", label: t("views.single", { n: n(queue.questions.length) }) },
    { key: "batch", label: t("views.batch", { n: n(queue.batches.length) }) },
  ];

  const itemLabels = (question: QbReviewQuestion): QbReviewItemLabels => {
    const role = troles(question.sentBy.role);
    return {
      nibir: t("actions.nibir"),
      edit: t("actions.edit"),
      returnTo: t("actions.return", { role }),
      approve: t("actions.approve"),
      approving: t("actions.approving"),
      cancelEdit: t("actions.cancelEdit"),
      approveEdited: t("actions.approveEdited"),
      question: t("edit.question"),
      options: t("edit.options"),
      optionName: t.raw("edit.optionName") as string,
      correct: t.raw("edit.correct") as string,
      explanation: explanationName(question),
      letters,
      ret: {
        title: t("return.title", { role }),
        reasonsLabel: t("return.reasonsLabel"),
        reasons: QB_RETURN_REASONS.map((key) => ({ key, label: t(`return.reasons.${key}`) })),
        note: t("return.note"),
        placeholder: t("return.placeholder"),
        hint: t("return.hint", { name: question.sentBy.name, role }),
        cancel: t("return.cancel"),
        send: t("return.send"),
        noteMissing: t("return.noteMissing"),
      },
      done: {
        approved: t("done.approved"),
        returned: t("done.returned"),
        failed: t("done.failed"),
        missing: t("done.missing"),
        permission: t("done.permission"),
        pendingNibir: t("done.pendingNibir"),
      },
      rich,
    };
  };

  const questionView = (question: QbReviewQuestion) => {
    if (question.before) {
      return (
        <QbChangeView
          type={question.type}
          before={question.before}
          after={question}
          changed={question.before.changed}
          letters={letters}
          labels={{
            note: t("change.note"),
            now: t("change.now"),
            next: t("change.next"),
            removed: t("change.removed"),
            added: t("change.added"),
            explanation: explanationName(question),
            correct: t("correct"),
          }}
        />
      );
    }
    return (
      <>
        {question.type === "mcq" && question.options.length > 0 && (
          <ul className="grid grid-cols-1 gap-2 md:grid-cols-2" aria-label={t("options")}>
            {question.options.map((option, index) => {
              const correct = question.answer === index;
              return (
                <li
                  key={index}
                  className={cn("flex min-h-11 items-center gap-2.5 rounded-[10px] border px-3 py-2 text-[15px]", correct && "border-success bg-success/8")}
                >
                  <b className="w-4 shrink-0">{letters[index]}</b>
                  <QbRichView html={option} fallback={rich.figure.button} inline className="min-w-0 flex-1" />
                  {correct && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-success px-2.5 py-0.5 text-xs font-semibold text-success-foreground">
                      <CheckIcon aria-hidden="true" className="size-3.5" />
                      {t("correct")}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        <div className="rounded-[10px] bg-muted/60 px-3.5 py-3 text-[15px]">
          <b className="mb-1 block text-sm text-muted-foreground">{explanationName(question)}</b>
          <QbRichView html={question.explanation} fallback={rich.figure.button} />
        </div>
      </>
    );
  };

  const questionInfo = (question: QbReviewQuestion) => {
    const place = where(question);
    const by = t("by", { name: question.sentBy.name, role: troles(question.sentBy.role) });
    const changedFields = question.before?.changed.map((field) =>
      field === "explanation" ? explanationName(question) : t(`change.fields.${field}`)
    );
    const rows: [string, string][] = [
      ...(question.before && s.showChangeDetails
        ? [
            [t("change.what"), changedFields?.join(", ") ?? ""] as [string, string],
            [t("change.who"), `${by} · ${when(question.sentAt)}`] as [string, string],
          ]
        : []),
      ...(s.showInfo
        ? [
            [t("info.subject"), place.subject] as [string, string],
            [t("info.chapterTopic"), [place.chapter, place.topic].filter(Boolean).join(", ")] as [string, string],
            [t("info.boardYear"), boardYear(question.board, question.year)] as [string, string],
            [t("info.difficulty"), tl(`difficulty.${question.difficulty}`)] as [string, string],
            ...(question.before ? [] : [[t("info.sentBy"), by] as [string, string]]),
          ]
        : []),
    ];
    if (rows.length === 0) return null;
    return (
      <dl className="grid grid-cols-1 gap-x-6 gap-y-2.5 rounded-[10px] border px-3.5 py-3 text-[15px] sm:grid-cols-2">
        {rows.map(([term, value]) => (
          <div key={term} className="min-w-0">
            <dt className="text-[13px] font-semibold text-muted-foreground">{term}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    );
  };

  const empty = questions.length === 0 && batches.length === 0;

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="text-[22px] font-bold lg:text-[30px]">{t("title")}</h1>
        <p className="mt-1 text-muted-foreground">
          {total === 0
            ? t("summaryNone")
            : t("summary", { total: n(total), single: n(queue.questions.length), batches: n(queue.batches.length), batchItems: n(batchItems) })}
        </p>
      </div>

      {total > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <nav aria-label={t("viewLabel")}>
            <ul className="flex flex-wrap gap-2">
              {viewChips.map((chip) => {
                const on = chip.key === view;
                return (
                  <li key={chip.key}>
                    <Link
                      href={href({ view: chip.key })}
                      scroll={false}
                      aria-current={on ? "page" : undefined}
                      className={cn(
                        "inline-flex min-h-11 items-center rounded-full border px-4 text-[15px] font-semibold transition-colors motion-reduce:transition-none",
                        on ? "border-foreground bg-foreground text-background" : "bg-card hover:border-primary",
                        focusRing
                      )}
                    >
                      {chip.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
          {s.showSubjectFilter && subjectOptions.length > 2 && <QbReviewSubject label={t("subject")} value={subject} options={subjectOptions} />}
        </div>
      )}

      {empty ? (
        <EmptyState icon={<InboxIcon aria-hidden="true" />}>{total === 0 ? t("summaryNone") : t("empty")}</EmptyState>
      ) : (
        <QbRows label={t("listLabel")}>
          {batches.map((batch) => {
            const place = where(batch);
            return (
              <li key={batch.id}>
                <Link
                  href={`${routes.qbApprovalBatch}?id=${batch.id}`}
                  className={cn(
                    "flex min-h-[58px] flex-wrap items-center gap-x-3 gap-y-1 rounded-[10px] border bg-card px-4 py-2.5",
                    cardHover,
                    focusRing
                  )}
                >
                  <LayersIcon aria-hidden="true" className="size-5 shrink-0 text-primary" />
                  <span className="min-w-0 flex-[1_1_260px]">
                    <span className="block font-semibold">{[place.subject, place.chapterShort].filter(Boolean).join(", ")}</span>
                    <span className="block text-[13px] text-muted-foreground">{t("batchRow", { count: n(batch.items.length) })}</span>
                  </span>
                  <span className="flex flex-[0_1_260px] flex-wrap items-center gap-1.5 text-[13px] text-muted-foreground">
                    <span className="inline-flex items-center rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-semibold text-primary">{t("batchChip")}</span>
                    {s.showSentBy && (
                      <span>
                        {t("by", { name: batch.sentBy.name, role: troles(batch.sentBy.role) })} · {when(batch.sentAt)}
                      </span>
                    )}
                  </span>
                  <ChevronRightIcon aria-hidden="true" className="ml-auto size-5 shrink-0 text-muted-foreground" />
                  <span className="sr-only">{t("batchOpen")}</span>
                </Link>
              </li>
            );
          })}
          {questions.map((question) => {
            const place = where(question);
            return (
              <QbRow
                key={question.id}
                id={question.id}
                title={qbPlainText(question.text)}
                meta={[place.subject, place.chapterShort, question.before ? t("changed") : null].filter(Boolean).join(" · ")}
                aside={
                  <span className="flex flex-wrap items-center gap-1.5">
                    {s.showType && (
                      <span className="inline-flex items-center rounded-full bg-muted px-2.5 py-0.5 text-xs font-semibold text-foreground">
                        {tm(`types.${question.type}`)}
                      </span>
                    )}
                    {s.showSentBy && (
                      <span className="text-[13px] text-muted-foreground">
                        {t("by", { name: question.sentBy.name, role: troles(question.sentBy.role) })} · {when(question.sentAt)}
                      </span>
                    )}
                  </span>
                }
              >
                <QbReviewItem
                  id={question.id}
                  type={question.type}
                  content={{ text: question.text, options: question.options, answer: question.answer, explanation: question.explanation, parts: question.parts }}
                  view={questionView(question)}
                  info={questionInfo(question)}
                  showReasons={s.showReturnReasons}
                  labels={itemLabels(question)}
                />
              </QbRow>
            );
          })}
        </QbRows>
      )}
    </div>
  );
}
