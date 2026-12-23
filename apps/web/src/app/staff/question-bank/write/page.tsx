import { Suspense } from "react";
import { connection } from "next/server";
import { getLocale, getTranslations } from "next-intl/server";
import { getQbRichLabels } from "@/components/qb-write/qb-rich-labels";
import { QbWriteFormView } from "@/components/qb-write/qb-write-form";
import { qbWriteSettings } from "@/config/site";
import { defaultLocale, isLocale } from "@/i18n/config";
import { formatNumber, formatYear } from "@/lib/format";
import { getMockQbEnabledCustomTypes, getMockQbEnabledTypes } from "@/lib/mock-data/question-bank-catalog";
import { QB_BOARDS } from "@/lib/mock-data/question-bank-list";
import { getMockQbWriteSource } from "@/lib/mock-data/question-bank-write";
import { requireStaff, savesDirectly, getMockQbCatalogForStaff } from "@/lib/mock-data/staff";
import { QB_DIFFICULTIES } from "@/lib/qb-filters";
import { QB_MAIN_TYPES, QB_MORE_TYPES } from "@/lib/qb-write";
import { currentYear } from "@/lib/schedule-format";
import type { QbQuestionType } from "@/lib/types";

export const instant = false; // কে login করা তা API থেকে জানা পর্যন্ত page অপেক্ষা করে (D-142)

// Q-03 হাতে লিখুন (spec §৫, wireframe Q03-*)। নতুন প্রশ্ন, বা Q-02 থেকে `?edit=` (বদলান) / `?copy=` (এর মতো আরেকটি)।
// URL পড়া অংশ Suspense-এর ভেতরে (cacheComponents)। লেখা সব server-এ বানিয়ে form-এ পাঠানো।
export async function generateMetadata() {
  const t = await getTranslations("QuestionBank");
  return { title: `${t("nav.write")} | ${t("title")} | Academic Classes` };
}

export default function QbWritePage({ searchParams }: PageProps<"/staff/question-bank/write">) {
  return (
    <Suspense>
      <QbWriteContent searchParams={searchParams} />
    </Suspense>
  );
}

const ALL_TYPES: QbQuestionType[] = [...QB_MAIN_TYPES, ...QB_MORE_TYPES];

async function QbWriteContent({ searchParams }: { searchParams: PageProps<"/staff/question-bank/write">["searchParams"] }) {
  const user = await requireStaff("addQuestion");
  const rawLocale = await getLocale();
  const locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const t = await getTranslations("QbWrite");
  const tm = await getTranslations("QbDashboard.mine");
  const tl = await getTranslations("QbList");
  const tr = await getTranslations("Staff.roles");
  const params = await searchParams;
  const one = (key: string) => (typeof params[key] === "string" ? (params[key] as string).slice(0, 40) : null);
  const [catalog, source, enabledTypes, customTypes] = await Promise.all([getMockQbCatalogForStaff(), getMockQbWriteSource(user, one("edit"), one("copy")), getMockQbEnabledTypes(), getMockQbEnabledCustomTypes()]);
  // Q-08-এ বন্ধ করা ধরন নতুন প্রশ্নে বাছা যায় না; নতুন প্রশ্নের শুরুর ধরন বন্ধ হলে প্রথম চালু ধরন
  const initial =
    source.mode !== "edit" && !enabledTypes.includes(source.form.type) && enabledTypes[0] ? { ...source.form, type: enabledTypes[0] } : source.form;
  await connection();
  const thisYear = currentYear();
  const s = qbWriteSettings;
  const digits = Array.from({ length: 10 }, (_, digit) => formatNumber(digit, locale)).join("");
  const rich = await getQbRichLabels(digits);

  const editing = source.mode === "edit";
  const recheck =
    editing && (source.status === "approved" || source.status === "reported") && (user.role === "editor" || user.role === "teacher");
  const note =
    source.mode === "copy"
      ? t("copyNote")
      : recheck
        ? tl("reapprovalNote")
        : source.mode === "new" && source.missing
          ? t("notFound")
          : null;

  return (
    <QbWriteFormView
      key={editing ? source.id : source.mode}
      initial={initial}
      editId={editing ? source.id : null}
      options={{
        types: enabledTypes,
        customTypes,
        classes: catalog.classes.map((item) => ({ value: item.id, label: item.name })),
        subjects: catalog.subjects.map((item) => ({ value: item.id, label: item.name, parent: item.classId })),
        chapters: catalog.subjects.flatMap((subject) =>
          subject.chapters.map((item) => ({ value: item.id, label: item.name, parent: subject.id }))
        ),
        topics: catalog.subjects.flatMap((subject) =>
          subject.chapters.flatMap((chapter) => chapter.topics.map((item) => ({ value: item.id, label: item.name, parent: chapter.id })))
        ),
        boards: QB_BOARDS.map((item) => ({ value: item.id, label: item.name })),
        years: Array.from({ length: s.yearsBack + 1 }, (_, index) => thisYear - index).map((year) => ({
          value: String(year),
          label: formatYear(year, locale),
        })),
        difficulties: QB_DIFFICULTIES.map((item) => ({ value: item, label: tl(`difficulty.${item}`) })),
      }}
      labels={{
        title: editing ? t("editTitle") : t("title"),
        hint: s.showHint ? t("hint") : null,
        draftSaved: t.raw("draftSaved") as string,
        note,
        keepDraft: t("keepDraft"),
        submit: savesDirectly(user) ? t("save") : t("submit"),
        saving: t("saving"),
        typesLabel: t("typesLabel"),
        more: t("more"),
        moreNote: t("moreNote"),
        manageTypes: user.role === "superAdmin" ? t("manageTypes") : null,
        types: Object.fromEntries(ALL_TYPES.map((type) => [type, tm(`types.${type}`)])) as Record<QbQuestionType, string>,
        typeHints: s.showTypeHints ? Object.fromEntries(ALL_TYPES.map((type) => [type, t(`typeHints.${type}`)])) : {},
        fields: {
          question: t("question"),
          stem: t("stem"),
          tfStatement: t("tfStatement"),
          options: t("options"),
          letters: t("letters").split(","),
          correct: t.raw("correct") as string,
          optionName: t.raw("optionName") as string,
          statementName: t.raw("statementName") as string,
          addOption: t("addOption"),
          removeOption: t.raw("removeOption") as string,
          statements: t("statements"),
          roman: t("roman").split(","),
          addStatement: t("addStatement"),
          removeStatement: t.raw("removeStatement") as string,
          multiHint: t("multiHint"),
          items: t("items"),
          item: t.raw("item") as string,
          addItem: t("addItem"),
          removeItem: t.raw("removeItem") as string,
          parts: t("parts"),
          partKinds: [0, 1, 2, 3].map((index) => t(`partKinds.${index}`)),
          marks: t("marks"),
          total: t.raw("total") as string,
          addSample: t("addSample"),
          sample: t("sample"),
          removeSample: t("removeSample"),
          steps: t("steps"),
          step: t.raw("step") as string,
          addStep: t("addStep"),
          removeStep: t.raw("removeStep") as string,
          tfAnswer: t("tfAnswer"),
          tfTrue: t("tfTrue"),
          tfFalse: t("tfFalse"),
          explanation: t("explanation"),
          answerField: t("answerField"),
          finalAnswer: t("finalAnswer"),
          tfExplanation: t("tfExplanation"),
          digits,
          rich,
          nibir: {
            ask: t("nibir.ask"),
            askText: t("nibir.askText"),
            reply: t("nibir.reply"),
            solution: t.raw("nibir.solution") as string[],
            suggestion: t("nibir.suggestion"),
            yes: t("nibir.yes"),
            no: t("nibir.no"),
            stepsText: t("nibir.stepsText"),
            steps: t.raw("nibir.steps") as string[],
            aiMark: t("nibir.aiMark"),
          },
        },
        place: t("place"),
        meta: {
          class: tm("class"),
          subject: tm("subject"),
          chapter: tm("chapter"),
          topic: tm("topic"),
          board: tl("fields.board"),
          year: tl("fields.year"),
          difficulty: tl("fields.difficulty"),
        },
        choose: t("choose"),
        notBoard: tl("notBoard"),
        noYear: t("noYear"),
        missingTitle: t("missingTitle"),
        missing: {
          text: t("missing.text"),
          options: t("missing.options"),
          answer: t("missing.answer"),
          explanation: t("missing.explanation"),
          parts: t("missing.parts"),
          statements: t("missing.statements"),
          items: t("missing.items"),
          marks: t("missing.marks"),
          steps: t("missing.steps"),
          class: t("missing.class"),
          subject: t("missing.subject"),
          chapter: t("missing.chapter"),
          topic: t("missing.topic"),
          difficulty: t("missing.difficulty"),
        },
        done: { bank: t("done.bank"), approval: t("done.approval"), reapproval: t("done.reapproval") },
        errors: { invalid: t("errors.invalid"), permission: t("errors.permission") },
        preview: s.showPreview
          ? {
              title: t("preview.title"),
              device: t("preview.device"),
              phone: t("preview.phone"),
              computer: t("preview.computer"),
              question: t.raw("preview.question") as string,
              empty: t("preview.empty"),
              afterAnswer: t("preview.afterAnswer"),
              correct: t.raw("preview.correct") as string,
              noAnswer: t("preview.noAnswer"),
              marks: t.raw("preview.marks") as string,
              sample: t("preview.sample"),
              steps: t("preview.steps"),
              step: t.raw("preview.step") as string,
              finalAnswer: t("preview.finalAnswer"),
              answer: t("preview.answer"),
              aiMark: t("nibir.aiMark"),
              tfTrue: t("tfTrue"),
              tfFalse: t("tfFalse"),
              letters: t("letters").split(","),
              roman: t("roman").split(","),
              digits,
              figure: t("fig.button"),
            }
          : null,
        similar: {
          title: t("similar.title"),
          body: t("similar.body"),
          mine: t("similar.mine"),
          bank: t("similar.bank"),
          answer: t("similar.answer"),
          status: {
            approved: tl("status.approved"),
            pending: tl("status.pending"),
            draft: tl("status.draft"),
            returned: tl("status.returned"),
            reported: tl("status.reported"),
          },
          roles: { superAdmin: tr("superAdmin"), subAdmin: tr("subAdmin"), teacher: tr("teacher"), editor: tr("editor") },
          sendAnyway: t("similar.sendAnyway"),
          drop: t("similar.drop"),
          close: t("similar.close"),
        },
      }}
    />
  );
}
