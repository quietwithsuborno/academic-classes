"use client";

import { useEffect, useRef, useState, useSyncExternalStore, useTransition, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { DropdownMenu } from "radix-ui";
import {
  AlertTriangleIcon,
  CheckCircle2Icon,
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  EllipsisIcon,
  FileTextIcon,
  ImageIcon,
  MaximizeIcon,
  PencilIcon,
  SaveIcon,
  SendIcon,
  Trash2Icon,
  Undo2Icon,
  UserPenIcon,
} from "lucide-react";
import { filledButton, focusRing, outlineButton } from "@/components/common/buttons";
import { NibirFace } from "@/components/question-bank/nibir-face";
import { getNibir, getServerNibir, openNibir, placeNibir, sendToNibir, settleNibirProposal, subscribeNibir } from "@/components/question-bank/nibir-store";
import { NibirTarget, type NibirTargetLabels } from "@/components/question-bank/nibir-target";
import { QbRow, QbRows } from "@/components/question-bank/qb-rows";
import { showQbToast } from "@/components/question-bank/qb-toast";
import { QbSelect, QbTick } from "@/components/qb-papers/qb-paper-fields";
import { QbNibirChange, QbNibirTalk, qbNibirMockEdit, type QbNibirLabels } from "@/components/qb-write/qb-nibir-talk";
import { QbRichField, type QbRichLabels } from "@/components/qb-write/qb-rich-field";
import { QbRichView } from "@/components/qb-write/qb-rich-view";
import type { QbAiEdit } from "@/lib/mock-data/question-bank-ai";
import { qbAiKeepDraft, qbAiSave, type QbAiSaveResult } from "@/lib/mock-data/question-bank-ai-actions";
import { qbParseNumber } from "@/lib/qb-ai";
import { qbRichIsBlank } from "@/lib/qb-rich";
import type { QbCatalog, QbDifficulty, QbQuestionType } from "@/lib/types";
import { cn } from "@/lib/utils";
import { QbAiDialog } from "./qb-ai-dialog";
import { QbAiFigure, type QbAiFigureLabels } from "./qb-ai-figure";
import { fillText, toDigits } from "./qb-ai-text";

/** স্টুডিওর একটা প্রশ্ন (লেখা server-এ বানানো) */
export type QbAiStudioItem = {
  id: string;
  no: number;
  noText: string;
  page: number;
  type: QbQuestionType;
  typeLabel: string;
  text: string;
  options: string[];
  answer: number | null;
  explanation: string;
  aiSolution: boolean;
  topicId: string;
  board: string | null;
  year: number | null;
  difficulty: QbDifficulty;
  /** আসল পাতায় প্রশ্নের পাশে: "[ঢাকা ২০২৩]" */
  source: string | null;
  checks: { ok: boolean; text: string }[];
  flags: string[];
  similar: { text: string; meta: string; score: string } | null;
  doubt: boolean;
};

/** `QbAi.studio`-এর লেখা (raw template) */
export type QbAiStudioText = {
  saveN: string;
  sendN: string;
  saving: string;
  sending: string;
  groupsLabel: string;
  count: string;
  doubt: string;
  doubtHint: string;
  ok: string;
  okHint: string;
  all: string;
  allHint: string;
  allHintImages: string;
  same: string;
  batchNibir: string;
  source: string;
  page: string;
  prev: string;
  next: string;
  zoom: string;
  zoomTitle: string;
  pageImage: string;
  answerLine: string;
  close: string;
  listLabel: string;
  doubtTitle: string;
  okTitle: string;
  allTitle: string;
  okListHint: string;
  okListLabel: string;
  moreRows: string;
  noneDoubt: string;
  empty: string;
  question: string;
  callNibir: string;
  edit: string;
  moreLabel: string;
  markOk: string;
  markedOk: string;
  backToDoubt: string;
  toEditor: string;
  figure: string;
  onPage: string;
  remove: string;
  removedNote: string;
  editorNote: string;
  undo: string;
  correct: string;
  solution: string;
  aiSolution: string;
  fromBook: string;
  infoLabel: string;
  topic: string;
  board: string;
  year: string;
  difficulty: string;
  notOnPage: string;
  checksTitle: string;
  similar: string;
  similarIn: string;
  compare: string;
  hideCompare: string;
  thisOne: string;
  bankOne: string;
  drop: string;
  keepAnyway: string;
  keptAnyway: string;
  figureTag: string;
  editing: string;
  cancel: string;
  keepEdit: string;
  qLabel: string;
  optionsLabel: string;
  optionCorrect: string;
  optionName: string;
  editMissing: string;
  editKept: string;
  partQuestion: string;
  partOption: string;
  partSolution: string;
  whole: string;
  batchName: string;
  nibirEmpty: string;
  chips: string[];
  replyPart: string;
  newSolution: string;
  stepsAdd: string;
  replySolution: string;
  askOthers: string;
  onlyThis: string;
  allOfThem: string;
  appliedOthers: string;
  replyDifficulty: string;
  replyTopic: string;
  replyGeneric: string;
  keep: string;
  keepOld: string;
  keptChange: string;
  revertedChange: string;
  batchPlaceholder: string;
  batchEmpty: string;
  batchYear: string;
  batchNone: string;
  which: string;
  whichList: string;
  undoBatch: string;
  undone: string;
  pinsTitle: string;
  pinsOpen: string;
  hideDone: string;
  pinFixed: string;
  pinAnswered: string;
  pinThinking: string;
  pinWaiting: string;
  pinsNote: string;
  pinsLabel: string;
  pinN: string;
  doneSavedTitle: string;
  doneSavedBody: string;
  doneSentTitle: string;
  doneSentBody: string;
  doneRemoved: string;
  doneLeft: string;
  morePages: string;
  seeQuestions: string;
  seeMine: string;
  nothing: string;
  missing: string;
};

type Group = "doubt" | "ok" | "all";
type Place = { classId: string; subjectId: string; chapterId: string };
type Editing = { id: string; text: string; options: string[]; answer: number | null; explanation: string };
type Pending = { id: string; patch: QbAiEdit; steps?: boolean };
type BatchChange = { ids: string[]; before: Record<string, QbAiEdit | undefined> };

const escapeHtml = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const BATCH = "ai:batch";

// Q-06 স্টুডিও (wireframe Q06-Studio … Q06-Pins, spec §৮.২–৮.৪): AI-এর পড়া প্রশ্ন দেখে ঠিক করে সেভ/পাঠানো।
// - উপরে তিন ভাগ (দেখতে হবে / ঠিক আছে / সব), "পুরো ব্যাচে একই" শ্রেণি-বিষয়-অধ্যায় (বদলানো যায়) আর পুরো ব্যাচে নিবিড়।
// - বাঁয়ে আসল পাতা (sticky, আগে-পরে, বড় করে); ডানে প্রশ্নের তালিকা নিজে scroll হয়।
// - "দেখতে হবে"-র প্রশ্ন পুরো card: নিবিড় (পুরো প্রশ্নে বা প্রশ্ন/অপশন/সমাধানের ঘরে), নিজে এডিট, আরও (Editor-কে, চিত্র,
//   আসল পাতায়, বাদ), "ঠিক আছে"; তথ্য বদলানো যায়। "ঠিক আছে"-র প্রশ্ন ছোট সারি, খুললে একই card।
// - সেভ = দেখা শেষ (ঠিক আছে) প্রশ্ন; Super Admin-এর সরাসরি bank-এ, বাকিদের অনুমোদনে (Q-04)।
// Mock: নিবিড়ের বদল আসল AI না। বদল, "ঠিক আছে" আর বাদ দেওয়া একটু পরে নিজে থেকে খসড়া হিসেবে cookie-তে (`qbAiKeepDraft`), তাই reload-এ হারায় না।
export function QbAiStudio({
  jobId,
  items,
  pageFrom,
  pageTo,
  imagesSource,
  canSendToEditor,
  direct,
  readingNote,
  catalog,
  initialPlace,
  draft,
  placeLabels,
  boards,
  years,
  difficulties,
  settings,
  hrefs,
  labels: l,
  figure,
  nibir: nibirLabels,
  rich,
  letters,
  digits,
  fallback,
  heading,
  steps,
}: {
  jobId: string;
  items: QbAiStudioItem[];
  pageFrom: number;
  pageTo: number;
  /** ছবি বা স্ক্যান: "ছবির ক্রমে" */
  imagesSource: boolean;
  canSendToEditor: boolean;
  /** Super Admin: সেভ সরাসরি bank-এ */
  direct: boolean;
  /** AI এখনো পড়ছে: উপরে ছোট লেখা */
  readingNote: string | null;
  catalog: QbCatalog;
  initialPlace: Place;
  /** আগের খসড়া (reload-এর আগের বদল); না থাকলে null */
  draft: { ed: Record<string, QbAiEdit>; ok: string[]; rm: string[] } | null;
  placeLabels: { class: string; subject: string; chapter: string };
  boards: { id: string; name: string }[];
  /** সালের তালিকা (নতুনটা আগে) */
  years: { value: number; label: string }[];
  difficulties: { value: QbDifficulty; label: string }[];
  settings: { showChecks: boolean; showInfo: boolean; showPins: boolean; okRowsFirst: number };
  hrefs: { more: string; questions: string };
  labels: QbAiStudioText;
  figure: QbAiFigureLabels;
  nibir: QbNibirLabels;
  rich: QbRichLabels;
  letters: string[];
  digits: string;
  fallback: string;
  heading: ReactNode;
  steps: ReactNode;
}) {
  const router = useRouter();
  const nibir = useSyncExternalStore(subscribeNibir, getNibir, getServerNibir);
  const [group, setGroup] = useState<Group>(() => (items.some((item) => item.doubt) ? "doubt" : "all"));
  const [marked, setMarked] = useState(() => new Set<string>(draft?.ok ?? []));
  const [removed, setRemoved] = useState(() => new Set<string>(draft?.rm ?? []));
  const [toEditor, setToEditor] = useState(() => new Set<string>());
  const [kept, setKept] = useState(() => new Set<string>());
  const [figFixed, setFigFixed] = useState(() => new Set<string>());
  const [edits, setEdits] = useState<Record<string, QbAiEdit>>(() => draft?.ed ?? {});
  const [place, setPlace] = useState<Place>(initialPlace);
  const [page, setPage] = useState(() => items.find((item) => item.doubt)?.page ?? pageFrom);
  const [onPageMark, setOnPageMark] = useState<string | null>(null);
  const [zoom, setZoom] = useState(false);
  const [comparing, setComparing] = useState<string | null>(null);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [figureFor, setFigureFor] = useState<string | null>(null);
  const [okShown, setOkShown] = useState(settings.okRowsFirst);
  const [pending, setPending] = useState<Record<string, Pending>>({});
  const [askOthers, setAskOthers] = useState<string | null>(null);
  const [batchChange, setBatchChange] = useState<BatchChange | null>(null);
  const [showWhich, setShowWhich] = useState(false);
  const [hideDone, setHideDone] = useState(false);
  const [done, setDone] = useState<Extract<QbAiSaveResult, { ok: true }> | null>(null);
  const [saving, startSaving] = useTransition();
  const reply = useRef("");

  // খসড়া মনে রাখা: বদলের ১ সেকেন্ড পরে (প্রতিটা অক্ষরে না); প্রথমবার আর একই অবস্থা আবার পাঠানো হয় না
  const lastDraft = useRef(JSON.stringify({ edits: draft?.ed ?? {}, ok: draft?.ok ?? [], removed: draft?.rm ?? [] }));
  useEffect(() => {
    if (done) return;
    const value = { edits, ok: [...marked], removed: [...removed] };
    const text = JSON.stringify(value);
    if (text === lastDraft.current) return;
    const timer = setTimeout(() => {
      lastDraft.current = text;
      void qbAiKeepDraft(jobId, value);
    }, 1000);
    return () => clearTimeout(timer);
  }, [edits, marked, removed, done, jobId]);

  const num = (value: number) => toDigits(value, digits);
  const current = (item: QbAiStudioItem): QbAiStudioItem => ({ ...item, ...edits[item.id] }) as QbAiStudioItem;
  const byId = new Map(items.map((item) => [item.id, item]));
  const isOk = (item: QbAiStudioItem) => !item.doubt || marked.has(item.id);
  const toggle = (set: Set<string>, id: string, on: boolean) => {
    const next = new Set(set);
    if (on) next.add(id);
    else next.delete(id);
    return next;
  };
  const patch = (id: string, change: QbAiEdit) => setEdits((all) => ({ ...all, [id]: { ...all[id], ...change } }));

  const sorted = [...items].sort((a, b) => a.no - b.no);
  const doubts = sorted.filter((item) => !isOk(item));
  const oks = sorted.filter(isOk);
  const going = items.filter((item) => isOk(item) && !removed.has(item.id) && !toEditor.has(item.id));

  // ---------- শ্রেণি-বিষয়-অধ্যায় ----------
  const subjects = catalog.subjects.filter((subject) => subject.classId === place.classId);
  const chapters = subjects.find((subject) => subject.id === place.subjectId)?.chapters ?? [];
  const chapter = chapters.find((item) => item.id === place.chapterId);
  const topics = chapter?.topics ?? [];

  // ---------- নিবিড় ----------
  const aiPins = nibir.pins.filter((pin) => pin.targetId.startsWith("ai:"));
  const activePin = aiPins.find((pin) => pin.targetId === nibir.activeTargetId && pin.inline);
  const pinOf = (targetId: string) => aiPins.find((pin) => pin.targetId === targetId);
  const targetLabels = (name: string): NibirTargetLabels => ({
    name,
    place: fillText(nibirLabels.place, { field: name }),
    open: fillText(nibirLabels.open, { field: name }),
    dropHere: nibirLabels.dropHere,
  });
  const mockAdd = (old: string) => qbNibirMockEdit(old, nibirLabels, qbRichIsBlank(old));

  /** যা বলা হলো তা থেকে (mock) বদল; উত্তর `reply`-তে */
  const propose = (targetId: string, said: string) => {
    reply.current = l.replyPart;
    if (targetId === BATCH) return proposeBatch(said);
    const [, id, part] = targetId.split(":");
    const base = byId.get(id);
    if (!base) return null;
    const item = current(base);
    let next: Pending | null = null;
    let old = "";
    if (part === "q") {
      old = item.text;
      next = { id, patch: { text: mockAdd(old) } };
    } else if (part.startsWith("o")) {
      const index = Number(part.slice(1));
      old = item.options[index] ?? "";
      const value = qbParseNumber(said.replace(/[^\d০-৯.]+/g, " ").trim().split(" ")[0] ?? "");
      const unit = old.replace(/^[\s\d০-৯.]+/, "").trim();
      const text = value !== null ? escapeHtml(`${said.match(/[\d০-৯.]+/)?.[0] ?? value}${unit ? ` ${unit}` : ""}`) : mockAdd(old);
      next = { id, patch: { options: item.options.map((option, at) => (at === index ? text : option)) } };
    } else if (part === "s") {
      old = item.explanation;
      next = { id, patch: { explanation: mockAdd(old) } };
    } else if (part === "w") {
      if (said === l.chips[0]) {
        old = item.explanation;
        reply.current = l.replySolution;
        next = { id, patch: { explanation: `${old}<br>${escapeHtml(l.stepsAdd)}` }, steps: true };
      } else if (said === l.chips[1]) {
        reply.current = fillText(l.replyDifficulty, { value: difficulties.find((entry) => entry.value === item.difficulty)?.label ?? "" });
        return null;
      } else if (said === l.chips[2]) {
        reply.current = fillText(l.replyTopic, { value: topics.find((topic) => topic.id === item.topicId)?.name ?? l.notOnPage });
        return null;
      } else {
        old = item.text;
        reply.current = l.replyGeneric;
        next = { id, patch: { text: mockAdd(old) } };
      }
    }
    if (!next) return null;
    const value = next.patch.text ?? next.patch.explanation ?? next.patch.options?.[Number(part.slice(1))] ?? "";
    setPending((all) => ({ ...all, [targetId]: next }));
    return { old, next: value };
  };

  /** পুরো ব্যাচ: "যেসব প্রশ্নে সাল নেই, সেখানে ২০২৩ দাও" → বোর্ড-সাল নেই এমন প্রশ্নে সাল (সাথে সাথে বসে, "ফিরিয়ে নিন" আছে) */
  const proposeBatch = (said: string) => {
    const match = said.replace(/[০-৯]/g, (digit) => String("০১২৩৪৫৬৭৮৯".indexOf(digit))).match(/(19|20)\d{2}/);
    const year = match ? Number(match[0]) : null;
    const allowed = years.some((entry) => entry.value === year);
    const targets = items.filter((item) => {
      const now = current(item);
      return now.year === null && now.board === null && !removed.has(item.id);
    });
    if (!year || !allowed || targets.length === 0) {
      reply.current = l.batchNone;
      return null;
    }
    setBatchChange({ ids: targets.map((item) => item.id), before: Object.fromEntries(targets.map((item) => [item.id, edits[item.id]])) });
    setShowWhich(false);
    setEdits((all) => ({ ...all, ...Object.fromEntries(targets.map((item) => [item.id, { ...all[item.id], year }])) }));
    reply.current = fillText(l.batchYear, { n: num(targets.length), year: years.find((entry) => entry.value === year)?.label ?? String(year) });
    return null;
  };

  const keepChange = (targetId: string) => {
    const change = pending[targetId];
    if (change) {
      patch(change.id, change.patch);
      if (change.steps) {
        const others = items.filter((item) => item.id !== change.id && current(item).aiSolution && !removed.has(item.id));
        if (others.length > 0) setAskOthers(change.id);
      }
    }
    settleNibirProposal(targetId);
    setPending((all) => {
      const next = { ...all };
      delete next[targetId];
      return next;
    });
    showQbToast(l.keptChange);
  };
  const revertChange = (targetId: string) => {
    settleNibirProposal(targetId);
    setPending((all) => {
      const next = { ...all };
      delete next[targetId];
      return next;
    });
    showQbToast(l.revertedChange);
  };
  const applyStepsToOthers = (fromId: string) => {
    const others = items.filter((item) => item.id !== fromId && current(item).aiSolution && !removed.has(item.id));
    setEdits((all) => ({
      ...all,
      ...Object.fromEntries(others.map((item) => [item.id, { ...all[item.id], explanation: `${current(item).explanation}<br>${escapeHtml(l.stepsAdd)}` }])),
    }));
    setAskOthers(null);
    showQbToast(fillText(l.appliedOthers, { n: num(others.length) }));
  };

  const talk = (targetId: string, empty: string, placeholder?: string) =>
    activePin?.targetId === targetId ? (
      <QbNibirTalk
        key={targetId}
        pin={activePin}
        labels={{ ...nibirLabels, empty, placeholder: placeholder ?? nibirLabels.placeholder }}
        makeProposal={(said) => propose(targetId, said)}
        makeReply={() => reply.current}
        onClose={() => undefined}
      />
    ) : null;

  /** নিবিড় বসানো যায় এমন ঘর; বদল দেখানো থাকলে ঘরের জায়গায় আগে-পরে */
  const part = (targetId: string, name: string, children: ReactNode, className?: string) => {
    const proposal = pinOf(targetId)?.proposal;
    return (
      <NibirTarget targetId={targetId} labels={targetLabels(name)} inline className={cn("-m-1 p-1", className)}>
        {proposal ? (
          <div className="rounded-[10px] border border-primary/40 bg-primary/4">
            <QbNibirChange
              proposal={proposal}
              labels={{ ...nibirLabels, keep: l.keep, revert: l.keepOld }}
              fallback={fallback}
              onKeep={() => keepChange(targetId)}
              onRevert={() => revertChange(targetId)}
            />
          </div>
        ) : (
          children
        )}
      </NibirTarget>
    );
  };

  const showOnPage = (item: QbAiStudioItem) => {
    setPage(item.page);
    setOnPageMark(item.id);
    document.getElementById("qb-ai-source")?.scrollIntoView({ block: "nearest" });
  };

  // ---------- সেভ ----------
  const save = () => {
    if (going.length === 0 && removed.size === 0 && toEditor.size === 0) {
      showQbToast(l.nothing);
      return;
    }
    const sendEdits = Object.fromEntries(going.filter((item) => edits[item.id]).map((item) => [item.id, edits[item.id]]));
    startSaving(async () => {
      const result = await qbAiSave(jobId, { ok: [...marked], removed: [...removed], editor: [...toEditor], batch: place, edits: sendEdits });
      if (!result.ok) {
        showQbToast(result.reason === "missing" ? l.missing : l.nothing);
        return;
      }
      setDone(result);
      if (result.left > 0) router.refresh();
    });
  };
  const closeDone = () => {
    const finished = done?.left === 0;
    setDone(null);
    if (finished) router.refresh();
  };

  // ---------- card ----------
  const iconButton = "inline-flex size-11 shrink-0 items-center justify-center rounded-[10px] border bg-background hover:bg-muted";

  const editor = (item: QbAiStudioItem) => {
    if (!editing) return null;
    const keepEdit = () => {
      if (qbRichIsBlank(editing.text) || editing.options.some(qbRichIsBlank) || qbRichIsBlank(editing.explanation)) {
        showQbToast(l.editMissing);
        return;
      }
      patch(item.id, { text: editing.text, options: editing.options, answer: editing.answer, explanation: editing.explanation });
      setEditing(null);
      showQbToast(fillText(l.editKept, { n: item.noText }));
    };
    return (
      <div className="flex flex-col gap-3">
        <p className="text-sm font-semibold text-primary">{l.editing}</p>
        <QbRichField id={`ai-edit-${item.id}-q`} value={editing.text} onChange={(text) => setEditing({ ...editing, text })} label={l.qLabel} labels={rich} rows={3} />
        {editing.options.length > 0 && (
          <fieldset className="flex min-w-0 flex-col gap-2">
            <legend className="mb-1 text-sm font-semibold">{l.optionsLabel}</legend>
            {editing.options.map((option, index) => (
              <div key={index} className="flex items-start gap-2">
                <label className="flex min-h-11 shrink-0 cursor-pointer items-center gap-1.5 font-bold">
                  <input
                    type="radio"
                    name={`ai-edit-${item.id}-answer`}
                    checked={editing.answer === index}
                    onChange={() => setEditing({ ...editing, answer: index })}
                    aria-label={fillText(l.optionCorrect, { letter: letters[index] })}
                    className="size-[18px] accent-[var(--success)]"
                  />
                  <span aria-hidden="true">{letters[index]}</span>
                </label>
                <div className="min-w-0 flex-1">
                  <QbRichField
                    id={`ai-edit-${item.id}-o${index}`}
                    value={option}
                    onChange={(value) => setEditing({ ...editing, options: editing.options.map((entry, at) => (at === index ? value : entry)) })}
                    label={fillText(l.optionName, { letter: letters[index] })}
                    multiline={false}
                    labels={rich}
                  />
                </div>
              </div>
            ))}
          </fieldset>
        )}
        <QbRichField
          id={`ai-edit-${item.id}-s`}
          value={editing.explanation}
          onChange={(explanation) => setEditing({ ...editing, explanation })}
          label={l.solution}
          labels={rich}
          rows={3}
        />
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" className={outlineButton} onClick={() => setEditing(null)}>
            {l.cancel}
          </button>
          <button type="button" className={filledButton} onClick={keepEdit}>
            {l.keepEdit}
          </button>
        </div>
      </div>
    );
  };

  const body = (item: QbAiStudioItem) => {
    const q = (id: string) => `ai:${item.id}:${id}`;
    return (
      <>
        {part(q("q"), fillText(l.partQuestion, { n: item.noText }), <QbRichView html={item.text} fallback={fallback} className="text-[15px] font-semibold" />)}
        {talk(q("q"), l.nibirEmpty)}
        {item.options.length > 0 && (
          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {item.options.map((option, index) => {
              const correct = item.answer === index;
              return (
                <li key={index} className="flex flex-col gap-2">
                  {part(
                    q(`o${index}`),
                    fillText(l.partOption, { n: item.noText, letter: letters[index] }),
                    <div className={cn("flex min-h-11 items-center gap-2.5 rounded-[10px] border px-3 py-2 text-[15px]", correct && "border-success bg-success/8")}>
                      <b className="w-4 shrink-0">{letters[index]}</b>
                      <QbRichView html={option} fallback={fallback} inline className="min-w-0 flex-1" />
                      {correct && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-success px-2.5 py-0.5 text-xs font-semibold text-success-foreground">
                          <CheckIcon aria-hidden="true" className="size-3.5" />
                          {l.correct}
                        </span>
                      )}
                    </div>
                  )}
                  {talk(q(`o${index}`), l.nibirEmpty)}
                </li>
              );
            })}
          </ul>
        )}
        {part(
          q("s"),
          fillText(l.partSolution, { n: item.noText }),
          <div className="rounded-[10px] bg-muted/60 px-3.5 py-3 text-[15px]">
            <div className="mb-1 flex flex-wrap items-center gap-2">
              <b className="text-sm text-muted-foreground">{l.solution}</b>
              <span
                className={cn(
                  "inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold",
                  item.aiSolution ? "bg-primary/10 text-primary" : "border text-muted-foreground"
                )}
              >
                {item.aiSolution ? l.aiSolution : l.fromBook}
              </span>
            </div>
            <QbRichView html={item.explanation} fallback={fallback} />
          </div>
        )}
        {talk(q("s"), l.nibirEmpty)}
      </>
    );
  };

  const info = (item: QbAiStudioItem) => {
    if (!settings.showInfo) return null;
    const topicKnown = topics.some((topic) => topic.id === item.topicId);
    return (
      <div role="group" aria-label={l.infoLabel} className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <QbSelect
          label={l.topic}
          value={topicKnown ? item.topicId : ""}
          onChange={(value) => value && patch(item.id, { topicId: value })}
          options={[...(topicKnown ? [] : [{ value: "", label: "—" }]), ...topics.map((topic) => ({ value: topic.id, label: topic.name }))]}
        />
        <QbSelect
          label={l.board}
          value={item.board ?? ""}
          onChange={(value) => patch(item.id, { board: value || null })}
          options={[{ value: "", label: l.notOnPage }, ...boards.map((board) => ({ value: board.id, label: board.name }))]}
        />
        <QbSelect
          label={l.year}
          value={item.year ? String(item.year) : ""}
          onChange={(value) => patch(item.id, { year: value ? Number(value) : null })}
          options={[{ value: "", label: l.notOnPage }, ...years.map((year) => ({ value: String(year.value), label: year.label }))]}
        />
        <QbSelect
          label={l.difficulty}
          value={item.difficulty}
          onChange={(value) => patch(item.id, { difficulty: value as QbDifficulty })}
          options={difficulties}
        />
      </div>
    );
  };

  const card = (base: QbAiStudioItem, asRow = false) => {
    const item = current(base);
    const isRemoved = removed.has(item.id);
    const isEditor = toEditor.has(item.id);
    const whole = `ai:${item.id}:w`;
    const wholeName = fillText(l.whole, { n: item.noText });
    const isEditing = editing?.id === item.id;
    const content = (
      <div className={cn("flex flex-col gap-3", (isRemoved || isEditor) && "opacity-70")}>
        <NibirTarget targetId={whole} labels={targetLabels(wholeName)} inline className="-m-1 p-1">
          <div className="flex flex-wrap items-center gap-2">
            {!asRow && <h3 className="font-bold">{fillText(l.question, { n: item.noText })}</h3>}
            <span className="inline-flex items-center rounded-full bg-muted px-2.5 py-0.5 text-xs font-semibold">{item.typeLabel}</span>
            {figFixed.has(item.id) && (
              <span className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold">
                <ImageIcon aria-hidden="true" className="size-3.5" />
                {l.figureTag}
              </span>
            )}
            {!isOk(base) &&
              item.flags.map((flag) => (
                <span key={flag} className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-semibold text-primary">
                  <AlertTriangleIcon aria-hidden="true" className="size-3.5" />
                  {flag}
                </span>
              ))}
            <span className="ml-auto flex flex-wrap items-center gap-2">
              <button
                type="button"
                aria-label={l.callNibir}
                onClick={() => placeNibir(whole, wholeName, undefined, true)}
                className={cn(iconButton, focusRing)}
              >
                <NibirFace className="size-6" />
              </button>
              <button
                type="button"
                aria-label={l.edit}
                aria-pressed={isEditing}
                disabled={isRemoved || isEditor}
                onClick={() =>
                  setEditing(isEditing ? null : { id: item.id, text: item.text, options: item.options, answer: item.answer, explanation: item.explanation })
                }
                className={cn(iconButton, "disabled:opacity-40", isEditing && "border-primary text-primary", focusRing)}
              >
                <PencilIcon aria-hidden="true" className="size-[18px]" />
              </button>
              <DropdownMenu.Root>
                <DropdownMenu.Trigger aria-label={fillText(l.moreLabel, { n: item.noText })} className={cn(iconButton, focusRing)}>
                  <EllipsisIcon aria-hidden="true" className="size-[18px]" />
                </DropdownMenu.Trigger>
                <DropdownMenu.Portal>
                  <DropdownMenu.Content
                    align="end"
                    sideOffset={6}
                    className="z-50 min-w-52 rounded-[10px] border bg-popover p-1.5 text-popover-foreground shadow-lg data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0 motion-reduce:animate-none!"
                  >
                    {canSendToEditor && (
                      <MenuItem icon={<UserPenIcon aria-hidden="true" className="size-4" />} onSelect={() => setToEditor((set) => toggle(set, item.id, !isEditor))}>
                        {isEditor ? l.undo : l.toEditor}
                      </MenuItem>
                    )}
                    <MenuItem icon={<ImageIcon aria-hidden="true" className="size-4" />} onSelect={() => setFigureFor(item.id)}>
                      {l.figure}
                    </MenuItem>
                    <MenuItem icon={<FileTextIcon aria-hidden="true" className="size-4" />} onSelect={() => showOnPage(item)}>
                      {l.onPage}
                    </MenuItem>
                    <MenuItem
                      icon={<Trash2Icon aria-hidden="true" className="size-4" />}
                      danger={!isRemoved}
                      onSelect={() => setRemoved((set) => toggle(set, item.id, !isRemoved))}
                    >
                      {isRemoved ? l.undo : l.remove}
                    </MenuItem>
                  </DropdownMenu.Content>
                </DropdownMenu.Portal>
              </DropdownMenu.Root>
              {!isOk(base) ? (
                <button
                  type="button"
                  className={outlineButton}
                  disabled={isRemoved || isEditor}
                  onClick={() => {
                    setMarked((set) => toggle(set, item.id, true));
                    showQbToast(fillText(l.markedOk, { n: item.noText }));
                  }}
                >
                  <CheckIcon aria-hidden="true" className="size-[18px]" />
                  {l.markOk}
                </button>
              ) : (
                base.doubt && (
                  <button type="button" className={outlineButton} onClick={() => setMarked((set) => toggle(set, item.id, false))}>
                    <Undo2Icon aria-hidden="true" className="size-[18px]" />
                    {l.backToDoubt}
                  </button>
                )
              )}
            </span>
          </div>
        </NibirTarget>

        {activePin?.targetId === whole && (
          <div className="flex flex-col gap-2 rounded-[10px] border">
            <div className="flex flex-wrap gap-2 px-3 pt-3">
              {l.chips.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  disabled={activePin.thinking}
                  onClick={() => {
                    const proposal = propose(whole, chip);
                    sendToNibir(whole, chip, reply.current, { proposal: proposal ?? undefined });
                  }}
                  className={cn("min-h-11 rounded-full border bg-background px-3.5 text-sm hover:border-primary disabled:opacity-50", focusRing)}
                >
                  {chip}
                </button>
              ))}
            </div>
            {pinOf(whole)?.proposal && (
              <div className="mx-3 rounded-[10px] border border-primary/40 bg-primary/4">
                <p className="px-3 pt-2.5 text-sm font-semibold text-muted-foreground">{pending[whole]?.steps ? l.newSolution : l.qLabel}</p>
                <QbNibirChange
                  proposal={pinOf(whole)!.proposal!}
                  labels={{ ...nibirLabels, keep: l.keep, revert: l.keepOld }}
                  fallback={fallback}
                  onKeep={() => keepChange(whole)}
                  onRevert={() => revertChange(whole)}
                />
              </div>
            )}
            {talk(whole, l.nibirEmpty)}
          </div>
        )}
        {askOthers === item.id && (
          <div role="group" aria-label={l.askOthers} className="flex flex-wrap items-center gap-3 rounded-[10px] border border-primary/40 bg-primary/4 px-3.5 py-3">
            <NibirFace className="size-7 shrink-0" />
            <p className="min-w-0 flex-[1_1_240px] text-[15px]">
              {fillText(l.askOthers, { n: num(items.filter((entry) => entry.id !== item.id && current(entry).aiSolution && !removed.has(entry.id)).length) })}
            </p>
            <button type="button" className={outlineButton} onClick={() => setAskOthers(null)}>
              {l.onlyThis}
            </button>
            <button type="button" className={filledButton} onClick={() => applyStepsToOthers(item.id)}>
              {fillText(l.allOfThem, { n: num(items.filter((entry) => entry.id !== item.id && current(entry).aiSolution && !removed.has(entry.id)).length) })}
            </button>
          </div>
        )}

        {(isRemoved || isEditor) && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-dashed px-3.5 py-2.5">
            <p className="text-[15px] font-semibold">{isRemoved ? l.removedNote : l.editorNote}</p>
            <button
              type="button"
              className={outlineButton}
              onClick={() => (isRemoved ? setRemoved : setToEditor)((set) => toggle(set, item.id, false))}
            >
              <Undo2Icon aria-hidden="true" className="size-[18px]" />
              {l.undo}
            </button>
          </div>
        )}

        {item.similar && !isRemoved && !kept.has(item.id) && (
          <div className="flex flex-col gap-2 rounded-[10px] border border-primary/40 bg-primary/4 px-3.5 py-3">
            <p className="font-semibold">{fillText(l.similar, { score: item.similar.score })}</p>
            <p className="text-sm text-muted-foreground">{fillText(l.similarIn, { text: `${item.similar.text} · ${item.similar.meta}` })}</p>
            <div className="flex flex-wrap gap-2">
              <button type="button" className={outlineButton} aria-expanded={comparing === item.id} onClick={() => setComparing((id) => (id === item.id ? null : item.id))}>
                {comparing === item.id ? l.hideCompare : l.compare}
              </button>
              <button type="button" className={outlineButton} onClick={() => setRemoved((set) => toggle(set, item.id, true))}>
                {l.drop}
              </button>
              <button
                type="button"
                className={outlineButton}
                onClick={() => {
                  setKept((set) => toggle(set, item.id, true));
                  showQbToast(l.keptAnyway);
                }}
              >
                {l.keepAnyway}
              </button>
            </div>
            {comparing === item.id && (
              <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                <div className="rounded-[10px] border bg-card px-3 py-2.5 text-[15px]">
                  <b className="block text-[13px] text-muted-foreground">{l.thisOne}</b>
                  <QbRichView html={item.text} fallback={fallback} />
                </div>
                <div className="rounded-[10px] border bg-card px-3 py-2.5 text-[15px]">
                  <b className="block text-[13px] text-muted-foreground">{l.bankOne}</b>
                  {item.similar.text}
                </div>
              </div>
            )}
          </div>
        )}

        {isEditing ? editor(item) : body(item)}
        {!isEditing && info(item)}
        {!isEditing && settings.showChecks && item.checks.length > 0 && (
          <div className="text-sm">
            <p className="font-semibold text-muted-foreground">{l.checksTitle}</p>
            <ul className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
              {item.checks.map((check) => (
                <li key={check.text} className="flex items-center gap-1.5">
                  {check.ok ? <CheckIcon aria-hidden="true" className="size-4 text-success" /> : <AlertTriangleIcon aria-hidden="true" className="size-4 text-primary" />}
                  {check.text}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    );
    if (asRow) return content;
    return (
      <li key={item.id} id={`ai-q-${item.id}`} className={cn("rounded-[10px] border bg-card px-4 py-3.5", (isRemoved || isEditor) && "border-dashed")}>
        {content}
      </li>
    );
  };

  const rows = (list: QbAiStudioItem[], label: string) => (
    <QbRows label={label}>
      {list.map((base) => {
        const item = current(base);
        const out = removed.has(item.id) ? l.removedNote : toEditor.has(item.id) ? l.editorNote : null;
        return (
          <QbRow
            key={item.id}
            id={`ai-row-${item.id}`}
            title={<QbRichView html={item.text} fallback={fallback} inline />}
            leading={<b className="w-7 shrink-0 text-center text-muted-foreground">{item.noText}</b>}
            meta={[item.typeLabel, item.source?.replace(/^\[|\]$/g, "")].filter(Boolean).join(" · ")}
            aside={out ?? (!isOk(base) ? <span className="font-semibold text-primary">{l.doubt}</span> : null)}
          >
            {card(base, true)}
          </QbRow>
        );
      })}
    </QbRows>
  );

  // ---------- আসল পাতা ----------
  const onPage = sorted.filter((item) => item.page === page).map(current);
  const pageView = (big: boolean) => (
    <div
      role="img"
      aria-label={fillText(l.pageImage, { n: num(page) })}
      className={cn("flex flex-col gap-3 rounded-[8px] border bg-background px-4 py-4 leading-relaxed", big ? "text-[17px]" : "text-[15px]")}
    >
      <div className="flex items-center justify-between text-sm text-muted-foreground">
        <span>{chapter?.name ?? ""}</span>
        <span>{num(page)}</span>
      </div>
      {onPage.length === 0 ? (
        <p className="text-muted-foreground">…</p>
      ) : (
        <ol className="flex flex-col gap-3">
          {onPage.map((item) => (
            <li key={item.id} className={cn("rounded-[6px] px-1.5 py-1", onPageMark === item.id && "bg-primary/10 outline-2 outline-primary")}>
              <p>
                <b>{item.noText}। </b>
                <QbRichView html={item.text} fallback={fallback} inline />
                {item.source && <span className="text-muted-foreground"> {item.source}</span>}
              </p>
              {item.options.length > 0 && (
                <p className="mt-0.5 flex flex-wrap gap-x-4">
                  {item.options.map((option, index) => (
                    <span key={index}>
                      ({letters[index]}) <QbRichView html={option} fallback={fallback} inline />
                    </span>
                  ))}
                </p>
              )}
            </li>
          ))}
        </ol>
      )}
      {onPage.some((item) => item.answer !== null && !item.aiSolution) && (
        <p className="border-t pt-2 text-sm">
          {fillText(l.answerLine, {
            list: onPage
              .filter((item) => item.answer !== null && !item.aiSolution)
              .map((item) => `${item.noText}. ${letters[item.answer ?? 0]}`)
              .join("   "),
          })}
        </p>
      )}
    </div>
  );

  const groups: { key: Group; count: number; label: string; hint: string }[] = [
    { key: "doubt", count: doubts.length, label: l.doubt, hint: l.doubtHint },
    { key: "ok", count: oks.length, label: l.ok, hint: l.okHint },
    { key: "all", count: items.length, label: l.all, hint: imagesSource ? l.allHintImages : fillText(l.allHint, { from: num(pageFrom), to: num(pageTo) }) },
  ];

  const pinStatus = (pin: (typeof aiPins)[number]) =>
    pin.thinking ? "thinking" : pin.proposal ? "answered" : pin.messages.at(-1)?.from === "nibir" ? "fixed" : "waiting";
  const shownPins = aiPins.filter((pin) => !hideDone || pinStatus(pin) !== "fixed");
  const openPins = aiPins.filter((pin) => pinStatus(pin) !== "fixed").length;
  const saveText = saving ? (direct ? l.saving : l.sending) : fillText(direct ? l.saveN : l.sendN, { n: num(going.length) });
  const figureItem = figureFor ? byId.get(figureFor) : undefined;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">{heading}</div>
        <button type="button" onClick={save} disabled={saving} className={cn(filledButton, "max-sm:w-full")}>
          {direct ? <SaveIcon aria-hidden="true" className="size-[18px]" /> : <SendIcon aria-hidden="true" className="size-[18px]" />}
          {saveText}
        </button>
      </div>
      {steps}
      {readingNote && <p className="rounded-[10px] border bg-muted/40 px-4 py-2.5 text-[15px]">{readingNote}</p>}

      <div role="group" aria-label={l.groupsLabel} className="grid grid-cols-3 gap-2 sm:gap-3">
        {groups.map((entry) => {
          const on = group === entry.key;
          return (
            <button
              key={entry.key}
              type="button"
              aria-pressed={on}
              onClick={() => setGroup(entry.key)}
              className={cn(
                "flex min-h-11 flex-col items-start rounded-[10px] border bg-card px-3 py-2.5 text-left transition-colors sm:px-4 sm:py-3 motion-reduce:transition-none",
                on ? "border-primary bg-primary/4" : "hover:border-primary",
                focusRing
              )}
            >
              <span className="flex flex-col sm:flex-row sm:items-baseline sm:gap-2">
                <span className="text-xl font-bold sm:text-2xl">{fillText(l.count, { n: num(entry.count) })}</span>
                <span className="text-sm font-semibold sm:text-base">{entry.label}</span>
              </span>
              <span className="hidden text-[13px] text-muted-foreground sm:block">{entry.hint}</span>
            </button>
          );
        })}
      </div>

      <div className="flex flex-col gap-3 rounded-[10px] border bg-muted/40 px-4 py-3">
        <div className="flex flex-wrap items-end gap-3">
          <b className="w-full text-sm text-muted-foreground lg:w-auto lg:self-center">{l.same}</b>
          <QbSelect
            className="min-w-[150px] flex-1"
            label={placeLabels.class}
            value={place.classId}
            onChange={(value) => {
              const subject = catalog.subjects.find((item) => item.classId === value);
              setPlace({ classId: value, subjectId: subject?.id ?? "", chapterId: subject?.chapters[0]?.id ?? "" });
            }}
            options={catalog.classes.map((item) => ({ value: item.id, label: item.name }))}
          />
          <QbSelect
            className="min-w-[150px] flex-1"
            label={placeLabels.subject}
            value={place.subjectId}
            onChange={(value) => {
              const subject = subjects.find((item) => item.id === value);
              setPlace({ ...place, subjectId: value, chapterId: subject?.chapters[0]?.id ?? "" });
            }}
            options={subjects.map((item) => ({ value: item.id, label: item.name }))}
          />
          <QbSelect
            className="min-w-[180px] flex-[2]"
            label={placeLabels.chapter}
            value={place.chapterId}
            onChange={(value) => setPlace({ ...place, chapterId: value })}
            options={chapters.map((item) => ({ value: item.id, label: item.name }))}
          />
          <button
            type="button"
            className={cn(outlineButton, "max-lg:w-full")}
            aria-expanded={activePin?.targetId === BATCH}
            onClick={() => placeNibir(BATCH, fillText(l.batchName, { n: num(items.length) }), undefined, true)}
          >
            <NibirFace className="size-6" />
            {l.batchNibir}
          </button>
        </div>
        {activePin?.targetId === BATCH && (
          <div className="overflow-hidden rounded-[10px] border bg-card">
            {talk(BATCH, l.batchEmpty, l.batchPlaceholder)}
            {batchChange && (
              <div className="flex flex-col gap-2 border-t px-3 py-2.5">
                <div className="flex flex-wrap gap-2">
                  <button type="button" className={outlineButton} aria-expanded={showWhich} onClick={() => setShowWhich((value) => !value)}>
                    {l.which}
                  </button>
                  <button
                    type="button"
                    className={outlineButton}
                    onClick={() => {
                      setEdits((all) => {
                        const next = { ...all };
                        for (const id of batchChange.ids) {
                          const before = batchChange.before[id];
                          if (before) next[id] = before;
                          else delete next[id];
                        }
                        return next;
                      });
                      setBatchChange(null);
                      showQbToast(l.undone);
                    }}
                  >
                    <Undo2Icon aria-hidden="true" className="size-[18px]" />
                    {l.undoBatch}
                  </button>
                </div>
                {showWhich && (
                  <p className="text-sm">
                    {fillText(l.whichList, {
                      list: batchChange.ids.map((id) => byId.get(id)?.noText ?? "").join(", "),
                    })}
                  </p>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {settings.showPins && aiPins.length > 0 && (
        <section aria-labelledby="qb-ai-pins" className="flex flex-col gap-2.5 rounded-[10px] border bg-card px-4 py-3.5">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <h2 id="qb-ai-pins" className="font-bold">
              {fillText(l.pinsTitle, { n: num(aiPins.length) })}
            </h2>
            <span className="text-sm text-muted-foreground">{fillText(l.pinsOpen, { n: num(openPins) })}</span>
            <QbTick checked={hideDone} onChange={setHideDone} className="ml-auto text-sm">
              {l.hideDone}
            </QbTick>
          </div>
          <ul aria-label={l.pinsLabel} className="flex flex-col gap-1.5">
            {shownPins.map((pin) => {
              const status = pinStatus(pin);
              return (
                <li key={pin.targetId}>
                  <button
                    type="button"
                    onClick={() => {
                      openNibir(pin.targetId);
                      document.querySelector(`[data-nibir-target="${pin.targetId}"]`)?.scrollIntoView({ block: "center" });
                    }}
                    className={cn("flex min-h-11 w-full flex-wrap items-center gap-x-3 gap-y-1 rounded-[10px] border px-3 py-2 text-left hover:border-primary", focusRing)}
                  >
                    <span className="inline-flex items-center gap-1 rounded-full bg-foreground py-0.5 pr-2.5 pl-1 text-[13px] font-bold text-background">
                      <NibirFace className="size-5" />
                      <span className="sr-only">{fillText(l.pinN, { n: "" })}</span>
                      {num(pin.n)}
                    </span>
                    <span className="min-w-0 flex-1 text-[15px] font-semibold">{pin.label}</span>
                    <span
                      className={cn(
                        "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold",
                        status === "fixed" && "bg-success/12 text-success",
                        status === "answered" && "bg-primary/10 text-primary",
                        (status === "thinking" || status === "waiting") && "bg-muted text-muted-foreground"
                      )}
                    >
                      {status === "fixed" && <CheckIcon aria-hidden="true" className="size-3.5" />}
                      {status === "fixed" ? l.pinFixed : status === "answered" ? l.pinAnswered : status === "thinking" ? l.pinThinking : l.pinWaiting}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          <p className="text-[13px] text-muted-foreground">{l.pinsNote}</p>
        </section>
      )}

      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <section
          id="qb-ai-source"
          aria-labelledby="qb-ai-source-title"
          className="order-last flex scroll-mt-24 flex-col gap-3 rounded-[10px] border bg-card px-4 py-3.5 lg:sticky lg:order-none lg:top-4 lg:max-h-[calc(100dvh-2rem)] lg:overflow-y-auto"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 id="qb-ai-source-title" className="font-bold">
              {l.source}
            </h2>
            <div className="flex items-center gap-1">
              <button
                type="button"
                aria-label={l.prev}
                disabled={page <= pageFrom}
                onClick={() => setPage((value) => value - 1)}
                className={cn("inline-flex size-11 items-center justify-center rounded-[10px] border disabled:opacity-40", focusRing)}
              >
                <ChevronLeftIcon aria-hidden="true" className="size-5" />
              </button>
              <span className="min-w-16 text-center text-sm font-semibold" aria-live="polite">
                {fillText(l.page, { n: num(page), total: num(pageTo) })}
              </span>
              <button
                type="button"
                aria-label={l.next}
                disabled={page >= pageTo}
                onClick={() => setPage((value) => value + 1)}
                className={cn("inline-flex size-11 items-center justify-center rounded-[10px] border disabled:opacity-40", focusRing)}
              >
                <ChevronRightIcon aria-hidden="true" className="size-5" />
              </button>
              <button
                type="button"
                aria-label={l.zoom}
                onClick={() => setZoom(true)}
                className={cn("inline-flex size-11 items-center justify-center rounded-[10px] border", focusRing)}
              >
                <MaximizeIcon aria-hidden="true" className="size-[18px]" />
              </button>
            </div>
          </div>
          {pageView(false)}
        </section>

        <section
          aria-label={l.listLabel}
          tabIndex={0}
          className={cn("flex min-w-0 flex-col gap-3 rounded-[10px] lg:max-h-[calc(100dvh-2rem)] lg:overflow-y-auto lg:p-1", focusRing)}
        >
          {items.length === 0 ? (
            <p className="rounded-[10px] border border-dashed px-4 py-6 text-center text-muted-foreground">{l.empty}</p>
          ) : group === "doubt" ? (
            <>
              <h2 className="text-lg font-bold">{fillText(l.doubtTitle, { n: num(doubts.length) })}</h2>
              {doubts.length === 0 ? (
                <p className="rounded-[10px] border border-dashed px-4 py-4 text-[15px] text-muted-foreground">{l.noneDoubt}</p>
              ) : (
                <ul className="flex flex-col gap-3">{doubts.map((item) => card(item))}</ul>
              )}
              {oks.length > 0 && (
                <>
                  <h2 className="mt-2 text-lg font-bold">{fillText(l.okTitle, { n: num(oks.length) })}</h2>
                  <p className="-mt-2 text-sm text-muted-foreground">{l.okListHint}</p>
                  {rows(oks.slice(0, okShown), l.okListLabel)}
                  {oks.length > okShown && (
                    <button type="button" className={cn(outlineButton, "self-start")} onClick={() => setOkShown(oks.length)}>
                      {fillText(l.moreRows, { n: num(oks.length - okShown) })}
                    </button>
                  )}
                </>
              )}
            </>
          ) : group === "ok" ? (
            <>
              <h2 className="text-lg font-bold">{fillText(l.okTitle, { n: num(oks.length) })}</h2>
              <p className="-mt-2 text-sm text-muted-foreground">{l.okListHint}</p>
              {rows(oks, l.okListLabel)}
            </>
          ) : (
            <>
              <h2 className="text-lg font-bold">{fillText(l.allTitle, { n: num(items.length) })}</h2>
              {rows(sorted, l.all)}
            </>
          )}
        </section>
      </div>

      <QbAiDialog open={zoom} onClose={() => setZoom(false)} title={fillText(l.zoomTitle, { n: num(page) })} closeLabel={l.close} wide>
        {pageView(true)}
      </QbAiDialog>

      {figureItem && (
        <QbAiFigure
          key={figureItem.id}
          open
          onClose={() => setFigureFor(null)}
          onPlace={() => {
            setFigFixed((set) => toggle(set, figureItem.id, true));
            setFigureFor(null);
            showQbToast(fillText(figure.placed, { n: figureItem.noText }));
          }}
          questionText={`${figureItem.noText}। ${figureItem.text.replace(/<[^>]+>/g, " ")}`}
          labels={figure}
        />
      )}

      <QbAiDialog
        open={done !== null}
        onClose={closeDone}
        title={done ? fillText(done.mode === "saved" ? l.doneSavedTitle : l.doneSentTitle, { n: num(done.saved) }) : ""}
        description={done ? (done.mode === "saved" ? l.doneSavedBody : l.doneSentBody) : undefined}
        closeLabel={l.close}
        icon={<CheckCircle2Icon aria-hidden="true" className="size-9 shrink-0 text-success" />}
      >
        {done && (
          <>
            {(done.removed > 0 || done.left > 0) && (
              <ul className="flex flex-col gap-1 text-[15px]">
                {done.removed > 0 && <li>{fillText(l.doneRemoved, { n: num(done.removed) })}</li>}
                {done.left > 0 && <li className="font-semibold text-primary">{fillText(l.doneLeft, { n: num(done.left) })}</li>}
              </ul>
            )}
            <div className="flex flex-wrap justify-end gap-2">
              <Link href={hrefs.more} className={outlineButton}>
                {l.morePages}
              </Link>
              <Link href={hrefs.questions} className={filledButton}>
                {direct ? l.seeQuestions : l.seeMine}
              </Link>
            </div>
          </>
        )}
      </QbAiDialog>
    </div>
  );
}

function MenuItem({ icon, danger = false, onSelect, children }: { icon: ReactNode; danger?: boolean; onSelect: () => void; children: ReactNode }) {
  return (
    <DropdownMenu.Item
      onSelect={onSelect}
      className={cn(
        "flex min-h-11 cursor-pointer items-center gap-2.5 rounded-lg px-3 text-[15px] outline-none data-highlighted:bg-muted",
        danger && "text-destructive"
      )}
    >
      {icon}
      {children}
    </DropdownMenu.Item>
  );
}
