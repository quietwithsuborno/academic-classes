"use client";

import { useEffect, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ChevronDownIcon, ChevronUpIcon, FileTextIcon, PrinterIcon, RefreshCwIcon, XIcon } from "lucide-react";
import { focusRing, outlineButton } from "@/components/common/buttons";
import { NibirTarget, type NibirTargetLabels } from "@/components/question-bank/nibir-target";
import { getNibir, getServerNibir, settleNibirProposal, subscribeNibir } from "@/components/question-bank/nibir-store";
import { QbRow, QbRows } from "@/components/question-bank/qb-rows";
import { showQbToast } from "@/components/question-bank/qb-toast";
import { QbNibirChange, QbNibirTalk, type QbNibirLabels } from "@/components/qb-write/qb-nibir-talk";
import { qbSavePaper } from "@/lib/mock-data/question-bank-papers-actions";
import { qbPlainText } from "@/lib/qb-diff";
import { qbAnswerCount, qbReplacement, qbRepickSection, qbSetOrder, QB_DIFFICULTIES } from "@/lib/qb-paper";
import type { QbDifficulty, QbPaper, QbPaperQuestion, QbPaperSection } from "@/lib/types";
import { cn } from "@/lib/utils";
import { QbTick } from "./qb-paper-fields";
import { fillText, toDigits } from "./qb-paper-format";
import { QbPaperPage, qbPaperPages, type QbPaperPreviewLabels, type QbPaperView } from "./qb-paper-preview";
import { QbPaperSortable } from "./qb-paper-sortable";

export type QbPaperBuilderLabels = {
  /** "MCQ ({n}টি)" */
  sectionTitle: string;
  /** "সৃজনশীল ({n}টি, উত্তর দিতে হবে {a}টি)" */
  sectionTitleAnswer: string;
  sectionsLabel: string;
  dragHint: string;
  repick: string;
  /** "{n} নম্বর প্রশ্ন সরান (↑/↓ দিয়েও)" */
  handle: string;
  replace: string;
  /** "{n} নম্বর প্রশ্ন বদলে দিন" */
  replaceLabel: string;
  /** "{n} নম্বর প্রশ্ন বাদ দিন" */
  removeLabel: string;
  replaced: string;
  /** "আরও {n}টি দেখুন" */
  showMore: string;
  showLess: string;
  emptySection: string;
  preview: string;
  prevPage: string;
  nextPage: string;
  /** "পাতা {n} / {total}" */
  pageOf: string;
  setLabel: string;
  nibirHint: string;
  answerKey: string;
  sets: string;
  toasts: {
    replaced: string;
    removed: string;
    repicked: string;
    /** নিয়মে যত চাওয়া তত প্রশ্ন নেই (যেমন আগের পরীক্ষার প্রশ্ন বাদ দিলে): "এই নিয়মে {n}টি প্রশ্ন পাওয়া গেল, চাওয়া ছিল {need}টি" */
    repickShort: string;
    none: string;
    saveError: string;
    kept: string;
    reverted: string;
  };
  /** নিবিড়ের mock উত্তর: "{n} নম্বর বদলে দিলাম: “{text}” ({level}, {chapter})। তালিকাতেও বদলেছে।" */
  nibirReply: string;
  nibirNone: string;
  /** চাওয়া কঠিনতার প্রশ্ন নেই: "{level} প্রশ্ন আর নেই, তাই {n} নম্বরে দিলাম: “{text}” ({chapter})। তালিকাতেও বদলেছে।" */
  nibirReplyOther: string;
  /** প্রিভিউয়ের কথার box খালি থাকলে */
  nibirEmpty: string;
  /** "প্রিভিউ, {type} {n}" */
  nibirName: string;
  keep: string;
  revert: string;
  difficulty: Record<QbDifficulty, string>;
  /** "{board} {year}" */
  boardTag: string;
};

type Props = {
  paper: QbPaper;
  pool: QbPaperQuestion[];
  mine: string[];
  labels: QbPaperBuilderLabels;
  preview: QbPaperPreviewLabels;
  nibir: QbNibirLabels & { place: string; open: string; dropHere: string };
  chapterNames: Record<string, string>;
  boardNames: Record<string, string>;
  subjectName: string;
  /** পরীক্ষার সময়, লেখা ("২ ঘণ্টা ৩৫ মিনিট") */
  duration: string;
  digits: string;
  settings: { rowsShownFirst: number; showMeta: boolean; showBoard: boolean; showAnswerKey: boolean; showSets: boolean; showNibir: boolean };
  /** উপরের বোতামগুলো (server-এ বানানো) — প্রিন্ট বোতাম এখানে, কারণ `window.print` */
  header: { print: string; word: string | null; pdf: string | null; wordToast: string; pdfToast: string };
  /** প্রকাশের পাতা থেকে "প্রিন্টও করুন" */
  autoPrint: boolean;
  cleanHref: string;
  /** উপরের বোতামের আগে (নিয়ম বদলান) আর পরে (অনলাইন পরীক্ষায় দিন) */
  lead: React.ReactNode;
  actions: React.ReactNode;
  /** h1 (server-এ) */
  heading: React.ReactNode;
  /** h1-এর নিচে: "{title} · {n}টি প্রশ্ন · পূর্ণমান {m}" (বাদ দিলে সাথে সাথে বদলায়, তাই এখানে) */
  subline: string;
  /** অনলাইন পরীক্ষার অবস্থা (server-এ), না থাকলে null */
  examNote: React.ReactNode;
};

type Pending = { targetId: string; section: number; oldId: string; newId: string };

// Q-07 প্রশ্নপত্র (spec §৯, wireframe Q07-Paper / Q07-Pin)।
// - বাঁয়ে অংশগুলো জায়গায় খোলা সারি (একবারে একটা, D-251): হাতল টেনে ক্রম, "বদলে দিন", ×, "সব আবার বাছুন"।
// - ডানে প্রিভিউ: ছাপার মতো পাতা, পাতা বদলের বোতাম; সেট ক/খ চালু থাকলে সেট বাছা।
// - নিবিড়কে প্রিভিউয়ের প্রশ্নে বসালে (টেনে বা ঘর বাছার মোডে) প্রিভিউয়ের নিচে কথার box; চাইলে প্রশ্নটা বদলে দেয়,
//   বদলটা সাথে সাথে তালিকা আর প্রিভিউতে দেখায়, "আগেরটাই রাখুন" চাপলে ফেরে (wireframe Q07-Pin)।
// - প্রতিটা বদল server action-এ রাখা (mock cookie); এখানকার state-ই দেখানোর উৎস।
// - প্রিন্ট: সব পাতা (সেট থাকলে দুই সেট) একটা লুকানো অংশে, `@media print`-এ শুধু সেটা।
export function QbPaperBuilder(props: Props) {
  const { paper, pool, mine, labels: l, preview, digits, settings } = props;
  const router = useRouter();
  const [sections, setSections] = useState(paper.sections);
  const [answerKey, setAnswerKey] = useState(paper.answerKey);
  const [sets, setSets] = useState(paper.sets);
  const [seen, setSeen] = useState<string[]>([]);
  const [expanded, setExpanded] = useState<number[]>([]);
  const [pageState, setPage] = useState(0);
  const [set, setSet] = useState(0);
  const [repicks, setRepicks] = useState(1);
  const [pending, setPending] = useState<Pending | null>(null);
  const lastSwap = useRef<{ question: QbPaperQuestion; n: number; wanted?: QbDifficulty } | null>(null);
  const [, startSaving] = useTransition();
  const nibir = useSyncExternalStore(subscribeNibir, getNibir, getServerNibir);
  const byId = new Map(pool.map((question) => [question.id, question]));
  const n = (value: number) => toDigits(value, digits);
  const typeName = (type: string) => preview.types[type] ?? type;

  // প্রকাশের পাতার "প্রিন্টও করুন": একবার প্রিন্ট, তারপর URL থেকে `?print` বাদ
  useEffect(() => {
    if (!props.autoPrint) return;
    window.print();
    router.replace(props.cleanHref, { scroll: false });
  }, [props.autoPrint, props.cleanHref, router]);

  const persist = (next: QbPaperSection[], key = answerKey, setsOn = sets) => {
    startSaving(async () => {
      const result = await qbSavePaper(next, key, setsOn);
      if (!result.ok) showQbToast(l.toasts.saveError);
    });
  };
  const commit = (next: QbPaperSection[]) => {
    setSections(next);
    persist(next);
  };
  const inPaper = (list: QbPaperSection[]) => new Set(list.flatMap((section) => section.ids));

  // নিবিড়ের বদল দেখানো থাকলে (রাখা বা ফেরানোর আগে) তালিকা আর প্রিভিউ বদলসহ
  const pendingPin = pending ? nibir.pins.find((pin) => pin.targetId === pending.targetId) : null;
  const shown: QbPaperSection[] =
    pending && pendingPin?.proposal
      ? sections.map((section, index) =>
          index === pending.section ? { ...section, ids: section.ids.map((id) => (id === pending.oldId ? pending.newId : id)), replaced: [...section.replaced, pending.newId] } : section
        )
      : sections;

  const view: QbPaperView = { title: paper.title, subject: props.subjectName, duration: props.duration, sections: shown, answerKey: settings.showAnswerKey && answerKey };
  const pages = qbPaperPages(view, sets ? set : 0);
  const page = Math.min(pageState, pages.length - 1);

  const swap = (sectionIndex: number, id: string) => {
    const question = byId.get(id);
    if (!question) return;
    const next = qbReplacement(question, paper.rules, pool, mine, new Set([...inPaper(sections), ...seen]));
    if (!next) {
      showQbToast(l.toasts.none);
      return;
    }
    setSeen((current) => [...current, id]);
    commit(
      sections.map((section, index) =>
        index === sectionIndex ? { ...section, ids: section.ids.map((item) => (item === id ? next.id : item)), replaced: [...section.replaced.filter((item) => item !== id), next.id] } : section
      )
    );
    showQbToast(l.toasts.replaced);
  };
  const remove = (sectionIndex: number, id: string) => {
    commit(sections.map((section, index) => (index === sectionIndex ? { ...section, ids: section.ids.filter((item) => item !== id), replaced: section.replaced.filter((item) => item !== id) } : section)));
    showQbToast(l.toasts.removed);
  };
  const repick = (sectionIndex: number) => {
    setRepicks((value) => value + 1);
    const ids = qbRepickSection(paper.rules, sections[sectionIndex], pool, mine, repicks * 7919 + sectionIndex);
    commit(sections.map((section, index) => (index === sectionIndex ? { ...section, ids, replaced: [] } : section)));
    const need = paper.rules.types.find((rule) => rule.type === sections[sectionIndex].type)?.count ?? ids.length;
    showQbToast(ids.length < need ? fillText(l.toasts.repickShort, { n: n(ids.length), need: n(need) }) : l.toasts.repicked);
  };
  const move = (sectionIndex: number, from: number, to: number) => {
    commit(
      sections.map((section, index) => {
        if (index !== sectionIndex) return section;
        const ids = [...section.ids];
        const [item] = ids.splice(from, 1);
        ids.splice(to, 0, item);
        return { ...section, ids };
      })
    );
  };

  // ---------- নিবিড় (প্রিভিউয়ের প্রশ্নে) ----------
  const activePin = nibir.pins.find((pin) => pin.targetId === nibir.activeTargetId && pin.inline && pin.targetId.startsWith("qp:"));
  const placeOf = (targetId: string) => {
    const [, sectionText, numberText] = targetId.split(":");
    return { section: Number(sectionText), n: Number(numberText) };
  };
  const levelIn = (said: string): QbDifficulty | undefined => {
    const text = said.toLowerCase();
    let best: { level: QbDifficulty; at: number } | undefined;
    for (const level of QB_DIFFICULTIES) {
      const at = text.lastIndexOf(l.difficulty[level].toLowerCase());
      if (at >= 0 && (!best || at > best.at)) best = { level, at };
    }
    return best?.level;
  };
  const makeProposal = (said: string) => {
    lastSwap.current = null;
    if (!activePin) return null;
    const place = placeOf(activePin.targetId);
    const section = sections[place.section];
    const oldId = section ? qbSetOrder(section.ids, sets ? set : 0)[place.n - 1] : undefined;
    const old = oldId ? byId.get(oldId) : undefined;
    if (!section || !old) return null;
    const wanted = levelIn(said);
    const next = qbReplacement(old, paper.rules, pool, mine, new Set([...inPaper(sections), ...seen]), wanted);
    if (!next) return null;
    setPending({ targetId: activePin.targetId, section: place.section, oldId: old.id, newId: next.id });
    lastSwap.current = { question: next, n: place.n, wanted };
    return { old: old.text, next: next.text };
  };
  const makeReply = () => {
    const swapInfo = lastSwap.current;
    if (!swapInfo) return l.nibirNone;
    // চাওয়া কঠিনতার প্রশ্ন না পেলে সেটা খোলাখুলি বলা
    const other = swapInfo.wanted && swapInfo.wanted !== swapInfo.question.difficulty;
    return fillText(other ? l.nibirReplyOther : l.nibirReply, {
      wanted: swapInfo.wanted ? l.difficulty[swapInfo.wanted] : "",
      n: n(swapInfo.n),
      text: qbPlainText(swapInfo.question.text),
      level: l.difficulty[swapInfo.question.difficulty],
      chapter: props.chapterNames[swapInfo.question.chapterId] ?? "",
    });
  };
  const keepNibir = () => {
    if (!pending) return;
    setSeen((current) => [...current, pending.oldId]);
    commit(shown);
    settleNibirProposal(pending.targetId);
    setPending(null);
    showQbToast(l.toasts.kept);
  };
  const revertNibir = () => {
    if (!pending) return;
    settleNibirProposal(pending.targetId);
    setPending(null);
    showQbToast(l.toasts.reverted);
  };

  const nibirLabels = (name: string): NibirTargetLabels => ({
    name,
    place: fillText(props.nibir.place, { field: name }),
    open: fillText(props.nibir.open, { field: name }),
    dropHere: props.nibir.dropHere,
  });
  const wrapQuestion = settings.showNibir
    ? (_id: string, number: number, section: number, content: React.ReactNode) => {
        const name = fillText(l.nibirName, { type: typeName(sections[section]?.type ?? ""), n: n(number) });
        return (
          <NibirTarget targetId={`qp:${section}:${number}`} labels={nibirLabels(name)} inline className="-m-1 p-1">
            {content}
          </NibirTarget>
        );
      }
    : undefined;

  const sectionTitle = (section: QbPaperSection) =>
    section.type === "cq" && section.answer !== null && section.answer < section.ids.length
      ? fillText(l.sectionTitleAnswer, { type: typeName(section.type), n: n(section.ids.length), a: n(qbAnswerCount({ count: section.ids.length, answer: section.answer })) })
      : fillText(l.sectionTitle, { type: typeName(section.type), n: n(section.ids.length) });

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3 print:hidden">
        <div className="min-w-0">
          {props.heading}
          <p className="mt-1 text-[15px] text-muted-foreground">
            {fillText(props.subline, {
              title: paper.title,
              n: n(sections.reduce((sum, section) => sum + section.ids.length, 0)),
              m: n(sections.reduce((sum, section) => sum + qbAnswerCount({ count: section.ids.length, answer: section.answer }) * section.marks, 0)),
            })}
          </p>
          {props.examNote}
        </div>
        <div className="flex flex-wrap gap-2">
          {props.lead}
          <button type="button" onClick={() => window.print()} className={outlineButton}>
            <PrinterIcon aria-hidden="true" className="size-[18px]" />
            {props.header.print}
          </button>
          {props.header.word && (
            <button type="button" onClick={() => showQbToast(props.header.wordToast)} className={outlineButton}>
              <FileTextIcon aria-hidden="true" className="size-[18px]" />
              {props.header.word}
            </button>
          )}
          {props.header.pdf && (
            <button
              type="button"
              onClick={() => {
                showQbToast(props.header.pdfToast);
                window.print();
              }}
              className={outlineButton}
            >
              <FileTextIcon aria-hidden="true" className="size-[18px]" />
              {props.header.pdf}
            </button>
          )}
          {props.actions}
        </div>
      </div>

      <div className="mt-5 grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] print:hidden">
        <QbRows label={l.sectionsLabel} defaultOpen="sec-0">
          {shown.map((section, sectionIndex) => {
            const all = expanded.includes(sectionIndex);
            const visible = all ? section.ids : section.ids.slice(0, settings.rowsShownFirst);
            const hidden = section.ids.length - visible.length;
            return (
              <QbRow key={section.type} id={`sec-${sectionIndex}`} title={sectionTitle(section)}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm text-muted-foreground">{l.dragHint}</p>
                  <button type="button" onClick={() => repick(sectionIndex)} className={outlineButton}>
                    <RefreshCwIcon aria-hidden="true" className="size-[18px]" />
                    {l.repick}
                  </button>
                </div>
                {section.ids.length === 0 ? (
                  <p className="text-sm text-muted-foreground">{l.emptySection}</p>
                ) : (
                  <QbPaperSortable
                    ids={visible}
                    onMove={(from, to) => move(sectionIndex, from, to)}
                    handleLabel={(index) => fillText(l.handle, { n: n(index + 1) })}
                    render={(id, index) => {
                      const question = byId.get(id);
                      if (!question) return null;
                      const number = n(index + 1);
                      return (
                        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-2 py-1">
                          <div className="min-w-0 flex-[1_1_240px]">
                            <p className="line-clamp-2 text-[15px]">
                              <b className="mr-1">{number}.</b>
                              {qbPlainText(question.text)}
                            </p>
                            <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[13px] text-muted-foreground">
                              {settings.showMeta && (
                                <span>
                                  {props.chapterNames[question.chapterId]} · {l.difficulty[question.difficulty]}
                                </span>
                              )}
                              {settings.showBoard && question.board && (
                                <span className="rounded-full border px-2">{fillText(l.boardTag, { board: props.boardNames[question.board] ?? question.board, year: question.year ? n(question.year) : "" }).trim()}</span>
                              )}
                              {section.replaced.includes(id) && <span className="rounded-full bg-primary/10 px-2 font-semibold text-primary">{l.replaced}</span>}
                            </p>
                          </div>
                          <div className="ml-auto flex items-center gap-1">
                            <button type="button" onClick={() => swap(sectionIndex, id)} aria-label={fillText(l.replaceLabel, { n: number })} className={cn(outlineButton, "px-3")}>
                              {l.replace}
                            </button>
                            <button
                              type="button"
                              onClick={() => remove(sectionIndex, id)}
                              aria-label={fillText(l.removeLabel, { n: number })}
                              className={cn("flex size-11 items-center justify-center rounded-[10px] hover:bg-muted", focusRing)}
                            >
                              <XIcon aria-hidden="true" className="size-5" />
                            </button>
                          </div>
                        </div>
                      );
                    }}
                  />
                )}
                {(hidden > 0 || all) && section.ids.length > settings.rowsShownFirst && (
                  <button
                    type="button"
                    aria-expanded={all}
                    onClick={() => setExpanded((current) => (all ? current.filter((item) => item !== sectionIndex) : [...current, sectionIndex]))}
                    className={cn("self-start rounded-md text-[15px] font-semibold text-primary hover:underline", focusRing)}
                  >
                    {all ? l.showLess : fillText(l.showMore, { n: n(hidden) })}
                  </button>
                )}
              </QbRow>
            );
          })}
        </QbRows>

        <section aria-labelledby="qp-preview" className="flex min-w-0 flex-col gap-3 xl:sticky xl:top-[100px]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="qp-preview" className="text-lg font-bold">
              {l.preview}
            </h2>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setPage(Math.max(0, page - 1))}
                disabled={page === 0}
                aria-label={l.prevPage}
                className={cn("flex size-11 items-center justify-center rounded-[10px] border bg-card hover:bg-muted disabled:opacity-40", focusRing)}
              >
                <ChevronUpIcon aria-hidden="true" className="size-5" />
              </button>
              <span aria-live="polite" className="min-w-24 text-center text-sm font-semibold">
                {fillText(l.pageOf, { n: n(page + 1), total: n(pages.length) })}
              </span>
              <button
                type="button"
                onClick={() => setPage(Math.min(pages.length - 1, page + 1))}
                disabled={page >= pages.length - 1}
                aria-label={l.nextPage}
                className={cn("flex size-11 items-center justify-center rounded-[10px] border bg-card hover:bg-muted disabled:opacity-40", focusRing)}
              >
                <ChevronDownIcon aria-hidden="true" className="size-5" />
              </button>
            </div>
          </div>
          {settings.showSets && sets && (
            <div role="group" aria-label={l.setLabel} className="flex gap-2">
              {[0, 1].map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={set === value}
                  onClick={() => {
                    setSet(value);
                    setPage(0);
                  }}
                  className={cn(
                    "min-h-11 rounded-full border px-4 text-[15px]",
                    set === value ? "border-foreground bg-foreground font-semibold text-background" : "bg-card hover:bg-muted",
                    focusRing
                  )}
                >
                  {fillText(preview.set, { set: preview.setLetters[value] })}
                </button>
              ))}
            </div>
          )}
          {settings.showNibir && <p className="text-[13px] text-muted-foreground">{l.nibirHint}</p>}
          <QbPaperPage view={view} blocks={pages[page]} pageNumber={page + 1} set={sets ? set : 0} sets={settings.showSets && sets} byId={byId} labels={preview} digits={digits} wrapQuestion={wrapQuestion} />
          {activePin && (
            <div className="overflow-hidden rounded-[10px] border bg-card">
              {pending && activePin.proposal && activePin.targetId === pending.targetId && (
                <QbNibirChange proposal={activePin.proposal} labels={{ ...props.nibir, keep: l.keep, revert: l.revert }} fallback={preview.figure} onKeep={keepNibir} onRevert={revertNibir} />
              )}
              <QbNibirTalk key={activePin.targetId} pin={activePin} labels={{ ...props.nibir, empty: l.nibirEmpty }} makeProposal={makeProposal} makeReply={makeReply} onClose={() => undefined} />
            </div>
          )}
          <div className="flex flex-col rounded-[10px] border bg-card px-4 py-1">
            {settings.showAnswerKey && (
              <QbTick
                checked={answerKey}
                onChange={(value) => {
                  setAnswerKey(value);
                  persist(sections, value, sets);
                }}
              >
                {l.answerKey}
              </QbTick>
            )}
            {settings.showSets && (
              <QbTick
                checked={sets}
                onChange={(value) => {
                  setSets(value);
                  setSet(0);
                  setPage(0);
                  persist(sections, answerKey, value);
                }}
              >
                {l.sets}
              </QbTick>
            )}
          </div>
        </section>
      </div>

      {/* প্রিন্ট: সব পাতা (সেট চালু থাকলে দুই সেট); পর্দায় লুকানো */}
      <style>{`@media print { body *:not(:has(#qb-print)):not(#qb-print):not(#qb-print *) { display: none !important; } #qb-print { display: block !important; } }`}</style>
      <div id="qb-print" className="hidden">
        {(sets && settings.showSets ? [0, 1] : [0]).flatMap((setIndex) =>
          qbPaperPages(view, setIndex).map((blocks, index) => (
            <QbPaperPage key={`${setIndex}-${index}`} view={view} blocks={blocks} pageNumber={index + 1} set={setIndex} sets={settings.showSets && sets} byId={byId} labels={preview} digits={digits} />
          ))
        )}
      </div>
    </>
  );
}
