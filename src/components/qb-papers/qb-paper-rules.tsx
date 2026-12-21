"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CircleAlertIcon, CircleCheckIcon, PlusIcon, XIcon } from "lucide-react";
import { filledButtonLg, focusRing, outlineButton } from "@/components/common/buttons";
import { qbCreatePaper } from "@/lib/mock-data/question-bank-papers-actions";
import { qbAnswerCount, qbPaperAvailability, qbPaperMarks, qbPaperMinutes, type QbPaperMinutes } from "@/lib/qb-paper";
import type { QbPaperQuestion, QbPaperRules, QbPaperTypeRule, QbQuestionType } from "@/lib/types";
import { cn } from "@/lib/utils";
import { QbChip, QbSelect, QbTick, qbInputClass } from "./qb-paper-fields";
import { fillText, formatQbDuration, toDigits, type QbDurationLabels } from "./qb-paper-format";
import { QbPaperMix, type QbPaperMixLabels } from "./qb-paper-mix";

export type QbPaperCatalog = {
  classes: { id: string; name: string }[];
  subjects: { id: string; classId: string; name: string; chapters: { id: string; name: string; topics: { id: string; name: string }[] }[] }[];
};

export type QbPaperRulesLabels = {
  from: string;
  className: string;
  subject: string;
  chapters: string;
  chaptersHint: string;
  topics: string;
  topicsHint: string;
  allTopics: string;
  kinds: string;
  addType: string;
  count: string;
  marks: string;
  answer: string;
  removeType: string;
  more: string;
  boardFirst: string;
  eachTopic: string;
  skipMine: string;
  moreHint: string;
  summary: string;
  totalQuestions: string;
  fullMarks: string;
  /** "MCQ {a} + সৃজনশীল {b}" ভাঙার এক অংশ: "{type} {n}" */
  marksPart: string;
  time: string;
  inBank: string;
  /** "{type} {n}টি" */
  bankPart: string;
  enough: string;
  /** "{type}: লাগবে {need}টি, আছে {have}টি" */
  short: string;
  noChapter: string;
  title: string;
  titlePlaceholder: string;
  /** "অর্ধবার্ষিক পরীক্ষা, {subject}" */
  defaultTitle: string;
  build: string;
  building: string;
  error: string;
  types: Record<string, string>;
  duration: QbDurationLabels;
  mix: QbPaperMixLabels;
  /** "{n}টি" */
  pieces: string;
};

type Props = {
  labels: QbPaperRulesLabels;
  catalog: QbPaperCatalog;
  pool: QbPaperQuestion[];
  mine: string[];
  initial: QbPaperRules;
  initialTitle: string;
  addableTypes: readonly QbQuestionType[];
  minutes: QbPaperMinutes;
  showMix: boolean;
  showBankCount: boolean;
  showTopics: boolean;
  digits: string;
  /** বানানো হলে কোথায় যাবে */
  doneHref: string;
};

// Q-07 নিয়মের পাতা (spec §৯, wireframe Q07-Rules)। বাঁয়ে "কোথা থেকে" আর "কেমন প্রশ্ন", ডানে sticky সারাংশ।
// সারাংশের হিসাব (মোট, পূর্ণমান, সময়, bank-এ আছে কিনা) এখানেই `lib/qb-paper`-এর একই function দিয়ে; বানানো server-এ।
export function QbPaperRulesForm(props: Props) {
  const { labels: l, catalog, pool, mine, digits } = props;
  const router = useRouter();
  const [rules, setRules] = useState<QbPaperRules>(props.initial);
  const [title, setTitle] = useState<string | null>(props.initialTitle || null);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const n = (value: number) => toDigits(value, digits);
  const typeName = (type: string) => l.types[type] ?? type;

  const subjects = catalog.subjects.filter((item) => item.classId === rules.classId);
  const subject = catalog.subjects.find((item) => item.id === rules.subjectId);
  const chosenChapters = subject?.chapters.filter((chapter) => rules.chapterIds.includes(chapter.id)) ?? [];
  const shownTitle = title ?? fillText(l.defaultTitle, { subject: subject?.name ?? "" });

  const update = (change: Partial<QbPaperRules>) => {
    setError("");
    setRules((current) => ({ ...current, ...change }));
  };
  const chooseSubject = (subjectId: string) => {
    const next = catalog.subjects.find((item) => item.id === subjectId);
    update({ subjectId, chapterIds: next?.chapters.map((chapter) => chapter.id) ?? [], topicIds: [] });
  };
  const toggle = (list: string[], id: string) => (list.includes(id) ? list.filter((item) => item !== id) : [...list, id]);
  const setType = (index: number, change: Partial<QbPaperTypeRule>) =>
    update({ types: rules.types.map((rule, i) => (i === index ? { ...rule, ...change } : rule)) });

  const availability = qbPaperAvailability(rules, pool, mine);
  const short = availability.filter((item) => item.have < item.need);
  const total = rules.types.reduce((sum, rule) => sum + rule.count, 0);
  const marks = qbPaperMarks(rules.types);
  const time = qbPaperMinutes(rules.types, props.minutes);
  const unused = props.addableTypes.filter((type) => !rules.types.some((rule) => rule.type === type));
  const canBuild = rules.chapterIds.length > 0 && rules.types.length > 0 && short.length === 0 && shownTitle.trim() !== "";

  const build = () => {
    if (!canBuild || pending) return;
    startTransition(async () => {
      const result = await qbCreatePaper(rules, shownTitle);
      if (result.ok) {
        router.push(props.doneHref);
        router.refresh();
      } else if (result.reason === "short") {
        setError(result.short.map((item) => fillText(l.short, { type: typeName(item.type), need: n(item.need), have: n(item.have) })).join(" "));
      } else {
        setError(l.error);
      }
    });
  };

  const countOptions = (max: number) => Array.from({ length: max }, (_, i) => ({ value: String(i + 1), label: n(i + 1) }));
  const markOptions = [0.5, 1, 2, 3, 4, 5, 10, 15, 20].map((value) => ({ value: String(value), label: n(value) }));

  return (
    <div className="mt-5 grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-6">
      <div className="flex min-w-0 flex-col gap-4">
        <section aria-labelledby="qp-from" className="flex flex-col gap-4 rounded-[10px] border bg-card p-4 lg:p-5">
          <h2 id="qp-from" className="text-lg font-bold">
            {l.from}
          </h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <QbSelect
              label={l.className}
              value={rules.classId}
              onChange={(classId) => {
                const first = catalog.subjects.find((item) => item.classId === classId);
                update({ classId, subjectId: first?.id ?? "", chapterIds: first?.chapters.map((chapter) => chapter.id) ?? [], topicIds: [] });
              }}
              options={catalog.classes.filter((item) => catalog.subjects.some((s) => s.classId === item.id)).map((item) => ({ value: item.id, label: item.name }))}
            />
            <QbSelect label={l.subject} value={rules.subjectId} onChange={chooseSubject} options={subjects.map((item) => ({ value: item.id, label: item.name }))} />
          </div>
          <fieldset className="flex flex-col gap-2">
            <legend className="text-sm font-semibold">{l.chapters}</legend>
            <p className="text-[13px] text-muted-foreground">{l.chaptersHint}</p>
            <div className="mt-1 flex flex-wrap gap-2">
              {subject?.chapters.map((chapter) => (
                <QbChip
                  key={chapter.id}
                  pressed={rules.chapterIds.includes(chapter.id)}
                  onClick={() => {
                    const chapterIds = toggle(rules.chapterIds, chapter.id);
                    const topics = new Set(subject.chapters.filter((item) => chapterIds.includes(item.id)).flatMap((item) => item.topics.map((t) => t.id)));
                    update({ chapterIds, topicIds: rules.topicIds.filter((id) => topics.has(id)) });
                  }}
                >
                  {chapter.name}
                </QbChip>
              ))}
            </div>
            {rules.chapterIds.length === 0 && <p className="text-sm font-semibold text-destructive">{l.noChapter}</p>}
          </fieldset>
          {props.showTopics && chosenChapters.length > 0 && (
            <fieldset className="flex flex-col gap-2">
              <legend className="text-sm font-semibold">{l.topics}</legend>
              <p className="text-[13px] text-muted-foreground">{l.topicsHint}</p>
              <div className="mt-1 flex flex-wrap gap-2">
                <QbChip pressed={rules.topicIds.length === 0} onClick={() => update({ topicIds: [] })}>
                  {l.allTopics}
                </QbChip>
                {chosenChapters.flatMap((chapter) =>
                  chapter.topics.map((topic) => (
                    <QbChip key={topic.id} pressed={rules.topicIds.includes(topic.id)} onClick={() => update({ topicIds: toggle(rules.topicIds, topic.id) })}>
                      {topic.name}
                    </QbChip>
                  ))
                )}
              </div>
            </fieldset>
          )}
        </section>

        <section aria-labelledby="qp-kinds" className="flex flex-col gap-4 rounded-[10px] border bg-card p-4 lg:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="qp-kinds" className="text-lg font-bold">
              {l.kinds}
            </h2>
            {unused.length > 0 && (
              <button
                type="button"
                onClick={() => update({ types: [...rules.types, { type: unused[0], count: 5, marks: unused[0] === "cq" ? 10 : 1, answer: unused[0] === "cq" ? 5 : null }] })}
                className={outlineButton}
              >
                <PlusIcon aria-hidden="true" className="size-[18px]" />
                {l.addType}
              </button>
            )}
          </div>
          <ul className="flex flex-col gap-2">
            {rules.types.map((rule, index) => (
              <li key={rule.type} className="flex flex-wrap items-end gap-x-3 gap-y-2 rounded-[10px] border bg-background p-3">
                <QbSelect
                  label={l.kinds}
                  hideLabel
                  value={rule.type}
                  onChange={(type) =>
                    setType(index, { type: type as QbQuestionType, answer: type === "cq" ? Math.min(5, rule.count) : null, marks: type === "cq" ? 10 : rule.marks === 10 ? 1 : rule.marks })
                  }
                  options={[rule.type, ...unused].map((type) => ({ value: type, label: typeName(type) }))}
                  className="flex-[1_1_150px]"
                />
                <QbSelect
                  label={l.count}
                  value={String(rule.count)}
                  onChange={(value) => setType(index, { count: Number(value), answer: rule.answer === null ? null : Math.min(rule.answer, Number(value)) })}
                  options={countOptions(50)}
                  className="w-[92px]"
                />
                <QbSelect label={l.marks} value={String(rule.marks)} onChange={(value) => setType(index, { marks: Number(value) })} options={markOptions} className="w-[92px]" />
                {rule.type === "cq" && (
                  <QbSelect
                    label={l.answer}
                    value={String(qbAnswerCount(rule))}
                    onChange={(value) => setType(index, { answer: Number(value) })}
                    options={countOptions(rule.count)}
                    className="w-[124px]"
                  />
                )}
                <button
                  type="button"
                  onClick={() => update({ types: rules.types.filter((_, i) => i !== index) })}
                  disabled={rules.types.length === 1}
                  aria-label={fillText(l.removeType, { type: typeName(rule.type) })}
                  className={cn("ml-auto flex size-11 items-center justify-center rounded-[10px] hover:bg-muted disabled:opacity-40", focusRing)}
                >
                  <XIcon aria-hidden="true" className="size-5" />
                </button>
              </li>
            ))}
          </ul>
          {props.showMix && <QbPaperMix mix={rules.mix} onChange={(mix) => update({ mix })} labels={l.mix} digits={digits} />}
          <fieldset className="flex flex-col">
            <legend className="mb-1 text-sm font-semibold">{l.more}</legend>
            <QbTick checked={rules.boardFirst} onChange={(boardFirst) => update({ boardFirst })}>
              {l.boardFirst}
            </QbTick>
            <QbTick checked={rules.eachTopic} onChange={(eachTopic) => update({ eachTopic })}>
              {l.eachTopic}
            </QbTick>
            <QbTick checked={rules.skipMine} onChange={(skipMine) => update({ skipMine })}>
              {l.skipMine}
            </QbTick>
            <p className="mt-1 text-[13px] text-muted-foreground">{l.moreHint}</p>
          </fieldset>
        </section>
      </div>

      <section aria-labelledby="qp-summary" className="flex flex-col gap-3 rounded-[10px] border bg-card p-4 lg:sticky lg:top-[100px] lg:p-5">
        <h2 id="qp-summary" className="text-lg font-bold">
          {l.summary}
        </h2>
        <dl className="flex flex-col gap-2 text-[15px]">
          <div className="flex justify-between gap-3">
            <dt className="text-muted-foreground">{l.totalQuestions}</dt>
            <dd className="font-semibold">{fillText(l.pieces, { n: n(total) })}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-muted-foreground">{l.fullMarks}</dt>
            <dd className="text-right">
              <b>{n(marks)}</b>
              {rules.types.length > 1 && (
                <span className="block text-[13px] text-muted-foreground">
                  {rules.types.map((rule) => fillText(l.marksPart, { type: typeName(rule.type), n: n(qbAnswerCount(rule) * rule.marks) })).join(" + ")}
                </span>
              )}
            </dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-muted-foreground">{l.time}</dt>
            <dd className="font-semibold">{formatQbDuration(time, l.duration, digits)}</dd>
          </div>
          {props.showBankCount && (
            <div className="flex justify-between gap-3">
              <dt className="text-muted-foreground">{l.inBank}</dt>
              <dd className="text-right">{availability.map((item) => fillText(l.bankPart, { type: typeName(item.type), n: n(item.have) })).join(", ")}</dd>
            </div>
          )}
        </dl>
        <p
          role="status"
          className={cn(
            "flex items-start gap-2 rounded-[10px] px-3 py-2 text-sm",
            short.length === 0 && rules.chapterIds.length > 0 ? "bg-success/10" : "bg-destructive/10 text-destructive"
          )}
        >
          {short.length === 0 && rules.chapterIds.length > 0 ? (
            <>
              <CircleCheckIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-success" />
              {l.enough}
            </>
          ) : (
            <>
              <CircleAlertIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
              {rules.chapterIds.length === 0
                ? l.noChapter
                : short.map((item) => fillText(l.short, { type: typeName(item.type), need: n(item.need), have: n(item.have) })).join(" ")}
            </>
          )}
        </p>
        <label className="flex flex-col gap-1.5 text-sm font-semibold">
          {l.title}
          <input value={shownTitle} onChange={(event) => setTitle(event.target.value)} placeholder={l.titlePlaceholder} maxLength={120} className={cn(qbInputClass, "font-normal")} />
        </label>
        {error && (
          <p role="alert" className="text-sm font-semibold text-destructive">
            {error}
          </p>
        )}
        <button type="button" onClick={build} disabled={!canBuild || pending} className={cn(filledButtonLg, "w-full")}>
          {pending ? l.building : l.build}
        </button>
      </section>
    </div>
  );
}
