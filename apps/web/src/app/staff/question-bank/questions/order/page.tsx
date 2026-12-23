import { Suspense } from "react";
import { getLocale, getTranslations } from "next-intl/server";
import { QbOrderBoard } from "@/components/qb-questions/qb-order-board";
import { qbListSettings } from "@/config/site";
import { defaultLocale, isLocale } from "@/i18n/config";
import { formatNumber } from "@/lib/format";
import { getMockQbCatalog } from "@/lib/mock-data/question-bank";
import { getMockQbTopicQuestions } from "@/lib/mock-data/question-bank-list";
import { requireStaff } from "@/lib/mock-data/staff";

export const instant = false; // কে login করা তা API থেকে জানা পর্যন্ত page অপেক্ষা করে (D-142)

// Q-02 টপিকের ভেতরে প্রশ্নের ক্রম (Q2-5, spec §৪, wireframe Q02-Order)। "সব প্রশ্ন"-এ টপিক বাছলে "ক্রম বদলান" দিয়ে আসা।
// শুধু অনুমোদনের permission (Super Admin-সহ): ক্রম পুরো টপিকের, শিক্ষার্থীর অনুশীলনে সরাসরি দেখায় (canOrderQbTopic)।
export async function generateMetadata() {
  const t = await getTranslations("QbList.order");
  const tq = await getTranslations("QuestionBank");
  return { title: `${t("metaTitle")} | ${tq("title")} | Academic Classes` };
}

export default function QbOrderPage({ searchParams }: PageProps<"/staff/question-bank/questions/order">) {
  return (
    <Suspense>
      <QbOrderContent searchParams={searchParams} />
    </Suspense>
  );
}

async function QbOrderContent({ searchParams }: { searchParams: PageProps<"/staff/question-bank/questions/order">["searchParams"] }) {
  await requireStaff("approve");
  const rawLocale = await getLocale();
  const locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const t = await getTranslations("QbList");
  const tm = await getTranslations("QbDashboard.mine");
  const catalog = await getMockQbCatalog();
  const raw = (await searchParams).topic;
  const wanted = typeof raw === "string" ? raw : null;

  // টপিক খোঁজা (ভুল id হলে টপিক বাছার অবস্থা)
  let place: [string, string, string] | null = null;
  let topicName = "";
  for (const subject of catalog.subjects) {
    for (const chapter of subject.chapters) {
      const topic = chapter.topics.find((item) => item.id === wanted);
      if (topic) {
        place = [subject.classId, subject.id, chapter.id];
        topicName = topic.name;
      }
    }
  }
  const topicId = place ? wanted : null;
  const questions = topicId ? await getMockQbTopicQuestions(topicId) : [];
  const s = qbListSettings;
  const n = (value: number) => formatNumber(value, locale);

  return (
    <QbOrderBoard
      key={topicId ?? "none"}
      topicId={topicId}
      place={place}
      options={{
        classes: catalog.classes.map((item) => ({ value: item.id, label: item.name })),
        subjects: catalog.subjects.map((item) => ({ value: item.id, label: item.name, parent: item.classId })),
        chapters: catalog.subjects.flatMap((subject) =>
          subject.chapters.map((item) => ({ value: item.id, label: item.name, parent: subject.id }))
        ),
        topics: catalog.subjects.flatMap((subject) =>
          subject.chapters.flatMap((chapter) => chapter.topics.map((item) => ({ value: item.id, label: item.name, parent: chapter.id })))
        ),
      }}
      items={questions.map((question) => ({
        id: question.id,
        text: question.text,
        type: s.showType ? tm(`types.${question.type}`) : "",
        difficulty: s.showDifficulty ? t(`difficulty.${question.difficulty}`) : "",
      }))}
      numbers={questions.map((_, index) => n(index + 1))}
      labels={{
        title: t("order.title"),
        summary: t("order.summary", { topic: topicName, count: questions.length, countText: n(questions.length) }),
        moving: t.raw("order.moving") as string,
        unsaved: t("order.unsaved"),
        cancel: t("order.cancel"),
        save: t("order.save"),
        saving: t("order.saving"),
        saved: t("order.saved"),
        note: t("order.note"),
        noteSmall: t("order.noteSmall"),
        listLabel: t("order.listLabel", { topic: topicName }),
        handle: t.raw("order.handle") as string,
        hint: t("order.hint"),
        movedTo: t.raw("order.movedTo") as string,
        pickTopic: t("order.pickTopic"),
        choose: t("order.choose"),
        fields: { class: tm("class"), subject: tm("subject"), chapter: tm("chapter"), topic: tm("topic") },
        errors: { invalid: t("order.errors.invalid"), permission: t("order.errors.permission"), changed: t("order.errors.changed") },
      }}
    />
  );
}
