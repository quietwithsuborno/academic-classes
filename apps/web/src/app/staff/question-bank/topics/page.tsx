import { Suspense } from "react";
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { focusRing } from "@/components/common/buttons";
import { QbTopicBoard, QbTopicPicker, type QbChapterView, type QbTopicView } from "@/components/qb-topics/qb-topic-board";
import type { QbTopicTargetGroup } from "@/components/qb-topics/qb-topic-remove";
import type { QbTopicText } from "@/components/qb-topics/qb-topic-text";
import { QbTypeBoard, type QbTypeView } from "@/components/qb-topics/qb-type-board";
import { qbTopicSettings, routes } from "@/config/site";
import { defaultLocale, isLocale } from "@/i18n/config";
import { formatNumber } from "@/lib/format";
import { getMockQbCatalog, getMockQbTypeRows } from "@/lib/mock-data/question-bank-catalog";
import { getMockQbBank } from "@/lib/mock-data/question-bank-list";
import { requireStaff } from "@/lib/mock-data/staff";
import { cn } from "@/lib/utils";

export const instant = false; // কে login করা তা API থেকে জানা পর্যন্ত page অপেক্ষা করে (D-142)

// Q-08 অধ্যায়, টপিক ও প্রশ্নের ধরন (spec §১০, wireframe Q08-Topics/Delete/Delete-Forever/Types)। শুধু `topics`
// permission (শুরুতে Super Admin)। দুই ভাগ URL-এ: অধ্যায় ও টপিক (`?class=&subject=&chapter=`) আর প্রশ্নের ধরন
// (`?view=types`)। ভাগের tab wireframe-এ নেই — ধরনে যাওয়ার পথ (client-কে দেখাতে হবে, D-259)।
// নিচে pb-20: শেষ সারির "মুছুন" ভাসমান নিবিড় বোতামের নিচে ঢাকা না পড়ে।
// প্রশ্নের সংখ্যা bank থেকে গোনা (Q-02-এর একই mock), তাই টপিক মুছলে/সরালে "সব প্রশ্ন"-এও বদলায়।
export async function generateMetadata({ searchParams }: PageProps<"/staff/question-bank/topics">) {
  const t = await getTranslations("QbTopics");
  const tq = await getTranslations("QuestionBank");
  const types = (await searchParams).view === "types";
  return { title: `${types ? t("typesTitle") : t("title")} | ${tq("title")} | Academic Classes` };
}

export default function QbTopicsPage({ searchParams }: PageProps<"/staff/question-bank/topics">) {
  return (
    <Suspense>
      <QbTopicsContent searchParams={searchParams} />
    </Suspense>
  );
}

async function QbTopicsContent({ searchParams }: { searchParams: PageProps<"/staff/question-bank/topics">["searchParams"] }) {
  await requireStaff("topics");
  const rawLocale = await getLocale();
  const locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const root = await getTranslations();
  const t = await getTranslations("QbTopics");
  const text = root.raw("QbTopics") as QbTopicText;
  const params = await searchParams;
  const pick = (key: string) => (typeof params[key] === "string" ? (params[key] as string) : "");
  const view = pick("view") === "types" ? "types" : "topics";
  const n = (value: number) => formatNumber(value, locale);
  const s = qbTopicSettings;
  const bank = await getMockQbBank();

  const tabs = (
    <nav aria-label={t("tabsLabel")} className="flex flex-wrap gap-2">
      {(["topics", "types"] as const).map((key) => (
        <Link
          key={key}
          href={key === "types" ? `${routes.qbTopics}?view=types` : routes.qbTopics}
          aria-current={view === key ? "page" : undefined}
          className={cn(
            "inline-flex min-h-11 items-center rounded-full bg-card px-4 text-[15px] font-semibold shadow-(--clay-shadow-soft) hover:text-primary aria-[current=page]:bg-primary aria-[current=page]:text-primary-foreground aria-[current=page]:shadow-(--clay-shadow-fill)",
            focusRing
          )}
        >
          {key === "types" ? t("typesTitle") : t("title")}
        </Link>
      ))}
    </nav>
  );

  if (view === "types") {
    const tm = await getTranslations("QbDashboard.mine");
    const counts = new Map<string, number>();
    // নিজের বানানো ধরনে লেখা প্রশ্ন সেই ধরনে গোনা (তার `type` "short" হলেও)
    for (const question of bank) {
      const key = question.customType?.id ?? question.type;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    const rows: QbTypeView[] = (await getMockQbTypeRows()).map((row) => {
      const count = counts.get(row.id) ?? 0;
      return {
        id: row.id,
        name: row.name ?? tm(`types.${row.id}`),
        template: row.template ?? t(`types.templates.${row.id}`),
        custom: row.custom,
        enabled: row.enabled,
        count,
        countText: t("countText", { n: n(count) }),
      };
    });
    return (
      <div className="flex flex-col gap-5 pb-20">
        {tabs}
        <QbTypeBoard
          key={rows.map((row) => `${row.id}=${row.enabled}=${row.count}`).join("|")}
          heading={
            <div className="min-w-0">
              <h1 data-qb-focus-after tabIndex={-1} className="text-[22px] font-bold outline-none lg:text-[30px]">
                {t("typesTitle")}
              </h1>
              <p className="mt-1 text-[15px] text-muted-foreground">{t("typesSub")}</p>
            </div>
          }
          rows={rows}
          showTemplates={s.showTemplates}
          text={text}
        />
      </div>
    );
  }

  // শ্রেণি → বিষয় → অধ্যায়: URL-এ না থাকলে (বা ভুল হলে) প্রথমটা
  const catalog = await getMockQbCatalog();
  const classId = catalog.classes.some((item) => item.id === pick("class")) ? pick("class") : (catalog.subjects[0]?.classId ?? catalog.classes[0]?.id ?? "");
  const subjects = catalog.subjects.filter((item) => item.classId === classId);
  const subject = subjects.find((item) => item.id === pick("subject")) ?? subjects[0] ?? null;
  const chapter = subject?.chapters.find((item) => item.id === pick("chapter")) ?? subject?.chapters[0] ?? null;

  const byTopic = new Map<string, { count: number; used: number }>();
  for (const question of bank) {
    if (!question.topicId) continue;
    const entry = byTopic.get(question.topicId) ?? { count: 0, used: 0 };
    entry.count += 1;
    if (question.usedInExams > 0) entry.used += 1;
    byTopic.set(question.topicId, entry);
  }
  const split = (name: string) => {
    const match = /^([০-৯0-9]+)\.\s*(.*)$/.exec(name);
    return match ? { number: match[1], title: match[2] } : { number: "", title: name };
  };
  const href = (chapterId: string) => `${routes.qbTopics}?${new URLSearchParams({ class: classId, subject: subject?.id ?? "", chapter: chapterId }).toString()}`;

  const chapters: QbChapterView[] = (subject?.chapters ?? []).map((item) => {
    const questions = item.topics.reduce((sum, topic) => sum + (byTopic.get(topic.id)?.count ?? 0), 0);
    return {
      id: item.id,
      ...split(item.name),
      meta: s.showCounts
        ? t("chapterMeta", { topics: n(item.topics.length), questions: n(questions) })
        : t("chapterMetaShort", { topics: n(item.topics.length) }),
      href: href(item.id),
      current: item.id === chapter?.id,
    };
  });
  const topics: QbTopicView[] = (chapter?.topics ?? []).map((topic) => {
    const entry = byTopic.get(topic.id) ?? { count: 0, used: 0 };
    return { id: topic.id, name: topic.name, count: entry.count, countText: t("countText", { n: n(entry.count) }), used: entry.used, usedText: n(entry.used) };
  });
  const targets: QbTopicTargetGroup[] = (subject?.chapters ?? []).map((item) => ({ chapterId: item.id, label: item.name, topics: item.topics }));
  const chapterQuestions = topics.reduce((sum, topic) => sum + topic.count, 0);

  return (
    <div className="flex flex-col gap-5 pb-20">
      {tabs}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 data-qb-focus-after tabIndex={-1} className="text-[22px] font-bold outline-none lg:text-[30px]">
            {t("title")}
          </h1>
          <p className="mt-1 text-[15px] text-muted-foreground">{t("sub")}</p>
        </div>
        <QbTopicPicker
          classes={catalog.classes}
          subjects={subjects.map((item) => ({ id: item.id, name: item.name }))}
          classId={classId}
          subjectId={subject?.id ?? ""}
          hrefBase={routes.qbTopics}
          text={text}
        />
      </div>
      <QbTopicBoard
        hasSubjects={subject !== null}
        subjectId={subject?.id ?? ""}
        chapters={chapters}
        chapter={
          chapter
            ? {
                id: chapter.id,
                label: chapter.name,
                count: chapterQuestions,
                countText: t("countText", { n: n(chapterQuestions) }),
                topicCount: n(chapter.topics.length),
                used: topics.reduce((sum, topic) => sum + topic.used, 0),
                usedText: n(topics.reduce((sum, topic) => sum + topic.used, 0)),
              }
            : null
        }
        topics={topics}
        targets={targets}
        showCounts={s.showCounts}
        showUsed={s.showUsedInExams}
        text={text}
      />
    </div>
  );
}
