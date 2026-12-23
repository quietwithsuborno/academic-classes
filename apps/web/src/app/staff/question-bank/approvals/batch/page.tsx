import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { getLocale, getTranslations } from "next-intl/server";
import { ArrowLeftIcon, SearchXIcon } from "lucide-react";
import { focusRing, outlineButton } from "@/components/common/buttons";
import { EmptyState } from "@/components/common/empty-state";
import { QbBatchReview, type QbBatchItemView } from "@/components/qb-review/qb-batch-review";
import { qbReviewSettings, routes } from "@/config/site";
import { defaultLocale, isLocale } from "@/i18n/config";
import { formatNumber, formatPercent, formatYear } from "@/lib/format";
import { getMockQbCatalog } from "@/lib/mock-data/question-bank";
import { QB_BOARDS } from "@/lib/mock-data/question-bank-list";
import { getMockQbReviewBatch, qbBatchDoubt } from "@/lib/mock-data/question-bank-review";
import { requireStaff } from "@/lib/mock-data/staff";
import { daysFromToday } from "@/lib/schedule-format";
import type { QbBatchCheck } from "@/lib/types";
import { cn } from "@/lib/utils";

export const instant = false; // কে login করা তা API থেকে জানা পর্যন্ত page অপেক্ষা করে (D-142)

// Q-04 AI ব্যাচ (spec §৬, wireframe Q04-Batch): `?id=` দিয়ে কোন ব্যাচ। লেখা সব এখানে বানানো, কাজ `QbBatchReview`-এ।
// AI যেগুলো নিয়ে নিশ্চিত না (কোনো মিলানো ঠিক না) সেগুলো "দেখতে হবে"-তে আগে।
export async function generateMetadata() {
  const t = await getTranslations("QuestionBank");
  return { title: `${t("nav.approvals")} | ${t("title")} | Academic Classes` };
}

export default function QbApprovalBatchPage({ searchParams }: PageProps<"/staff/question-bank/approvals/batch">) {
  return (
    <Suspense>
      <QbApprovalBatchContent searchParams={searchParams} />
    </Suspense>
  );
}

async function QbApprovalBatchContent({ searchParams }: { searchParams: PageProps<"/staff/question-bank/approvals/batch">["searchParams"] }) {
  const user = await requireStaff("approve");
  await connection();
  const rawLocale = await getLocale();
  const locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const t = await getTranslations("QbReview");
  const tb = await getTranslations("QbReview.batch");
  const tm = await getTranslations("QbDashboard.mine");
  const tl = await getTranslations("QbList");
  const troles = await getTranslations("Staff.roles");
  const tw = await getTranslations("QbWrite");
  const s = qbReviewSettings;
  const params = await searchParams;
  const id = typeof params.id === "string" ? params.id : "";
  const [catalog, batch] = await Promise.all([getMockQbCatalog(), getMockQbReviewBatch(user, id)]);
  const n = (value: number) => formatNumber(value, locale);
  const back = (
    <Link href={routes.qbApprovals} className={cn("inline-flex min-h-11 items-center gap-1.5 self-start font-semibold text-primary hover:underline", focusRing)}>
      <ArrowLeftIcon aria-hidden="true" className="size-[18px]" />
      {tb("back")}
    </Link>
  );

  if (!batch) {
    return (
      <div className="flex flex-col gap-4">
        {back}
        <EmptyState
          icon={<SearchXIcon aria-hidden="true" />}
          action={
            <Link href={routes.qbApprovals} className={outlineButton}>
              {tb("back")}
            </Link>
          }
        >
          {tb("notFound")}
        </EmptyState>
      </div>
    );
  }

  const className = catalog.classes.find((item) => item.id === batch.classId)?.name ?? "";
  const subject = catalog.subjects.find((item) => item.id === batch.subjectId);
  const chapter = subject?.chapters.find((item) => item.id === batch.chapterId);
  const letters = [tm("opt.0"), tm("opt.1"), tm("opt.2"), tm("opt.3")];
  const days = -daysFromToday(batch.sentAt);
  const sentWhen = days <= 0 ? t("today") : days === 1 ? t("yesterday") : t("daysAgo", { n: n(days) });
  const boardName = (board: string | null) => QB_BOARDS.find((item) => item.id === board)?.name ?? null;
  const notOnPage = tb("notOnPage");

  const checkText = (check: QbBatchCheck) =>
    check.kind === "answerMismatch" || check.kind === "blurry"
      ? tb(`checks.${check.kind}`, { option: letters[check.option] })
      : tb(`checks.${check.kind}`);
  const flagText = (check: QbBatchCheck) =>
    check.kind === "blurry" ? tb("flags.blurry", { option: letters[check.option] }) : check.ok ? null : tb(`flags.${check.kind}`);

  const items: QbBatchItemView[] = batch.items.map((item) => {
    const board = boardName(item.board);
    const year = item.year ? formatYear(item.year, locale) : null;
    const topic = chapter?.topics.find((entry) => entry.id === item.topicId)?.name ?? "";
    return {
      id: item.id,
      no: item.no,
      noText: n(item.no),
      page: item.page,
      typeLabel: tm(`types.${item.type}`),
      text: item.text,
      options: item.options,
      answer: item.answer,
      explanation: item.explanation,
      aiSolution: item.aiSolution,
      info: s.showBatchInfo
        ? [
            [tb("topic"), topic],
            [tb("board"), board ?? notOnPage],
            [tb("year"), year ?? notOnPage],
            [tb("difficulty"), tl(`difficulty.${item.difficulty}`)],
          ]
        : [],
      meta: [tm(`types.${item.type}`), board && year ? tl("boardYear", { board, year }) : null].filter(Boolean).join(" · "),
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
  // দেখতে হবে আগে, তারপর বইয়ের ক্রমে
  items.sort((a, b) => Number(b.doubt) - Number(a.doubt) || a.no - b.no);
  const doubtCount = items.filter((item) => item.doubt).length;
  const range = { from: n(batch.pageFrom), to: n(batch.pageTo) };

  return (
    <div className="flex flex-col gap-4">
      {back}
      <div>
        <h1 className="text-[22px] font-bold lg:text-[30px]">{tb("title", { file: batch.fileName, ...range })}</h1>
        <p className="mt-1 text-muted-foreground">
          {tb("sub", { name: batch.sentBy.name, role: troles(batch.sentBy.role), when: sentWhen })}
        </p>
      </div>
      <QbBatchReview
        key={items.map((item) => item.id).join(",")}
        batchId={batch.id}
        items={items}
        pageFrom={batch.pageFrom}
        pageTo={batch.pageTo}
        showChecks={s.showBatchChecks}
        labels={{
          returnBatch: tb("returnBatch"),
          approveN: tb.raw("approveN") as string,
          approving: tb("approving"),
          groupsLabel: tb("groupsLabel"),
          groups: [
            { key: "doubt", count: tb("count", { n: n(doubtCount) }), label: tb("doubt"), hint: tb("doubtHint") },
            { key: "ok", count: tb("count", { n: n(items.length - doubtCount) }), label: tb("ok"), hint: tb("okHint") },
            { key: "all", count: tb("count", { n: n(items.length) }), label: tb("all"), hint: tb("allHint", range) },
          ],
          same: tb("same"),
          sameRows: [
            [tb("class"), className],
            [tb("subject"), subject?.name ?? ""],
            [tb("chapter"), chapter?.name ?? ""],
          ],
          source: tb("source"),
          page: tb.raw("page") as string,
          prev: tb("prev"),
          next: tb("next"),
          chapterHeading: chapter?.name ?? "",
          answerLine: tb.raw("answerLine") as string,
          listHint: tb("listHint"),
          question: tb.raw("question") as string,
          approveBox: tb("approveBox"),
          approveBoxLabel: tb.raw("approveBoxLabel") as string,
          showOnPage: tb("showOnPage"),
          correct: t("correct"),
          solution: tb("solution"),
          aiSolution: tb("aiSolution"),
          fromBook: tb("fromBook"),
          checksTitle: tb("checksTitle"),
          similar: tb.raw("similar") as string,
          similarIn: tb.raw("similarIn") as string,
          compare: tb("compare"),
          hideCompare: tb("hideCompare"),
          thisOne: tb("thisOne"),
          bankOne: tb("bankOne"),
          drop: tb("drop"),
          keepAnyway: tb("keepAnyway"),
          dropped: tb("dropped"),
          undoDrop: tb("undoDrop"),
          returnTitle: tb("returnTitle"),
          returnPlaceholder: tb("returnPlaceholder"),
          returnHint: tb("returnHint", { name: batch.sentBy.name, role: troles(batch.sentBy.role) }),
          cancel: tb("cancel"),
          send: tb("send"),
          done: tb.raw("done") as string,
          doneReturn: tb("doneReturn"),
          nothing: tb("nothing"),
          failed: t("done.failed"),
          letters,
          digits: Array.from({ length: 10 }, (_, digit) => formatNumber(digit, locale)).join(""),
          figure: tw("fig.button"),
        }}
      />
    </div>
  );
}
