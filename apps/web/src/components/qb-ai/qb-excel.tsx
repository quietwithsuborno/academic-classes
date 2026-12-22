"use client";

import { useRef, useState, useTransition, type DragEvent, type ReactNode } from "react";
import Link from "next/link";
import { CheckCircle2Icon, CheckIcon, ChevronLeftIcon, ChevronRightIcon, DownloadIcon, FileSpreadsheetIcon, ListChecksIcon, SendIcon, PlusIcon, AlertTriangleIcon } from "lucide-react";
import { filledButton, filledButtonLg, focusRing, outlineButton } from "@/components/common/buttons";
import { QbSelect, qbInputClass } from "@/components/qb-papers/qb-paper-fields";
import { QbRow, QbRows } from "@/components/question-bank/qb-rows";
import { showQbToast } from "@/components/question-bank/qb-toast";
import { QbRichView } from "@/components/qb-write/qb-rich-view";
import { qbExcelAdd } from "@/lib/mock-data/question-bank-ai-actions";
import type { QbCatalog } from "@/lib/types";
import { cn } from "@/lib/utils";
import { QbAiDialog } from "./qb-ai-dialog";
import { QbAiSteps } from "./qb-ai-steps";
import { fillText, toDigits } from "./qb-ai-text";
import {
  QB_EXCEL_BANK,
  QB_EXCEL_SAMPLE_CQ,
  QB_EXCEL_SAMPLE_MCQ,
  qbExcelMath,
  qbExcelMockTable,
  qbExcelProblem,
  qbExcelRows,
  qbExcelSeenBefore,
  qbParseCsv,
  qbToCsv,
  type QbExcelProblem,
  type QbExcelRow,
} from "./qb-excel-data";

export type QbExcelText = {
  steps: string[];
  check: string;
  checking: string;
  drop: string;
  dropHint: string;
  choose: string;
  notFile: string;
  other: string;
  howTitle: string;
  howHint: string;
  sampleMcq: string;
  sampleCq: string;
  mathTip: string;
  figTip: string;
  sameTitle: string;
  sameHint: string;
  class: string;
  subject: string;
  chapter: string;
  pick: string;
  required: string;
  sampleTitle: string;
  sampleTabs: string;
  howWrite: string;
  preview: string;
  download: string;
  close: string;
  explanation: string;
  mcqColumns: string[];
  cqColumns: string[];
  summary: string;
  checkHint: string;
  groupsLabel: string;
  all: string;
  ok: string;
  bad: string;
  downloadBad: string;
  listLabel: string;
  row: string;
  rowAdd: string;
  answer: string;
  none: string;
  rowOk: string;
  problems: Record<QbExcelProblem, string>;
  pickAnswer: string;
  pickTopic: string;
  fixMath: string;
  fillOptions: string;
  fixQuestion: string;
  duplicateIn: string;
  keepDuplicate: string;
  fixInFile: string;
  markOk: string;
  rowMarked: string;
  stillWrong: string;
  pager: string;
  prev: string;
  next: string;
  addN: string;
  sendN: string;
  adding: string;
  nothing: string;
  parseError: string;
  empty: string;
  tooMany: string;
  addedTitle: string;
  sentTitle: string;
  doneBody: string;
  skippedLine: string;
  another: string;
  seeQuestions: string;
  seeMine: string;
};

type Stage = "upload" | "check" | "done";
type Group = "all" | "ok" | "bad";

function download(name: string, rows: string[][]) {
  // Excel-এ বাংলা ঠিক দেখাতে শুরুতে BOM
  const url = URL.createObjectURL(new Blob(["\uFEFF" + qbToCsv(rows)], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// Q-06 Excel থেকে যোগ (wireframe Q06-Upload / Sample-MCQ / Sample-CQ / Check, spec §৮.৫)।
// - ফাইল দিন: টেনে ছাড়া বা বাছা; নমুনা এখানেই dialog-এ (কলাম, যোগ হলে কেমন দেখাবে, ডাউনলোড); শ্রেণি-বিষয়-অধ্যায় বাধ্যতামূলক।
// - যাচাই: কয়টা ঠিক / কয়টা দেখতে হবে; সারি খুলে সেখানেই ঠিক করা; টিক না থাকলে যোগ হয় না; সমস্যার সারি ডাউনলোড।
// - যোগ: Super Admin-এর সরাসরি, বাকিদের অনুমোদনে।
export function QbExcel({
  catalog,
  labels: l,
  letters,
  digits,
  direct,
  hrefs,
  settings,
  stepLabels,
  heading,
}: {
  catalog: QbCatalog;
  labels: QbExcelText;
  letters: string[];
  digits: string;
  direct: boolean;
  hrefs: { questions: string };
  settings: { maxRows: number; perPage: number };
  stepLabels: { label: string; done: string; now: string };
  heading: ReactNode;
}) {
  const [stage, setStage] = useState<Stage>("upload");
  const [file, setFile] = useState<{ name: string; table: string[][] } | null>(null);
  const [place, setPlace] = useState({ classId: "", subjectId: "", chapterId: "" });
  const [rows, setRows] = useState<QbExcelRow[]>([]);
  const [allowDup, setAllowDup] = useState(() => new Set<number>());
  const [checked, setChecked] = useState(() => new Set<number>());
  const [group, setGroup] = useState<Group>("all");
  const [pageIndex, setPageIndex] = useState(0);
  const [sample, setSample] = useState<"mcq" | "cq" | null>(null);
  const [dragging, setDragging] = useState(false);
  const [missing, setMissing] = useState(false);
  const [result, setResult] = useState<{ added: number; skipped: number } | null>(null);
  const [pending, startTransition] = useTransition();
  const input = useRef<HTMLInputElement>(null);

  const num = (value: number) => toDigits(value, digits);
  const subjects = catalog.subjects.filter((subject) => subject.classId === place.classId);
  const chapters = subjects.find((subject) => subject.id === place.subjectId)?.chapters ?? [];
  const topics = chapters.find((chapter) => chapter.id === place.chapterId)?.topics ?? [];
  const topicNames = topics.map((topic) => topic.name);
  const pick = { value: "", label: l.pick };

  const problems = rows.map((row, index) => qbExcelProblem(row, topicNames, qbExcelSeenBefore(rows, index), allowDup.has(row.row)));
  const problemOf = new Map(rows.map((row, index) => [row.row, problems[index]]));
  const okRows = rows.filter((row) => !problemOf.get(row.row));
  const badRows = rows.filter((row) => problemOf.get(row.row));
  const going = rows.filter((row) => checked.has(row.row) && !problemOf.get(row.row));

  const readFile = async (picked: File | undefined) => {
    if (!picked) return;
    const name = picked.name.toLowerCase();
    if (!name.endsWith(".csv") && !name.endsWith(".xlsx")) {
      showQbToast(l.notFile);
      return;
    }
    let table: string[][];
    try {
      table = name.endsWith(".csv") ? qbParseCsv(await picked.text()) : qbExcelMockTable();
    } catch {
      showQbToast(l.parseError);
      return;
    }
    if (table.length < 2) {
      showQbToast(l.empty);
      return;
    }
    if (table.length - 1 > settings.maxRows) {
      showQbToast(fillText(l.tooMany, { n: num(settings.maxRows) }));
      return;
    }
    setFile({ name: picked.name, table });
  };

  const startCheck = () => {
    if (!file || !place.chapterId) {
      setMissing(true);
      return;
    }
    setMissing(false);
    const parsed = qbExcelRows(file.table);
    const names = topics.map((topic) => topic.name);
    setRows(parsed);
    setAllowDup(new Set());
    setChecked(new Set(parsed.filter((row, index) => !qbExcelProblem(row, names, qbExcelSeenBefore(parsed, index), false)).map((row) => row.row)));
    setGroup("all");
    setPageIndex(0);
    setStage("check");
  };

  const changeRow = (rowNumber: number, change: Partial<QbExcelRow>) => {
    setRows((list) => list.map((row) => (row.row === rowNumber ? { ...row, ...change } : row)));
    // ঠিক করতে হাত দিলে সারিটা যোগের তালিকায়; সমস্যা থেকে গেলে `going` নিজেই বাদ দেয়
    toggleChecked(rowNumber, true);
  };
  const toggleChecked = (rowNumber: number, on: boolean) =>
    setChecked((set) => {
      const next = new Set(set);
      if (on) next.add(rowNumber);
      else next.delete(rowNumber);
      return next;
    });

  const submit = () => {
    if (going.length === 0) {
      showQbToast(l.nothing);
      return;
    }
    startTransition(async () => {
      const response = await qbExcelAdd(going.length);
      if (!response.ok) {
        showQbToast(l.nothing);
        return;
      }
      setResult({ added: going.length, skipped: rows.length - going.length });
      setStage("done");
    });
  };

  const reset = () => {
    setStage("upload");
    setFile(null);
    setRows([]);
    setResult(null);
  };

  const onDrop = (event: DragEvent<HTMLElement>) => {
    event.preventDefault();
    setDragging(false);
    void readFile(event.dataTransfer.files[0]);
  };

  const stepIndex = stage === "upload" ? 0 : stage === "check" ? 1 : 3;
  const stepsView = <QbAiSteps steps={l.steps} current={stepIndex} label={stepLabels.label} doneText={stepLabels.done} nowText={stepLabels.now} digits={digits} />;

  // ---------- যাচাইয়ের তালিকা ----------
  const shown = group === "ok" ? okRows : group === "bad" ? badRows : rows;
  const pages = Math.max(1, Math.ceil(shown.length / settings.perPage));
  const safePage = Math.min(pageIndex, pages - 1);
  const pageRows = shown.slice(safePage * settings.perPage, (safePage + 1) * settings.perPage);
  const answerText = (row: QbExcelRow) => fillText(l.answer, { a: row.answer === null ? l.none : letters[row.answer] });

  const fix = (row: QbExcelRow, problem: QbExcelProblem) => {
    const id = `xl-${row.row}`;
    if (problem === "noAnswer")
      return (
        <fieldset className="flex min-w-0 flex-col gap-2">
          <legend className="mb-1 text-sm font-semibold">
            {l.pickAnswer} <span className="text-destructive">*</span>
          </legend>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {row.options.map((option, index) => (
              <label key={index} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-[10px] border px-3 has-checked:border-success has-checked:bg-success/8">
                <input type="radio" name={`${id}-answer`} checked={row.answer === index} onChange={() => changeRow(row.row, { answer: index })} className="size-[18px] accent-[var(--success)]" />
                <b>{letters[index]}</b>
                <QbRichView html={qbExcelMath(option)} fallback="" inline />
              </label>
            ))}
          </div>
        </fieldset>
      );
    if (problem === "unknownTopic")
      return (
        <QbSelect
          label={l.pickTopic}
          value={topicNames.includes(row.topic) ? row.topic : ""}
          onChange={(value) => changeRow(row.row, { topic: value })}
          options={[pick, ...topics.map((topic) => ({ value: topic.name, label: topic.name }))]}
          className="max-w-sm"
        />
      );
    if (problem === "duplicate")
      return (
        <div className="flex flex-col gap-2">
          <p className="text-sm text-muted-foreground">{fillText(l.duplicateIn, { text: QB_EXCEL_BANK.find((text) => text === row.text) ?? row.text })}</p>
          <button type="button" className={cn(outlineButton, "self-start")} onClick={() => setAllowDup((set) => new Set(set).add(row.row))}>
            {l.keepDuplicate}
          </button>
        </div>
      );
    if (problem === "noOptions")
      return (
        <fieldset className="grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-2">
          <legend className="mb-1 text-sm font-semibold">{l.fillOptions}</legend>
          {row.options.map((option, index) => (
            <label key={index} className="flex items-center gap-2 text-sm font-semibold">
              <span className="w-4">{letters[index]}</span>
              <input
                value={option}
                onChange={(event) => changeRow(row.row, { options: row.options.map((entry, at) => (at === index ? event.target.value : entry)) })}
                className={cn(qbInputClass, "font-normal")}
              />
            </label>
          ))}
        </fieldset>
      );
    return (
      <label className="flex flex-col gap-1.5 text-sm font-semibold">
        {problem === "badMath" ? l.fixMath : l.fixQuestion}
        <input value={row.text} onChange={(event) => changeRow(row.row, { text: event.target.value })} className={cn(qbInputClass, "font-normal")} />
      </label>
    );
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">{heading}</div>
        {stage === "upload" && (
          <button type="button" onClick={startCheck} className={cn(filledButton, "max-sm:w-full")}>
            <ListChecksIcon aria-hidden="true" className="size-[18px]" />
            {l.check}
          </button>
        )}
        {stage === "check" && (
          <div className="flex flex-wrap gap-2 max-sm:w-full">
            <button type="button" onClick={reset} className={cn(outlineButton, "max-sm:flex-1")}>
              {l.other}
            </button>
            <button type="button" onClick={submit} disabled={pending} className={cn(filledButton, "max-sm:flex-1")}>
              {direct ? <PlusIcon aria-hidden="true" className="size-[18px]" /> : <SendIcon aria-hidden="true" className="size-[18px]" />}
              {pending ? l.adding : fillText(direct ? l.addN : l.sendN, { n: num(going.length) })}
            </button>
          </div>
        )}
      </div>
      {stepsView}

      {stage === "upload" && (
        <>
          {missing && (
            <p role="alert" className="flex items-center gap-2 rounded-[10px] border border-destructive/50 bg-destructive/6 px-4 py-3 text-[15px] font-semibold">
              <AlertTriangleIcon aria-hidden="true" className="size-5 shrink-0 text-destructive" />
              {l.required}
            </p>
          )}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
            <div className="flex flex-col gap-4">
              <button
                type="button"
                onClick={() => input.current?.click()}
                onDragOver={(event) => {
                  event.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={onDrop}
                className={cn(
                  "flex min-h-[180px] w-full flex-col items-center justify-center gap-2 rounded-[10px] border-2 border-dashed bg-card px-5 py-8 text-center transition-colors motion-reduce:transition-none",
                  dragging ? "border-primary bg-primary/5" : "hover:border-primary",
                  missing && !file && "border-destructive",
                  focusRing
                )}
              >
                <span className="flex size-12 items-center justify-center rounded-full bg-secondary text-primary">
                  <FileSpreadsheetIcon aria-hidden="true" className="size-6" />
                </span>
                {file ? (
                  <>
                    <b className="text-[17px]">{file.name}</b>
                    <span className="text-sm text-muted-foreground">{l.other}</span>
                  </>
                ) : (
                  <>
                    <b className="text-[17px]">{l.drop}</b>
                    <span className="text-sm text-muted-foreground">{fillText(l.dropHint, { n: num(settings.maxRows) })}</span>
                  </>
                )}
              </button>
              <input
                ref={input}
                type="file"
                accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                hidden
                onChange={(event) => {
                  void readFile(event.target.files?.[0]);
                  event.target.value = "";
                }}
              />
              <section aria-labelledby="qb-excel-same" className="flex flex-col gap-3 rounded-[10px] border bg-card px-4 py-4 md:px-5">
                <div>
                  <h2 id="qb-excel-same" className="font-bold">
                    {l.sameTitle}
                  </h2>
                  <p className="text-sm text-muted-foreground">{l.sameHint}</p>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <QbSelect
                    label={`${l.class} *`}
                    value={place.classId}
                    onChange={(value) => setPlace({ classId: value, subjectId: "", chapterId: "" })}
                    options={[pick, ...catalog.classes.map((item) => ({ value: item.id, label: item.name }))]}
                  />
                  <QbSelect
                    label={`${l.subject} *`}
                    value={place.subjectId}
                    onChange={(value) => setPlace({ ...place, subjectId: value, chapterId: "" })}
                    options={[pick, ...subjects.map((item) => ({ value: item.id, label: item.name }))]}
                  />
                  <QbSelect
                    label={`${l.chapter} *`}
                    value={place.chapterId}
                    onChange={(value) => setPlace({ ...place, chapterId: value })}
                    options={[pick, ...chapters.map((item) => ({ value: item.id, label: item.name }))]}
                  />
                </div>
              </section>
            </div>
            <section aria-labelledby="qb-excel-how" className="flex flex-col gap-3 self-start rounded-[10px] border bg-card px-4 py-4 md:px-5">
              <h2 id="qb-excel-how" className="font-bold">
                {l.howTitle}
              </h2>
              <p className="text-[15px] text-muted-foreground">{l.howHint}</p>
              <div className="flex flex-wrap gap-2">
                <button type="button" className={outlineButton} onClick={() => setSample("mcq")}>
                  {l.sampleMcq}
                </button>
                <button type="button" className={outlineButton} onClick={() => setSample("cq")}>
                  {l.sampleCq}
                </button>
              </div>
              <ul className="flex list-disc flex-col gap-1 pl-5 text-sm text-muted-foreground">
                <li>{l.mathTip}</li>
                <li>{l.figTip}</li>
              </ul>
            </section>
          </div>
        </>
      )}

      {stage === "check" && (
        <>
          <div className="flex flex-col gap-1">
            <p className="text-lg font-bold">{fillText(l.summary, { total: num(rows.length), ok: num(okRows.length), bad: num(badRows.length) })}</p>
            <p className="text-sm text-muted-foreground">{l.checkHint}</p>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div role="group" aria-label={l.groupsLabel} className="flex flex-wrap gap-2">
              {(
                [
                  ["all", fillText(l.all, { n: num(rows.length) })],
                  ["ok", fillText(l.ok, { n: num(okRows.length) })],
                  ["bad", fillText(l.bad, { n: num(badRows.length) })],
                ] as const
              ).map(([key, text]) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={group === key}
                  onClick={() => {
                    setGroup(key);
                    setPageIndex(0);
                  }}
                  className={cn(
                    "min-h-11 rounded-full border px-4 text-[15px] transition-colors motion-reduce:transition-none",
                    group === key ? "border-foreground bg-foreground font-semibold text-background" : "bg-card hover:bg-muted",
                    focusRing
                  )}
                >
                  {text}
                </button>
              ))}
            </div>
            {badRows.length > 0 && (
              <button type="button" className={outlineButton} onClick={() => download(`rows-to-fix-${file?.name.replace(/\.\w+$/, "") ?? "file"}.csv`, [file?.table[0] ?? [], ...badRows.map((row) => row.raw)])}>
                <DownloadIcon aria-hidden="true" className="size-[18px]" />
                {fillText(l.downloadBad, { n: num(badRows.length) })}
              </button>
            )}
          </div>

          <QbRows key={`${group}-${safePage}`} label={l.listLabel}>
            {pageRows.map((row) => {
              const problem = problemOf.get(row.row) ?? null;
              return (
                <QbRow
                  key={row.row}
                  id={`xl-${row.row}`}
                  leading={
                    <input
                      type="checkbox"
                      checked={checked.has(row.row)}
                      onChange={(event) => toggleChecked(row.row, event.target.checked)}
                      aria-label={fillText(l.rowAdd, { n: num(row.row) })}
                      className="size-5 shrink-0 accent-primary"
                    />
                  }
                  title={
                    <span>
                      <b className="mr-1.5 text-muted-foreground">{fillText(l.row, { n: num(row.row) })}</b>
                      <QbRichView html={qbExcelMath(row.text)} fallback="" inline />
                    </span>
                  }
                  meta={answerText(row)}
                  aside={
                    problem ? (
                      <span className="inline-flex items-center gap-1 font-semibold text-primary">
                        <AlertTriangleIcon aria-hidden="true" className="size-4" />
                        {fillText(l.problems[problem], { topic: row.topic })}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 font-semibold text-success">
                        <CheckIcon aria-hidden="true" className="size-4" />
                        {l.rowOk}
                      </span>
                    )
                  }
                >
                  <div className="flex flex-col gap-3">
                    <QbRichView html={qbExcelMath(row.text)} fallback="" className="text-[15px] font-semibold" />
                    {problem !== "noAnswer" && problem !== "noOptions" && (
                      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                        {row.options.map((option, index) => (
                          <li key={index} className={cn("flex min-h-11 items-center gap-2 rounded-[10px] border px-3 text-[15px]", row.answer === index && "border-success bg-success/8")}>
                            <b>{letters[index]}</b>
                            <QbRichView html={qbExcelMath(option)} fallback="" inline />
                          </li>
                        ))}
                      </ul>
                    )}
                    {problem && fix(row, problem)}
                    {problem && <p className="text-[13px] text-muted-foreground">{fillText(l.fixInFile, { n: num(badRows.length) })}</p>}
                    {(problem || !checked.has(row.row)) && (
                      <button
                        type="button"
                        className={cn(filledButton, "self-start")}
                        onClick={() => {
                          if (problemOf.get(row.row)) {
                            showQbToast(l.stillWrong);
                            return;
                          }
                          toggleChecked(row.row, true);
                          showQbToast(fillText(l.rowMarked, { n: num(row.row) }));
                        }}
                      >
                        <CheckIcon aria-hidden="true" className="size-[18px]" />
                        {l.markOk}
                      </button>
                    )}
                  </div>
                </QbRow>
              );
            })}
          </QbRows>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-muted-foreground" aria-live="polite">
              {fillText(l.pager, {
                from: num(shown.length === 0 ? 0 : safePage * settings.perPage + 1),
                to: num(Math.min(shown.length, (safePage + 1) * settings.perPage)),
                total: num(shown.length),
              })}
            </p>
            <div className="flex gap-2">
              <button type="button" className={outlineButton} disabled={safePage === 0} onClick={() => setPageIndex(safePage - 1)}>
                <ChevronLeftIcon aria-hidden="true" className="size-[18px]" />
                {l.prev}
              </button>
              <button type="button" className={outlineButton} disabled={safePage >= pages - 1} onClick={() => setPageIndex(safePage + 1)}>
                {l.next}
                <ChevronRightIcon aria-hidden="true" className="size-[18px]" />
              </button>
            </div>
          </div>
        </>
      )}

      {stage === "done" && result && (
        <section className="flex flex-col items-center gap-3 rounded-[10px] border bg-card px-5 py-10 text-center">
          <CheckCircle2Icon aria-hidden="true" className="qb-ai-pop size-12 text-success" />
          <h2 className="text-xl font-bold">{fillText(direct ? l.addedTitle : l.sentTitle, { n: num(result.added) })}</h2>
          <p className="text-[15px] text-muted-foreground">{l.doneBody}</p>
          {result.skipped > 0 && <p className="text-[15px]">{fillText(l.skippedLine, { n: num(result.skipped) })}</p>}
          <div className="mt-2 flex flex-wrap justify-center gap-2">
            <button type="button" className={outlineButton} onClick={reset}>
              {l.another}
            </button>
            <Link href={hrefs.questions} className={filledButtonLg}>
              {direct ? l.seeQuestions : l.seeMine}
            </Link>
          </div>
        </section>
      )}

      <QbExcelSample kind={sample} onClose={() => setSample(null)} onKind={setSample} labels={l} letters={letters} />
    </div>
  );
}

/** Q06-Sample-MCQ / Sample-CQ: কলামের ছক, যোগ হলে কেমন দেখাবে, ডাউনলোড */
function QbExcelSample({
  kind,
  onClose,
  onKind,
  labels: l,
  letters,
}: {
  kind: "mcq" | "cq" | null;
  onClose: () => void;
  onKind: (kind: "mcq" | "cq") => void;
  labels: QbExcelText;
  letters: string[];
}) {
  const columns = kind === "cq" ? l.cqColumns : l.mcqColumns;
  const data = kind === "cq" ? QB_EXCEL_SAMPLE_CQ : QB_EXCEL_SAMPLE_MCQ;
  const first = data[0];
  return (
    <QbAiDialog open={kind !== null} onClose={onClose} title={l.sampleTitle} closeLabel={l.close} wide>
      <div role="group" aria-label={l.sampleTabs} className="flex flex-wrap gap-2">
        {(["mcq", "cq"] as const).map((key) => (
          <button
            key={key}
            type="button"
            aria-pressed={kind === key}
            onClick={() => onKind(key)}
            className={cn(
              "min-h-11 rounded-full border px-4 text-[15px]",
              kind === key ? "border-foreground bg-foreground font-semibold text-background" : "bg-card hover:bg-muted",
              focusRing
            )}
          >
            {key === "mcq" ? l.sampleMcq : l.sampleCq}
          </button>
        ))}
      </div>
      <section aria-labelledby="qb-excel-how-write" className="flex flex-col gap-2">
        <h3 id="qb-excel-how-write" className="font-bold">
          {l.howWrite}
        </h3>
        <div tabIndex={0} className={cn("overflow-x-auto rounded-[10px] border", focusRing)}>
          <table className="w-full min-w-[720px] border-collapse text-left text-sm">
            <thead className="bg-muted/60">
              <tr>
                {columns.map((column) => (
                  <th key={column} scope="col" className="border-b px-2.5 py-2 font-semibold whitespace-nowrap">
                    {column}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.map((row, index) => (
                <tr key={index} className="border-b last:border-b-0">
                  {row.map((cell, at) => (
                    <td key={at} className="px-2.5 py-2 align-top font-mono text-[13px]">
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      {first && (
        <section aria-labelledby="qb-excel-preview" className="flex flex-col gap-2">
          <h3 id="qb-excel-preview" className="font-bold">
            {l.preview}
          </h3>
          <div className="flex flex-col gap-2 rounded-[10px] border bg-background px-4 py-3 text-[15px]">
            <QbRichView html={qbExcelMath(first[0])} fallback="" className="font-semibold" />
            {kind === "cq" ? (
              <ol className="flex flex-col gap-1">
                {first.slice(1, 5).map((part, index) => (
                  <li key={index}>
                    <b>{letters[index]}. </b>
                    <QbRichView html={qbExcelMath(part)} fallback="" inline />
                  </li>
                ))}
              </ol>
            ) : (
              <>
                <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {first.slice(1, 5).map((option, index) => (
                    <li key={index} className={cn("flex min-h-11 items-center gap-2 rounded-[10px] border px-3", index === 1 && "border-success bg-success/8")}>
                      <b>{letters[index]}</b>
                      <QbRichView html={qbExcelMath(option)} fallback="" inline />
                    </li>
                  ))}
                </ul>
                <p className="text-sm">
                  <b>{l.explanation} </b>
                  <QbRichView html={qbExcelMath(first[6])} fallback="" inline />
                </p>
              </>
            )}
          </div>
        </section>
      )}
      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" className={outlineButton} onClick={onClose}>
          {l.close}
        </button>
        <button type="button" className={filledButton} onClick={() => download(kind === "cq" ? "sample-cq.csv" : "sample-mcq.csv", [columns, ...data])}>
          <DownloadIcon aria-hidden="true" className="size-[18px]" />
          {l.download}
        </button>
      </div>
    </QbAiDialog>
  );
}
