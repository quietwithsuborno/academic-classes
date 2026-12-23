import { Suspense } from "react";
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { ChevronLeftIcon, ChevronRightIcon, ListOrderedIcon, PencilLineIcon, ScanTextIcon, SearchXIcon } from "lucide-react";
import { disabledButton, filledButton, outlineButton } from "@/components/common/buttons";
import { EmptyState } from "@/components/common/empty-state";
import { QbBankRows } from "@/components/qb-questions/qb-bank-rows";
import { QbBulkBar, type QbTopicTree } from "@/components/qb-questions/qb-bulk-bar";
import { QbFilterBar } from "@/components/qb-questions/qb-filter-bar";
import { routes } from "@/config/site";
import { defaultLocale, isLocale } from "@/i18n/config";
import { formatNumber, formatYear } from "@/lib/format";
import { QB_BOARDS, QB_CONTRIBUTORS, canDeleteQbQuestion, canEditQbQuestion, canOrderQbTopic, getMockQbBankPage, getMockQbYears } from "@/lib/mock-data/question-bank-list";
import { hasQbPermission, requireStaff, getMockQbCatalogForStaff } from "@/lib/mock-data/staff";
import { QB_DIFFICULTIES, QB_NOT_BOARD, QB_SORTS, QB_STATUSES, QB_TYPES, countQbFilters, parseQbFilters, qbFiltersToQuery } from "@/lib/qb-filters";

export const instant = false; // কে login করা তা API থেকে জানা পর্যন্ত page অপেক্ষা করে (D-142)

// Q-02 সব প্রশ্ন (spec §৪, wireframe Q02-List/Q02-Empty), ধাপ Q2-1: তালিকা, filter (URL-এ), সাজানো, পাতা ভাগ, খালি অবস্থা।
// টপিক বাছলে "ক্রম বদলান" (Q2-5) → `routes.qbOrder`।
// URL পড়া অংশ Suspense-এর ভেতরে (cacheComponents)। ছাঁকা server-এ, তাই প্রথম HTML-এই সঠিক তালিকা।
export async function generateMetadata() {
  const t = await getTranslations("QuestionBank");
  return { title: `${t("nav.questions")} | ${t("title")} | Academic Classes` };
}

export default function QbQuestionsPage({ searchParams }: PageProps<"/staff/question-bank/questions">) {
  return (
    <Suspense>
      <QbQuestionsContent searchParams={searchParams} />
    </Suspense>
  );
}

async function QbQuestionsContent({ searchParams }: { searchParams: PageProps<"/staff/question-bank/questions">["searchParams"] }) {
  const user = await requireStaff();
  const rawLocale = await getLocale();
  const locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const t = await getTranslations("QbList");
  const tq = await getTranslations("QuestionBank");
  const tm = await getTranslations("QbDashboard.mine");
  const troles = await getTranslations("Staff.roles");
  const filters = parseQbFilters(await searchParams);
  const [catalog, data] = await Promise.all([getMockQbCatalogForStaff(), getMockQbBankPage(filters, user.subjectIds)]);
  const canAdd = hasQbPermission(user, "addQuestion");
  const canAi = hasQbPermission(user, "aiImport");
  // ক্রম বদলানো টপিক ধরে (Q2-5): টপিক বাছা থাকলে আর অন্তত দুটো প্রশ্ন থাকলে
  const canOrder = canOrderQbTopic(user) && filters.topic !== "" && data.total > 1;
  const n = (value: number) => formatNumber(value, locale);

  const options = {
    classes: catalog.classes.map((item) => ({ value: item.id, label: item.name })),
    subjects: catalog.subjects.map((item) => ({ value: item.id, label: item.name, classId: item.classId })),
    chapters: catalog.subjects.flatMap((subject) =>
      subject.chapters.map((item) => ({ value: item.id, label: item.name, subjectId: subject.id }))
    ),
    topics: catalog.subjects.flatMap((subject) =>
      subject.chapters.flatMap((chapter) => chapter.topics.map((item) => ({ value: item.id, label: item.name, chapterId: chapter.id })))
    ),
    boards: [...QB_BOARDS.map((item) => ({ value: item.id, label: item.name })), { value: QB_NOT_BOARD, label: t("notBoard") }],
    years: getMockQbYears().map((year) => ({ value: String(year), label: formatYear(year, locale) })),
    difficulties: QB_DIFFICULTIES.map((item) => ({ value: item, label: t(`difficulty.${item}`) })),
    types: QB_TYPES.map((item) => ({ value: item, label: tm(`types.${item}`) })),
    statuses: QB_STATUSES.map((item) => ({ value: item, label: t(`status.${item}`) })),
    people: QB_CONTRIBUTORS.map((item) => ({ value: item.id, label: `${item.name}, ${troles(item.role)}` })),
    sorts: QB_SORTS.map((item) => ({ value: item, label: t(`sort.${item}`) })),
  };
  const active = countQbFilters(filters);
  const topicTree: QbTopicTree = Object.fromEntries(
    catalog.subjects.map((subject) => [
      subject.id,
      { name: subject.name, chapters: subject.chapters.map(({ id, name, topics }) => ({ id, name, topics })) },
    ])
  );
  const pageHref = (page: number) => `${routes.qbQuestions}${qbFiltersToQuery({ ...filters, page })}`;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center gap-3">
        {/* মোছার পর focus এখানে আসে (যে সারি থেকে মোছা, সেটা আর নেই) */}
        <h1 data-qb-focus-after tabIndex={-1} className="text-[22px] font-bold outline-none lg:text-[30px]">
          {tq("nav.questions")}
        </h1>
        <span className="flex-1" />
        {/* দুটো button একসাথে ভাঙে: ছোট screen-এ শিরোনামের নিচে এক সারিতে */}
        <div className="flex flex-wrap gap-2">
          {canOrder && (
            <Link href={`${routes.qbOrder}?topic=${filters.topic}`} className={outlineButton}>
              <ListOrderedIcon aria-hidden="true" className="size-[18px]" />
              {t("order.button")}
            </Link>
          )}
          {canAdd && (
            <Link href={routes.qbWrite} className={outlineButton}>
              <PencilLineIcon aria-hidden="true" className="size-[18px]" />
              {tq("nav.write")}
            </Link>
          )}
          {canAi && (
            <Link href={routes.qbAiImport} className={filledButton}>
              <ScanTextIcon aria-hidden="true" className="size-[18px]" />
              {tq("nav.aiImport")}
            </Link>
          )}
        </div>
      </div>

      <QbFilterBar
        filters={filters}
        options={options}
        summary={data.total > 0 ? t("summary", { from: n(data.from), to: n(data.to), total: data.total, totalText: n(data.total) }) : t("summaryNone")}
        labels={{
          search: t("search"),
          clear: t("clear"),
          all: t("all"),
          toggle: t("toggle"),
          toggleCount: t("toggleCount", { count: active, countText: n(active) }),
          sort: t("sortLabel"),
          loading: t("loading"),
          fields: {
            class: tm("class"),
            subject: tm("subject"),
            chapter: tm("chapter"),
            topic: tm("topic"),
            board: t("fields.board"),
            year: t("fields.year"),
            difficulty: t("fields.difficulty"),
            type: t("fields.type"),
            status: t("fields.status"),
            by: t("fields.by"),
          },
        }}
      />

      {data.items.length === 0 ? (
        <EmptyState
          icon={<SearchXIcon aria-hidden="true" />}
          title={t("empty.title")}
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Link href={routes.qbQuestions} className={outlineButton}>
                {t("clear")}
              </Link>
              {canAi && (
                <Link href={routes.qbAiImport} className={filledButton}>
                  <ScanTextIcon aria-hidden="true" className="size-[18px]" />
                  {tq("nav.aiImport")}
                </Link>
              )}
            </div>
          }
        >
          {filters.board || filters.year ? t("empty.boardHint") : t("empty.hint")}
        </EmptyState>
      ) : (
        <>
          <QbBulkBar
            pageItems={data.items.map((question) => ({
              id: question.id,
              subjectId: question.subjectId,
              editable: canEditQbQuestion(user, question),
              deletable: canDeleteQbQuestion(user, question),
              used: question.usedInExams,
            }))}
            canPaper={hasQbPermission(user, "papers")}
            topics={topicTree}
          />
          <QbBankRows items={data.items} catalog={catalog} locale={locale} user={user} />
          {data.pageCount > 1 && (
            <nav aria-label={t("pager")} className="flex items-center justify-end gap-2">
              {data.page > 1 ? (
                <Link href={pageHref(data.page - 1)} scroll={false} className={outlineButton}>
                  <ChevronLeftIcon aria-hidden="true" className="size-[18px]" />
                  {t("prev")}
                </Link>
              ) : (
                <span aria-disabled="true" className={disabledButton}>
                  <ChevronLeftIcon aria-hidden="true" className="size-[18px]" />
                  {t("prev")}
                </span>
              )}
              <span className="px-2 text-sm text-muted-foreground">
                {t("pageOf", { page: n(data.page), count: n(data.pageCount) })}
              </span>
              {data.page < data.pageCount ? (
                <Link href={pageHref(data.page + 1)} scroll={false} className={outlineButton}>
                  {t("next")}
                  <ChevronRightIcon aria-hidden="true" className="size-[18px]" />
                </Link>
              ) : (
                <span aria-disabled="true" className={disabledButton}>
                  {t("next")}
                  <ChevronRightIcon aria-hidden="true" className="size-[18px]" />
                </span>
              )}
            </nav>
          )}
        </>
      )}
    </div>
  );
}
