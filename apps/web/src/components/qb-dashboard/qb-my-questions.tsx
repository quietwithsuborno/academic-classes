import { getTranslations } from "next-intl/server";
import { UndoIcon } from "lucide-react";
import { QbRow, QbRows } from "@/components/question-bank/qb-rows";
import type { Locale } from "@/i18n/config";
import { qbMissingFields } from "@/lib/qb-question";
import { formatDateTime } from "@/lib/schedule-format";
import type { QbCatalog, QbDraftQuestion, QbEditableQuestion, QbReturnedQuestion } from "@/lib/types";
import { QbInlineEditor, type NibirField, type QbInlineEditorLabels } from "./qb-inline-editor";

// Q-01-এর "ফেরত এসেছে, ঠিক করুন" আর "লেখা শেষ হয়নি" (spec 3.1, wireframe Main ও Q01-Draft):
// সারি জায়গায় খোলে, সেখানেই এডিট করে পাঠানো (অন্য পাতায় যাওয়া নেই)। ফেরতের প্রথম সারি শুরুতে খোলা (Main)।
// তালিকা ফাঁকা হলে সেই অংশ নেই। Super Admin-এর বোতাম "সেভ করুন" (সরাসরি bank-এ), বাকিদের "পাঠান"।
export async function QbMyQuestions({
  returned,
  drafts,
  catalog,
  direct,
  locale,
}: {
  returned: QbReturnedQuestion[];
  drafts: QbDraftQuestion[];
  catalog: QbCatalog;
  direct: boolean;
  locale: Locale;
}) {
  if (returned.length === 0 && drafts.length === 0) return null;
  const t = await getTranslations("QbDashboard.mine");
  const troles = await getTranslations("Staff.roles");
  const tn = await getTranslations("QuestionBank.nibir");

  // নিবিড় যে ঘরে বসতে পারে, তার নাম আর পড়ার লেখা (server-এ বানানো)
  const nibirFields = (type: QbEditableQuestion["type"]) => {
    const names: Record<NibirField, string> = {
      text: type === "cq" ? t("stem") : t("question"),
      opt0: t("optionName", { label: t("opt.0") }),
      opt1: t("optionName", { label: t("opt.1") }),
      opt2: t("optionName", { label: t("opt.2") }),
      opt3: t("optionName", { label: t("opt.3") }),
      explanation: type === "mcq" ? t("explanation") : t("answer"),
      part0: t("partName", { label: t("opt.0") }),
      part1: t("partName", { label: t("opt.1") }),
      part2: t("partName", { label: t("opt.2") }),
      part3: t("partName", { label: t("opt.3") }),
      topic: t("topic"),
    };
    return Object.fromEntries(
      (Object.keys(names) as NibirField[]).map((key) => [
        key,
        { name: names[key], place: tn("place", { field: names[key] }), open: tn("open", { field: names[key] }), dropHere: tn("dropHere") },
      ])
    ) as QbInlineEditorLabels["nibir"];
  };
  // প্রস্তাব-chip: ফেরতে কারণ মিলিয়ে ঠিক করা; খসড়ায় যে ঘর বাকি
  const chipsFor = (question: QbEditableQuestion, returned: boolean): QbInlineEditorLabels["chips"] => {
    const answerField: NibirField = question.type === "cq" ? "text" : "explanation";
    if (returned) return [{ field: answerField, text: tn("chipFix") }];
    const missing = qbMissingFields(question);
    const chips: QbInlineEditorLabels["chips"] = [];
    if (missing.includes("explanation")) chips.push({ field: "explanation", text: question.type === "mcq" ? tn("chipExplain") : tn("chipAnswer") });
    if (missing.includes("parts")) {
      const index = question.parts.findIndex((part) => part.trim() === "");
      chips.push({ field: `part${Math.max(0, index)}` as NibirField, text: tn("chipParts") });
    }
    if (missing.includes("topic")) chips.push({ field: "topic", text: tn("chipTopic") });
    return chips;
  };

  const meta = (question: QbEditableQuestion) => {
    const subject = catalog.subjects.find((item) => item.id === question.subjectId);
    const chapter = subject?.chapters.find((item) => item.id === question.chapterId);
    return [subject?.name, chapter?.name.replace(/^[\d০-৯]+\.\s*/, ""), t(`types.${question.type}`)].filter(Boolean).join(" · ");
  };
  const editorLabels = (submit: string, question: QbEditableQuestion, returned: boolean): QbInlineEditorLabels => ({
    nibir: nibirFields(question.type),
    chips: chipsFor(question, returned),
    nibirReply: tn("reply"),
    question: t("question"),
    stem: t("stem"),
    options: t("options"),
    optionLabels: [t("opt.0"), t("opt.1"), t("opt.2"), t("opt.3")],
    correctLabels: [0, 1, 2, 3].map((index) => t("correct", { label: t(`opt.${index}`) })),
    explanation: t("explanation"),
    answer: t("answer"),
    parts: t("parts"),
    partLabels: [t("opt.0"), t("opt.1"), t("opt.2"), t("opt.3")],
    notWritten: t("notWritten"),
    className: t("class"),
    subject: t("subject"),
    chapter: t("chapter"),
    topic: t("topic"),
    notChosen: t("notChosen"),
    required: t("required"),
    keepDraft: t("keepDraft"),
    submit,
    draftKept: t("draftKept"),
    submitted: direct ? t("saved") : t("submitted"),
    failed: t("failed"),
    missing: {
      text: t("missing.text"),
      options: t("missing.options"),
      answer: t("missing.answer"),
      explanation: t("missing.explanation"),
      parts: t("missing.parts"),
      topic: t("missing.topic"),
    },
  });

  return (
    <>
      {returned.length > 0 && (
        <section id="qb-returned" aria-labelledby="qb-returned-title" className="flex scroll-mt-24 flex-col gap-3">
          <h2 id="qb-returned-title" className="text-lg font-bold">
            {t("returnedTitle")}
          </h2>
          <QbRows label={t("returnedList")} defaultOpen={returned[0].id}>
            {returned.map((question) => (
              <QbRow key={question.id} id={question.id} title={question.text} meta={meta(question)} aside={question.reason}>
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 rounded-[10px] border border-dashed border-primary/60 bg-secondary/60 px-3.5 py-2.5">
                  <UndoIcon aria-hidden="true" className="size-[18px] text-primary" />
                  <b className="text-[15px]">{t("reason", { reason: question.reason })}</b>
                  <span className="text-sm text-muted-foreground">
                    {t("returnedBy", {
                      name: question.returnedBy.name,
                      role: troles(question.returnedBy.role),
                      date: formatDateTime(question.returnedAt, locale),
                    })}
                  </span>
                </div>
                <QbInlineEditor
                  question={question}
                  catalog={catalog}
                  showMeta={false}
                  labels={editorLabels(direct ? t("save") : t("resubmit"), question, true)}
                />
              </QbRow>
            ))}
          </QbRows>
        </section>
      )}

      {drafts.length > 0 && (
        <section id="qb-drafts" aria-labelledby="qb-drafts-title" className="flex scroll-mt-24 flex-col gap-3">
          <h2 id="qb-drafts-title" className="text-lg font-bold">
            {t("draftsTitle")}
          </h2>
          <QbRows label={t("draftsList")}>
            {drafts.map((question) => {
              const missing = qbMissingFields(question);
              const left = missing.length > 0 ? t("left", { fields: missing.map((name) => t(`fields.${name}`)).join(", ") }) : null;
              return (
                <QbRow
                  key={question.id}
                  id={question.id}
                  title={question.text}
                  meta={meta(question)}
                  aside={
                    <>
                      {left && <span className="block">{left}</span>}
                      <span className="block text-[13px]">{formatDateTime(question.updatedAt, locale)}</span>
                    </>
                  }
                >
                  <QbInlineEditor
                    question={question}
                    catalog={catalog}
                    showMeta
                    labels={editorLabels(direct ? t("save") : t("submitForApproval"), question, false)}
                  />
                </QbRow>
              );
            })}
          </QbRows>
        </section>
      )}
    </>
  );
}
