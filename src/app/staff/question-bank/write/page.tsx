import { Suspense } from "react";
import { connection } from "next/server";
import { getLocale, getTranslations } from "next-intl/server";
import { QbWriteFormView } from "@/components/qb-write/qb-write-form";
import { qbWriteSettings } from "@/config/site";
import { defaultLocale, isLocale } from "@/i18n/config";
import { formatNumber, formatYear } from "@/lib/format";
import { getMockQbCatalog } from "@/lib/mock-data/question-bank";
import { QB_BOARDS } from "@/lib/mock-data/question-bank-list";
import { getMockQbWriteSource } from "@/lib/mock-data/question-bank-write";
import { requireStaff, savesDirectly } from "@/lib/mock-data/staff";
import { QB_DIFFICULTIES } from "@/lib/qb-filters";
import { QB_MAIN_TYPES, QB_MORE_TYPES } from "@/lib/qb-write";
import { currentYear } from "@/lib/schedule-format";
import type { QbQuestionType } from "@/lib/types";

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
  const [catalog, source] = await Promise.all([getMockQbCatalog(), getMockQbWriteSource(user, one("edit"), one("copy"))]);
  await connection();
  const thisYear = currentYear();
  const s = qbWriteSettings;
  const digits = Array.from({ length: 10 }, (_, digit) => formatNumber(digit, locale)).join("");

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
      initial={source.form}
      editId={editing ? source.id : null}
      options={{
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
          rich: {
            font: t("rich.font"),
            bold: t("rich.bold"),
            italic: t("rich.italic"),
            underline: t("rich.underline"),
            sup: t("rich.sup"),
            sub: t("rich.sub"),
            table: t("rich.table"),
            tableRows: t("rich.tableRows"),
            tableCols: t("rich.tableCols"),
            tableInsert: t("rich.tableInsert"),
            tableCancel: t("rich.tableCancel"),
            hint: t("rich.hint"),
            digits,
            equation: t("eq.button"),
            eq: {
              title: t("eq.title"),
              close: t("eq.close"),
              ways: t("eq.ways"),
              speak: t("eq.speak"),
              photo: t("eq.photo"),
              symbols: t("eq.symbols"),
              expand: t("eq.expand"),
              speakLabel: t("eq.speakLabel"),
              speakHint: t("eq.speakHint"),
              speakExamples: t.raw("eq.speakExamples") as string[],
              speakSend: t("eq.speakSend"),
              speakSending: t("eq.speakSending"),
              unclear: t("eq.unclear"),
              photoPaste: t("eq.photoPaste"),
              photoHint: t("eq.photoHint"),
              photoPick: t("eq.photoPick"),
              photoYours: t("eq.photoYours"),
              photoReading: t("eq.photoReading"),
              photoRead: t("eq.photoRead"),
              templates: t("eq.templates"),
              templateNames: t.raw("eq.templateNames") as Record<string, string>,
              boxes: t("eq.boxes"),
              boxNames: t.raw("eq.boxNames") as Record<string, string>,
              preview: t("eq.preview"),
              previewEmpty: t("eq.previewEmpty"),
              clickHint: t("eq.clickHint"),
              part: t("eq.part"),
              prev: t("eq.prev"),
              next: t("eq.next"),
              remove: t("eq.remove"),
              cancel: t("eq.cancel"),
              insert: t("eq.insert"),
              update: t("eq.update"),
            },
            figure: {
              button: t("fig.button"),
              title: t("fig.title"),
              editTitle: t("fig.editTitle"),
              close: t("fig.close"),
              sources: t("fig.sources"),
              paste: t("fig.paste"),
              book: t("fig.book"),
              computer: t("fig.computer"),
              pasteZone: t("fig.pasteZone"),
              pasteHint: t("fig.pasteHint"),
              bookPick: t("fig.bookPick"),
              bookHint: t("fig.bookHint"),
              computerPick: t("fig.computerPick"),
              computerHint: t("fig.computerHint"),
              sourceBook: t("fig.sourceBook"),
              sourceOther: t("fig.sourceOther"),
              corners: t.raw("fig.corners") as string[],
              moveFrame: t("fig.moveFrame"),
              another: t("fig.another"),
              result: t("fig.result"),
              clean: t("fig.clean"),
              straighten: t("fig.straighten"),
              alt: t("fig.alt"),
              altPlaceholder: t("fig.altPlaceholder"),
              note: t("fig.note"),
              cancel: t("fig.cancel"),
              insert: t("fig.insert"),
              update: t("fig.update"),
              notImage: t("fig.notImage"),
              noImage: t("fig.noImage"),
              lost: t("fig.lost"),
            },
            nibir: {
              button: t("nibir.button"),
              call: t("nibir.call"),
              name: t("nibir.name"),
              close: t("nibir.close"),
              input: t("nibir.input"),
              placeholder: t("nibir.placeholder"),
              attach: t("nibir.attach"),
              removeAttachment: t.raw("nibir.removeAttachment") as string,
              pasteHint: t("nibir.pasteHint"),
              send: t("nibir.send"),
              thinking: t("nibir.thinking"),
              empty: t("nibir.empty"),
              reply: t("nibir.reply"),
              change: t("nibir.change"),
              old: t("nibir.old"),
              next: t("nibir.next"),
              keep: t("nibir.keep"),
              revert: t("nibir.revert"),
              kept: t("nibir.kept"),
              reverted: t("nibir.reverted"),
              sample: t("nibir.sample"),
              mockAdd: t("nibir.mockAdd"),
              place: t.raw("nibir.place") as string,
              open: t.raw("nibir.open") as string,
              dropHere: t("nibir.dropHere"),
            },
          },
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
