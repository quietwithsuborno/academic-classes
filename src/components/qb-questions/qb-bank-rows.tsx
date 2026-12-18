import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { CheckIcon, CopyPlusIcon, InfoIcon, PencilIcon } from "lucide-react";
import { outlineButton } from "@/components/common/buttons";
import { QbRow, QbRows } from "@/components/question-bank/qb-rows";
import { qbListSettings, routes } from "@/config/site";
import type { Locale } from "@/i18n/config";
import { formatNumber, formatYear } from "@/lib/format";
import { QB_BOARDS, canDeleteQbQuestion, canEditQbQuestion } from "@/lib/mock-data/question-bank-list";
import { hasQbPermission } from "@/lib/mock-data/staff";
import { formatFullDate } from "@/lib/schedule-format";
import type { QbBankQuestion, QbCatalog, QbStatus, StaffUser } from "@/lib/types";
import { cn } from "@/lib/utils";
import { QbDeleteButton } from "./qb-delete";
import { QbPickBox } from "./qb-pick-box";

// Q-02-এর সারি (wireframe Q02-List/Detail): মাথায় প্রশ্ন, "টপিক · বোর্ড সাল", ধরন, কঠিনতা, কে যোগ করেছেন, অবস্থা।
// চাপলে জায়গায় খোলে (QB-3-এর `QbRows`)। খোলা অংশে অপশন (সঠিকটা চিহ্নিত), সৃজনশীলের অংশ, ব্যাখ্যা/উত্তর,
// তথ্যের তালিকা (Q2-2), বোতাম "বদলান" / "এর মতো আরেকটি প্রশ্ন লিখুন" / "মুছুন" (Q2-4, dialog সহ), আর D-245-এর নোট।
// বোতাম দুটো আপাতত "হাতে লিখুন" route-এ `?edit=` / `?copy=` (editor Q-03-এ)।

const STATUS_STYLE: Record<QbStatus, string> = {
  approved: "bg-success/12 text-success",
  pending: "bg-secondary text-primary",
  draft: "bg-muted text-muted-foreground",
  returned: "border border-primary/50 text-primary",
  reported: "bg-destructive/10 text-destructive",
};
const chip = "inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold whitespace-nowrap";

export async function QbBankRows({
  items,
  catalog,
  locale,
  user,
}: {
  items: QbBankQuestion[];
  catalog: QbCatalog;
  locale: Locale;
  user: StaffUser;
}) {
  const t = await getTranslations("QbList");
  const tm = await getTranslations("QbDashboard.mine");
  const troles = await getTranslations("Staff.roles");
  const s = qbListSettings;
  const optionLabels = [tm("opt.0"), tm("opt.1"), tm("opt.2"), tm("opt.3")];

  const place = (question: QbBankQuestion) => {
    const subject = catalog.subjects.find((item) => item.id === question.subjectId);
    const chapter = subject?.chapters.find((item) => item.id === question.chapterId);
    const topic = chapter?.topics.find((item) => item.id === question.topicId);
    return { className: catalog.classes.find((item) => item.id === question.classId)?.name ?? "", subject, chapter, topic };
  };
  const topicName = (question: QbBankQuestion) => {
    const { chapter, topic } = place(question);
    return topic?.name ?? chapter?.name ?? "";
  };
  const canWrite = hasQbPermission(user, "addQuestion");
  // D-245: Editor বা Teacher অনুমোদিত প্রশ্ন বদলালে আবার অনুমোদন লাগে
  const needsReapproval = user.role === "editor" || user.role === "teacher";
  const boardText = (question: QbBankQuestion) => {
    const board = QB_BOARDS.find((item) => item.id === question.board);
    return board && question.year ? t("boardYear", { board: board.name, year: formatYear(question.year, locale) }) : t("notBoard");
  };

  return (
    <QbRows label={t("listLabel")}>
      {items.map((question) => {
        const meta = [topicName(question), s.showBoardYear ? boardText(question) : null].filter(Boolean).join(" · ");
        const where = place(question);
        const board = QB_BOARDS.find((item) => item.id === question.board);
        const details: [string, string][] = [
          [t("detail.class"), where.className],
          [t("detail.subject"), where.subject?.name ?? ""],
          [t("detail.chapterTopic"), [where.chapter?.name, where.topic?.name].filter(Boolean).join(", ")],
          ...(s.showBoardYear
            ? [[t("detail.boardYear"), board && question.year ? `${board.name}, ${formatYear(question.year, locale)}` : t("notBoard")] as [string, string]]
            : []),
          ...(s.showAddedBy
            ? [
                [
                  t("detail.addedBy"),
                  t("detail.personDate", {
                    name: question.addedBy.name,
                    role: troles(question.addedBy.role),
                    date: formatFullDate(question.addedAt, locale),
                  }),
                ] as [string, string],
              ]
            : []),
          ...(s.showSource ? [[t("detail.source"), t(`source.${question.source}`)] as [string, string]] : []),
          ...(s.showApprovedBy && question.approvedBy && question.approvedAt
            ? [
                [
                  t("detail.approvedBy"),
                  t("detail.personDate", {
                    name: question.approvedBy.name,
                    role: troles(question.approvedBy.role),
                    date: formatFullDate(question.approvedAt, locale),
                  }),
                ] as [string, string],
              ]
            : []),
          ...(s.showUsage
            ? [
                [
                  t("detail.used"),
                  question.usedInExams > 0
                    ? t("detail.usedCount", { count: question.usedInExams, countText: formatNumber(question.usedInExams, locale) })
                    : t("detail.notUsed"),
                ] as [string, string],
              ]
            : []),
        ];
        const editable = canEditQbQuestion(user, question);
        const deletable = canDeleteQbQuestion(user, question);
        const approved = question.status === "approved" || question.status === "reported";
        return (
          <QbRow
            key={question.id}
            id={question.id}
            leading={
              <QbPickBox
                id={question.id}
                info={{ subjectId: question.subjectId, editable, deletable, used: question.usedInExams }}
                label={t("bulk.pickOne")}
              />
            }
            title={question.text}
            meta={meta}
            aside={
              <span className="flex flex-wrap items-center gap-1.5">
                {s.showType && <span className={cn(chip, "bg-muted text-foreground")}>{tm(`types.${question.type}`)}</span>}
                {s.showDifficulty && <span className={cn(chip, "border text-muted-foreground")}>{t(`difficulty.${question.difficulty}`)}</span>}
                {s.showAddedBy && (
                  <span className="text-[13px] text-muted-foreground">
                    {t("by", { name: question.addedBy.name, role: troles(question.addedBy.role) })}
                  </span>
                )}
                {s.showStatus && <span className={cn(chip, STATUS_STYLE[question.status])}>{t(`status.${question.status}`)}</span>}
              </span>
            }
          >
            {question.type === "mcq" && question.options.length > 0 && (
              <ul className="grid grid-cols-1 gap-2 md:grid-cols-2" aria-label={t("options")}>
                {question.options.map((option, index) => {
                  const correct = question.answer === index;
                  return (
                    <li
                      key={index}
                      className={cn(
                        "flex min-h-11 items-center gap-2.5 rounded-[10px] border px-3 py-2 text-[15px]",
                        correct && "border-success bg-success/8"
                      )}
                    >
                      <b className="w-4 shrink-0">{optionLabels[index]}</b>
                      <span className="min-w-0 flex-1">{option}</span>
                      {correct && (
                        <span className={cn(chip, "gap-1 bg-success text-success-foreground")}>
                          <CheckIcon aria-hidden="true" className="size-3.5" />
                          {t("correct")}
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
            {question.type === "cq" && question.parts.length > 0 && (
              <ol className="flex flex-col gap-1.5 text-[15px]">
                {question.parts.map((part, index) => (
                  <li key={index} className="flex gap-2.5">
                    <b className="w-4 shrink-0">{optionLabels[index]}</b>
                    {part}
                  </li>
                ))}
              </ol>
            )}
            {question.explanation && (
              <div className="rounded-[10px] bg-muted/60 px-3.5 py-3 text-[15px]">
                <b className="mb-1 block text-sm text-muted-foreground">{question.type === "mcq" ? tm("explanation") : tm("answer")}</b>
                {question.explanation}
              </div>
            )}
            <dl className="grid grid-cols-1 gap-x-6 gap-y-2.5 rounded-[10px] border px-3.5 py-3 text-[15px] sm:grid-cols-2">
              {details.map(([term, value]) => (
                <div key={term} className="min-w-0">
                  <dt className="text-[13px] font-semibold text-muted-foreground">{term}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
            {(editable || canWrite || deletable) && (
              <div className="flex flex-wrap gap-2">
                {editable && (
                  <Link href={`${routes.qbWrite}?edit=${question.id}`} className={outlineButton}>
                    <PencilIcon aria-hidden="true" className="size-[18px]" />
                    {t("edit")}
                  </Link>
                )}
                {canWrite && (
                  <Link href={`${routes.qbWrite}?copy=${question.id}`} className={outlineButton}>
                    <CopyPlusIcon aria-hidden="true" className="size-[18px]" />
                    {t("copy")}
                  </Link>
                )}
                {deletable && <QbDeleteButton id={question.id} question={question.text} used={question.usedInExams} label={t("delete.button")} />}
              </div>
            )}
            {editable && approved && needsReapproval && (
              <p className="flex gap-2 text-sm text-muted-foreground">
                <InfoIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
                {t("reapprovalNote")}
              </p>
            )}
          </QbRow>
        );
      })}
    </QbRows>
  );
}
