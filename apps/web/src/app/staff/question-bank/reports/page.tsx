import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { getLocale, getTranslations } from "next-intl/server";
import { CheckIcon, CircleCheckIcon, ClockIcon, FlagIcon, Undo2Icon } from "lucide-react";
import { focusRing } from "@/components/common/buttons";
import { EmptyState } from "@/components/common/empty-state";
import { QbRow, QbRows } from "@/components/question-bank/qb-rows";
import { QbReportItem, type QbReportItemLabels } from "@/components/qb-reports/qb-report-item";
import { QbReportOwner } from "@/components/qb-reports/qb-report-owner";
import { QbReportTable } from "@/components/qb-reports/qb-report-table";
import { QbChangeView } from "@/components/qb-review/qb-change-view";
import { QbReviewSubject } from "@/components/qb-review/qb-review-subject";
import { getQbRichLabels } from "@/components/qb-write/qb-rich-labels";
import { QbRichView } from "@/components/qb-write/qb-rich-view";
import { qbReportSettings, routes } from "@/config/site";
import { defaultLocale, isLocale } from "@/i18n/config";
import { formatNumber } from "@/lib/format";
import { getMockQbReports, mockQbReportOwners } from "@/lib/mock-data/question-bank-reports";
import { getMockQbCatalogForStaff, qbSubjectAllowed, requireStaff, savesDirectly } from "@/lib/mock-data/staff";
import { qbPlainText } from "@/lib/qb-diff";
import { daysFromToday } from "@/lib/schedule-format";
import type { QbReportedQuestion, StaffRole } from "@/lib/types";
import { cn } from "@/lib/utils";

export const instant = false; // কে login করা তা API থেকে জানা পর্যন্ত page অপেক্ষা করে (D-142)

// Q-05 শিক্ষার্থীদের বলা ভুল প্রশ্ন (spec §৭, wireframe Q05-Reports/Fix/No-Error)।
// - ভাগ URL-এ (`?view=open|mine|done`, `?subject=`), server-এ ছাঁকা; প্রথম HTML-এই ঠিক তালিকা।
// - "ঠিক করা বাকি" আর "আমার দায়িত্বে"-তে বেশি শিক্ষার্থী জানিয়েছে এমন প্রশ্ন আগে, প্রথম সারি খোলা (wireframe)।
// - সারি জায়গায় খোলে (D-251); কাজ (ঠিক করা, ভুল নেই, নিবিড়) `QbReportItem`-এ (client)।
// - "ঠিক হয়েছে"-তে কী হলো (আগে-পরে বা "কেন ভুল নেই"), কাজের বোতাম নেই।
// দেখার অংশ (এখনকার উত্তর, শিক্ষার্থীদের কথা) এখানে server-এ বানিয়ে ReactNode হিসেবে পাঠানো।
export async function generateMetadata() {
  const t = await getTranslations("QbReports");
  const tq = await getTranslations("QuestionBank");
  return { title: `${t("title")} | ${tq("title")} | Academic Classes` };
}

export default function QbReportsPage({ searchParams }: PageProps<"/staff/question-bank/reports">) {
  return (
    <Suspense>
      <QbReportsContent searchParams={searchParams} />
    </Suspense>
  );
}

const VIEWS = ["open", "mine", "done"] as const;
type View = (typeof VIEWS)[number];

async function QbReportsContent({ searchParams }: { searchParams: PageProps<"/staff/question-bank/reports">["searchParams"] }) {
  const user = await requireStaff("reports");
  await connection();
  const rawLocale = await getLocale();
  const locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const t = await getTranslations("QbReports");
  const trv = await getTranslations("QbReview");
  const tr = (code: string) => trv(`return.reasons.${code}`);
  const tm = await getTranslations("QbDashboard.mine");
  const troles = await getTranslations("Staff.roles");
  const s = qbReportSettings;
  const params = await searchParams;
  const rawView = typeof params.view === "string" ? params.view : "";
  const view: View = (VIEWS as readonly string[]).includes(rawView) ? (rawView as View) : "open";
  const subject = typeof params.subject === "string" ? params.subject : "";
  const [catalog, everything] = await Promise.all([getMockQbCatalogForStaff(), getMockQbReports()]);
  // Teacher শুধু নিজের course-এর বিষয়ের ভুল দেখেন (client, 21 Dec)
  const all = everything.filter((item) => qbSubjectAllowed(user, item.subjectId));
  const n = (value: number) => formatNumber(value, locale);
  const digits = Array.from({ length: 10 }, (_, digit) => formatNumber(digit, locale)).join("");
  const rich = await getQbRichLabels(digits);
  const letters = [tm("opt.0"), tm("opt.1"), tm("opt.2"), tm("opt.3")];
  const direct = savesDirectly(user);

  const open = all.filter((item) => !item.resolution);
  const mine = open.filter((item) => item.owner.id === user.id);
  const done = all.filter((item) => item.resolution);
  const byView = view === "open" ? open : view === "mine" ? mine : done;
  const list = (subject ? byView.filter((item) => item.subjectId === subject) : byView).sort((a, b) =>
    view === "done" ? (b.resolution?.at ?? "").localeCompare(a.resolution?.at ?? "") : b.reports.length - a.reports.length
  );

  const href = (next: { view?: View; subject?: string }) => {
    const query = new URLSearchParams();
    const v = next.view ?? view;
    const sub = next.subject ?? subject;
    if (v !== "open") query.set("view", v);
    if (sub) query.set("subject", sub);
    const text = query.toString();
    return text ? `${routes.qbReports}?${text}` : routes.qbReports;
  };
  const subjectIds = new Set(all.map((item) => item.subjectId));
  const subjectOptions = [
    { value: "", label: t("allSubjects"), href: href({ subject: "" }) },
    ...catalog.subjects.filter((item) => subjectIds.has(item.id)).map((item) => ({ value: item.id, label: item.name, href: href({ subject: item.id }) })),
  ];
  const viewChips: { key: View; label: string }[] = [
    { key: "open", label: t("views.open", { n: n(open.length) }) },
    { key: "mine", label: t("views.mine", { n: n(mine.length) }) },
    { key: "done", label: t("views.done") },
  ];

  const subjectName = (id: string) => catalog.subjects.find((item) => item.id === id)?.name ?? "";
  const when = (iso: string) => {
    const days = -daysFromToday(iso);
    return days <= 0 ? t("today") : days === 1 ? t("yesterday") : t("daysAgo", { n: n(days) });
  };
  const who = (person: { name: string; role: StaffRole }) => t("by", { name: person.name, role: troles(person.role) });
  const answerName = (item: QbReportedQuestion) => (item.type === "mcq" ? t("explanation") : t("answer"));

  const current = (item: QbReportedQuestion) => (
    <section aria-labelledby={`rp-${item.id}-current`} className="flex flex-col gap-2">
      <h3 id={`rp-${item.id}-current`} className="text-sm font-semibold text-muted-foreground">
        {t("current")}
      </h3>
      {item.type === "mcq" && item.options.length > 0 && (
        <ul className="grid grid-cols-1 gap-2 md:grid-cols-2" aria-label={t("options")}>
          {item.options.map((option, index) => {
            const correct = item.answer === index;
            return (
              <li key={index} className={cn("flex min-h-11 items-center gap-2.5 rounded-[10px] border px-3 py-2 text-[15px]", correct && "border-success bg-success/8")}>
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
        {item.type === "mcq" && <b className="mb-1 block text-sm text-muted-foreground">{t("explanation")}</b>}
        <QbRichView html={item.explanation} fallback={rich.figure.button} />
      </div>
    </section>
  );

  const reports = (item: QbReportedQuestion, editable: boolean) => {
    const owners = mockQbReportOwners(item.addedBy);
    return (
      <section aria-labelledby={`rp-${item.id}-reports`} className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <h3 id={`rp-${item.id}-reports`} className="text-lg font-bold">
            {t("reports.title")}
          </h3>
          <span className="hidden flex-1 sm:block" />
          {editable ? (
            <QbReportOwner
              id={item.id}
              label={t("owner.label")}
              value={item.owner.id}
              options={owners.map((person) => ({
                value: person.id,
                label: person.id === item.addedBy.id ? t("owner.added", { name: person.name, role: troles(person.role) }) : t("owner.option", { name: person.name, role: troles(person.role) }),
              }))}
              labels={{ saved: t("owner.saved"), failed: t("done.failed"), permission: t("done.permission") }}
            />
          ) : (
            <p className="text-sm">
              <span className="font-semibold">{t("owner.label")}: </span>
              {who(item.owner)}
            </p>
          )}
        </div>
        <QbReportTable
          label={t("reports.title")}
          first={s.reportsShownFirst}
          details={s.showReporterDetails}
          rows={item.reports.map((entry) => ({
            id: entry.id,
            studentId: entry.studentId,
            kind: t(`reports.kinds.${entry.kind}`),
            note: entry.note || t("reports.noNote"),
            when: when(entry.at),
          }))}
          labels={{
            studentId: t("reports.studentId"),
            kind: t("reports.kind"),
            note: t("reports.note"),
            at: t("reports.at"),
            more: t("reports.more", { n: n(Math.max(0, item.reports.length - s.reportsShownFirst)) }),
            less: t("reports.less"),
          }}
        />
      </section>
    );
  };

  const resolutionView = (item: QbReportedQuestion) => {
    const r = item.resolution!;
    if (r.kind === "noError") {
      return (
        <>
          {current(item)}
          <div className="rounded-[10px] border border-success/40 bg-success/8 px-3.5 py-3 text-[15px]">
            <p className="text-[13px] text-muted-foreground">{t("resolved.noErrorBy", { name: r.by.name, role: troles(r.by.role), when: when(r.at) })}</p>
            <p className="mt-1.5">
              <b>{t("resolved.reason")}: </b>
              {r.note}
            </p>
          </div>
        </>
      );
    }
    return (
      <>
        <QbChangeView
          type={item.type}
          before={r.before}
          after={item}
          changed={r.changed}
          letters={letters}
          labels={{
            note: r.awaitingApproval ? `${t("resolved.changeNote")} ${t("resolved.awaitingNote")}` : t("resolved.changeNote"),
            now: t("resolved.before"),
            next: t("resolved.after"),
            removed: trv("change.removed"),
            added: trv("change.added"),
            explanation: answerName(item),
            correct: t("correct"),
          }}
        />
        <p className="text-[13px] text-muted-foreground">
          {t("resolved.fixedBy", { name: r.by.name, role: troles(r.by.role), when: when(r.at) })} · {r.notified ? t("resolved.notified") : t("resolved.notNotified")}
        </p>
      </>
    );
  };

  const itemLabels = (item: QbReportedQuestion): QbReportItemLabels => ({
    noError: t("actions.noError"),
    nibir: t("actions.nibir"),
    fix: t("actions.fix"),
    why: {
      label: t("noError.label"),
      placeholder: t("noError.placeholder"),
      hint: t("noError.hint", { n: n(item.reports.length) }),
      missing: t("noError.missing"),
      cancel: t("noError.cancel"),
      send: t("noError.send"),
      sending: t("noError.sending"),
    },
    edit: {
      question: t("fix.question"),
      options: t("fix.options"),
      optionName: t.raw("fix.optionName") as string,
      correct: t.raw("fix.correct") as string,
      explanation: answerName(item),
      changed: t("fix.changed"),
      changesNote: t("fix.changesNote"),
      before: t("fix.before"),
      after: t("fix.after"),
      removed: trv("change.removed"),
      added: trv("change.added"),
      correctChip: t("correct"),
      notify: t("fix.notify", { n: n(item.reports.length) }),
      approvalNote: t("fix.approvalNote"),
      cancel: t("fix.cancel"),
      save: t("fix.save"),
      saving: t("fix.saving"),
    },
    letters,
    done: {
      fixed: direct ? t("done.fixed") : t("done.fixedReview"),
      noError: t("done.noError"),
      failed: t("done.failed"),
      missing: t("done.missing"),
      unchanged: t("done.unchanged"),
      permission: t("done.permission"),
    },
    rich,
  });

  const chip = "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold";
  const aside = (item: QbReportedQuestion) => {
    const r = item.resolution;
    if (r) {
      return (
        <span className="flex flex-wrap items-center gap-1.5">
          {r.kind === "fixed" ? (
            <span className={cn(chip, "bg-success text-success-foreground")}>
              <CheckIcon aria-hidden="true" className="size-3.5" />
              {t("resolved.fixed")}
            </span>
          ) : (
            <span className={cn(chip, "bg-muted text-foreground")}>
              <CircleCheckIcon aria-hidden="true" className="size-3.5" />
              {t("resolved.noError")}
            </span>
          )}
          {r.kind === "fixed" && r.awaitingApproval && (
            <span className={cn(chip, "bg-primary/10 text-primary")}>
              <ClockIcon aria-hidden="true" className="size-3.5" />
              {t("resolved.awaiting")}
            </span>
          )}
          <span className="text-[13px]">{when(r.at)}</span>
        </span>
      );
    }
    // Q-04 থেকে ফেরত: কারণ সারিতেই, যাতে আবার ঠিক করার সময় জানা থাকে
    const back = item.returned;
    if (!s.showReportCount && !s.showOwner && !back) return undefined;
    return (
      <span className="flex flex-col gap-1">
        {(s.showReportCount || s.showOwner) && (
          <span className="flex flex-wrap items-center gap-x-4 gap-y-0.5">
            {s.showReportCount && <span className="font-semibold text-foreground">{t("count", { n: n(item.reports.length) })}</span>}
            {s.showOwner && <span>{who(item.owner)}</span>}
          </span>
        )}
        {back && (
          <span className="flex flex-wrap items-center gap-1.5">
            <span className={cn(chip, "bg-destructive/10 text-destructive")}>
              <Undo2Icon aria-hidden="true" className="size-3.5" />
              {t("returned.chip")}
            </span>
            <span className="text-[13px] text-foreground">
              {t("returned.reason", {
                name: back.by.name,
                reason: [back.why.map((code) => tr(code)).join(", "), back.note].filter(Boolean).join(": "),
              })}
            </span>
          </span>
        )}
      </span>
    );
  };

  const emptyText = subject && byView.length > 0 ? t("empty.subject") : t(`empty.${view}`);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
        <div className="min-w-0 flex-[1_1_320px]">
          <h1 className="text-[22px] font-bold lg:text-[30px]">{t("title")}</h1>
          <p className="mt-1 text-muted-foreground">{t("sub")}</p>
        </div>
        <nav aria-label={t("viewLabel")}>
          <ul className="flex flex-wrap gap-2">
            {viewChips.map((item) => {
              const on = item.key === view;
              return (
                <li key={item.key}>
                  <Link
                    href={href({ view: item.key })}
                    scroll={false}
                    aria-current={on ? "page" : undefined}
                    className={cn(
                      "inline-flex min-h-11 items-center rounded-full border px-4 text-[15px] font-semibold whitespace-nowrap transition-colors motion-reduce:transition-none",
                      on ? "border-foreground bg-foreground text-background" : "bg-card hover:border-primary",
                      focusRing
                    )}
                  >
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        {s.showSubjectFilter && subjectOptions.length > 2 && <QbReviewSubject label={t("subject")} value={subject} options={subjectOptions} />}
      </div>

      {list.length === 0 ? (
        <EmptyState icon={<FlagIcon aria-hidden="true" />}>{emptyText}</EmptyState>
      ) : (
        <QbRows key={`${view}-${subject}`} label={t("title")} defaultOpen={view === "done" ? undefined : list[0].id}>
          {list.map((item) => (
            <QbRow
              key={item.id}
              id={item.id}
              title={qbPlainText(item.text)}
              meta={[subjectName(item.subjectId), s.showType ? tm(`types.${item.type}`) : null].filter(Boolean).join(" · ")}
              aside={aside(item)}
            >
              {item.resolution ? (
                <>
                  {resolutionView(item)}
                  {reports(item, false)}
                </>
              ) : (
                <QbReportItem
                  id={item.id}
                  type={item.type}
                  content={{ text: item.text, options: item.options, answer: item.answer, explanation: item.explanation, parts: item.parts }}
                  current={current(item)}
                  reports={reports(item, true)}
                  direct={direct}
                  showNibir={s.showNibir}
                  labels={itemLabels(item)}
                />
              )}
            </QbRow>
          ))}
        </QbRows>
      )}
    </div>
  );
}
