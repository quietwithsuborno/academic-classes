// Q-08-এর UI লেখা (`messages/*.json`-এর `QbTopics`, server থেকে `t.raw` করে পাঠানো)।
// Client-এ `fillText` দিয়ে মান বসে ("{n}টি")।

export type QbTopicReason = "invalid" | "permission" | "empty" | "long" | "duplicate" | "inUse" | "target" | "lastType";

export type QbTopicText = {
  class: string;
  subject: string;
  chapters: string;
  chapterList: string;
  addChapter: string;
  topicsOf: string;
  addTopic: string;
  colTopic: string;
  colQuestions: string;
  delete: string;
  deleteLabel: string;
  editHint: string;
  nameButton: string;
  editLabel: string;
  newChapter: string;
  newTopic: string;
  handle: string;
  noSubjects: string;
  noChapters: string;
  noTopics: string;
  saving: string;
  toast: Record<"renamed" | "added" | "ordered" | "deleted" | "moved" | "deletedForever" | "typeAdded" | "typeOn" | "typeOff" | "typeDeleted", string>;
  errors: Record<QbTopicReason, string>;
  remove: Record<
    | "title"
    | "body"
    | "moveTo"
    | "choose"
    | "moveHint"
    | "noTarget"
    | "forever"
    | "keep"
    | "moveDelete"
    | "close"
    | "working"
    | "foreverTitle"
    | "warnTitle"
    | "warnBody"
    | "used"
    | "past"
    | "back",
    string
  > & {
    /** অধ্যায় মোছার লেখা (টপিকের লেখার জায়গায় বসে) */
    chapter: Record<"title" | "body" | "empty" | "moveTo" | "moveDelete" | "deleteEmpty" | "noTarget" | "foreverTitle" | "warnBody" | "button" | "buttonLabel", string>;
  };
  types: Record<
    "add" | "list" | "colType" | "colTemplate" | "colOn" | "switchLabel" | "custom" | "note" | "addTitle" | "addDesc" | "name" | "namePh" | "template" | "templatePh" | "cancel" | "submit",
    string
  >;
};

/** Server action-এর উত্তর থেকে দেখানোর লেখা (ঠিক হলে null) */
export function qbTopicError(result: { ok: true } | { ok: false; reason: QbTopicReason }, text: QbTopicText): string | null {
  return result.ok ? null : text.errors[result.reason];
}
