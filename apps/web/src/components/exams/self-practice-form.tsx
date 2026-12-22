"use client";

import { useId, useState } from "react";
import Link from "next/link";
import { ChevronDownIcon, ChevronUpIcon } from "lucide-react";
import { PortalSelect } from "@/components/portal/course-subject-filter";
import { filledButtonLg } from "@/components/common/buttons";
import { routes, selfPracticeSettings } from "@/config/site";
import { fillText } from "@/lib/fill-text";
import { formatNumber } from "@/lib/format";
import { toEnglishDigits } from "@/lib/profile-validation";
import type { BoardQuestionKind, Difficulty, Locale, QuestionKind } from "@/lib/types";
import { cn } from "@/lib/utils";
import type { BankSubject } from "./exam-data";
import { CheckBox, Chip, MultiSelect, selectBoxClass, selectChevronClass } from "./multi-select";

export type SelfPracticeLabels = {
  title: string;
  subject: string;
  chapter: string;
  topic: string;
  difficulty: string;
  multiple: string;
  choose: string;
  chapterFirst: string;
  kinds: string;
  kindsHint: string;
  countPlaceholder: string;
  countLabel: string;
  board: string;
  boardHint: string;
  total: string;
  start: string;
  kind: Record<QuestionKind, string>;
  level: Record<Difficulty, string>;
  /** "{count}টি" — সাজেশন button-এর লেখা */
  suggestion: string;
  /** "{kind}: {count}টি প্রশ্ন বাছো" */
  suggestionLabel: string;
  increase: string;
  decrease: string;
  select: { selectAll: string; clear: string; selectedCount: string };
};

const KINDS: QuestionKind[] = ["creative", "mcq", "short", "knowledge", "comprehension", "math"];
const BOARD_KINDS: BoardQuestionKind[] = ["creative", "short", "mcq"];
const LEVELS: Difficulty[] = ["easy", "medium", "hard"];
const MAX_COUNT = 99;

const isBoardKind = (kind: QuestionKind): kind is BoardQuestionKind => (BOARD_KINDS as QuestionKind[]).includes(kind);

// "নিজে প্র্যাকটিস করো" (EX-B05 #২): বিষয় → অধ্যায় → টপিক, কঠিনতা, প্রশ্নের ধরন ও সংখ্যা। সব ঘর পূরণ না হলে
// "প্র্যাকটিস শুরু করো" দেখা যায় না। সংখ্যা লেখা যায়, পাশের সাজেশনে চাপা যায়, বা তীর দিয়ে বাড়ানো-কমানো যায় (D-207)।
// "বোর্ড পরীক্ষার কাঠামো" বাছলে সংখ্যা আসে বিষয়ের কাঠামো থেকে; সৃজনশীল / সংক্ষিপ্ত / বহু নির্বাচনী চালু থাকে, চাইলে
// টিক তুলে বাদ দেওয়া যায়, বাকি তিন ধরন বন্ধ (D-207)।
export function SelfPracticeForm({
  subjects,
  labels,
  locale,
}: {
  subjects: BankSubject[];
  labels: SelfPracticeLabels;
  locale: Locale;
}) {
  const id = useId();
  const [subjectId, setSubjectId] = useState(subjects[0].id);
  const [chapterIds, setChapterIds] = useState<string[]>([]);
  const [topicIds, setTopicIds] = useState<string[]>([]);
  const [levels, setLevels] = useState<string[]>([]);
  /** টিক দেওয়া ধরন → কয়টি (এখনো না লিখলে null) */
  const [counts, setCounts] = useState<Partial<Record<QuestionKind, number | null>>>({});
  const [board, setBoard] = useState(false);
  /** বোর্ড কাঠামোয় যে ধরনগুলো রাখা হয়েছে (D-207) */
  const [boardKinds, setBoardKinds] = useState<BoardQuestionKind[]>(BOARD_KINDS);
  const [kindsOpen, setKindsOpen] = useState(false);

  const subject = subjects.find((item) => item.id === subjectId) ?? subjects[0];
  const topicsOf = (chapters: string[]) =>
    subject.chapters.filter((chapter) => chapters.includes(chapter.id)).flatMap((chapter) => chapter.topics);
  const topics = topicsOf(chapterIds);
  const n = (value: number) => formatNumber(value, locale);
  const moreText = (count: number) => `+${n(count)}`;
  const selectLabels = {
    selectAll: labels.select.selectAll,
    clear: labels.select.clear,
    selectedCount: (count: number) => fillText(labels.select.selectedCount, { count: n(count) }),
  };

  const changeSubject = (value: string) => {
    setSubjectId(value);
    setChapterIds([]);
    setTopicIds([]);
  };
  // বাদ দেওয়া অধ্যায়ের টপিকও বাদ
  const changeChapters = (next: string[]) => {
    const allowed = topicsOf(next).map((topic) => topic.id);
    setChapterIds(next);
    setTopicIds((current) => current.filter((topicId) => allowed.includes(topicId)));
  };
  const toggleKind = (kind: QuestionKind) =>
    setCounts((current) => ({ ...current, [kind]: current[kind] === undefined ? null : undefined }));
  const toggleBoardKind = (kind: BoardQuestionKind) =>
    setBoardKinds((current) =>
      current.includes(kind) ? current.filter((item) => item !== kind) : BOARD_KINDS.filter((item) => item === kind || current.includes(item))
    );
  const setCount = (kind: QuestionKind, value: number | null) => setCounts((current) => ({ ...current, [kind]: value }));
  const changeCount = (kind: QuestionKind, text: string) => {
    const digits = toEnglishDigits(text).replace(/\D/g, "").slice(0, 2);
    setCount(kind, Number(digits) || null);
  };
  const changeBoard = (on: boolean) => {
    setBoard(on);
    // প্রতিবার চালু করলে তিনটা ধরনই আবার টিক দেওয়া
    if (on) setBoardKinds(BOARD_KINDS);
  };

  const ticked = KINDS.filter((kind) => counts[kind] !== undefined);
  const total = board
    ? boardKinds.reduce((sum, kind) => sum + subject.boardCounts[kind], 0)
    : ticked.reduce((sum, kind) => sum + (counts[kind] ?? 0), 0);
  const kindsReady = board ? boardKinds.length > 0 : ticked.length > 0 && ticked.every((kind) => counts[kind]);
  const ready = chapterIds.length > 0 && topicIds.length > 0 && levels.length > 0 && kindsReady;

  const query = new URLSearchParams({
    course: subject.courseSlug,
    subject: subject.id,
    chapters: chapterIds.join(","),
    topics: topicIds.join(","),
    levels: levels.join(","),
    // বোর্ড কাঠামো: "board:creative,mcq" — কোন ধরনগুলো রাখা (D-207)
    questions: board ? `board:${boardKinds.join(",")}` : ticked.map((kind) => `${kind}:${counts[kind]}`).join(","),
  }).toString();

  return (
    <section aria-labelledby={`${id}-title`} className="flex flex-col gap-3 rounded-[10px] border bg-card p-4">
      <h2 id={`${id}-title`} className="text-[17px] font-bold">
        {labels.title}
      </h2>
      <div className="grid gap-3.5 md:grid-cols-2 xl:grid-cols-4">
        <PortalSelect label={labels.subject} value={subject.id} onChange={changeSubject}>
          {subjects.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </PortalSelect>
        <MultiSelect
          label={labels.chapter}
          hint={labels.multiple}
          placeholder={labels.choose}
          options={subject.chapters}
          selected={chapterIds}
          onChange={changeChapters}
          moreText={moreText}
          labels={selectLabels}
        />
        <MultiSelect
          label={labels.topic}
          hint={labels.multiple}
          placeholder={topics.length > 0 ? labels.choose : labels.chapterFirst}
          options={topics}
          selected={topicIds}
          onChange={setTopicIds}
          moreText={moreText}
          labels={selectLabels}
        />
        <MultiSelect
          label={labels.difficulty}
          hint={labels.multiple}
          placeholder={labels.choose}
          options={LEVELS.map((level) => ({ id: level, label: labels.level[level] }))}
          selected={levels}
          onChange={setLevels}
          moreText={moreText}
          labels={selectLabels}
        />
      </div>

      <div className="flex flex-col gap-1">
        <span id={`${id}-kinds-label`} className="text-[13px] font-semibold">
          {labels.kinds}
        </span>
        <button
          type="button"
          id={`${id}-kinds-button`}
          aria-expanded={kindsOpen}
          aria-controls={`${id}-kinds`}
          aria-labelledby={`${id}-kinds-label ${id}-kinds-button`}
          onClick={() => setKindsOpen((open) => !open)}
          className={cn(selectBoxClass, kindsOpen && "rounded-b-none")}
        >
          {board ? (
            <>
              <Chip strong>{labels.board}</Chip>
              {boardKinds.map((kind) => (
                <Chip key={kind}>{`${labels.kind[kind]} ${n(subject.boardCounts[kind])}`}</Chip>
              ))}
            </>
          ) : ticked.length === 0 ? (
            <span className="pl-1 text-[15px] text-muted-foreground">{labels.choose}</span>
          ) : (
            ticked.map((kind) => {
              const count = counts[kind];
              return <Chip key={kind}>{count ? `${labels.kind[kind]} ${n(count)}` : labels.kind[kind]}</Chip>;
            })
          )}
          <ChevronDownIcon aria-hidden="true" className={selectChevronClass} />
        </button>
        <div
          id={`${id}-kinds`}
          role="group"
          aria-labelledby={`${id}-kinds-label`}
          hidden={!kindsOpen}
          className="-mt-1 rounded-b-xl border border-t-0 border-primary bg-background p-2 shadow-[0_12px_32px_rgb(0_0_0/0.10)]"
        >
          <p className="px-2.5 pt-0.5 pb-2 text-[13px] text-muted-foreground">{labels.kindsHint}</p>
          {/* ১০২৪px-এ পাশে sidebar থাকায় দুই কলামে সাজেশন আর নাম চাপা পড়ে, তাই দুই কলাম xl থেকে */}
          <ul className="grid gap-x-4 gap-y-1 xl:grid-cols-2">
            {KINDS.map((kind) => {
              const count = counts[kind];
              const inBoard = board && isBoardKind(kind);
              const off = board && !inBoard;
              const on = inBoard ? boardKinds.includes(kind) : !board && count !== undefined;
              const kindLabel = labels.kind[kind];
              return (
                <li
                  key={kind}
                  className={cn(
                    "flex flex-wrap items-center gap-x-2.5 rounded-lg px-2.5 py-0.5 transition-colors",
                    on && "bg-primary/8",
                    off && "opacity-45"
                  )}
                >
                  <label
                    className={cn(
                      "flex min-h-11 min-w-0 flex-1 items-center gap-2.5 text-[15px]",
                      on && "font-semibold",
                      off ? "cursor-not-allowed" : "cursor-pointer"
                    )}
                  >
                    <CheckBox
                      checked={on}
                      disabled={off}
                      onChange={() => (inBoard ? toggleBoardKind(kind) : toggleKind(kind))}
                    />
                    {kindLabel}
                  </label>
                  {!board && selfPracticeSettings.showCountSuggestions && (
                    <div
                      role="group"
                      aria-label={kindLabel}
                      // mobile-এ টিক দিলে তবেই, নামের নিচের সারিতে; বড় screen-এ সবসময়, "কয়টি"-র ঠিক বাঁয়ে
                      className={cn(
                        "order-last flex basis-full gap-1.5 pb-1 pl-[30px] md:order-none md:basis-auto md:pb-0 md:pl-0",
                        !on && "max-md:hidden"
                      )}
                    >
                      {selfPracticeSettings.countSuggestions[kind].map((value) => (
                        <button
                          key={value}
                          type="button"
                          aria-pressed={count === value}
                          aria-label={fillText(labels.suggestionLabel, { kind: kindLabel, count: n(value) })}
                          onClick={() => setCount(kind, value)}
                          className="group/suggest flex min-h-11 items-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary"
                        >
                          <span className="grid h-8 min-w-11 place-items-center rounded-full border border-input bg-background px-2.5 text-[14px] font-semibold text-muted-foreground transition-colors group-hover/suggest:border-primary group-hover/suggest:text-primary group-aria-pressed/suggest:border-primary group-aria-pressed/suggest:bg-primary group-aria-pressed/suggest:text-primary-foreground">
                            {fillText(labels.suggestion, { count: n(value) })}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                  {inBoard ? (
                    // বোর্ড কাঠামোর সংখ্যা — বদলানো যায় না
                    <span
                      aria-label={fillText(labels.countLabel, { kind: kindLabel })}
                      className={cn(
                        "grid h-11 w-[76px] place-items-center rounded-md border border-border bg-muted text-[15px] font-semibold",
                        !on && "text-muted-foreground line-through"
                      )}
                    >
                      {n(subject.boardCounts[kind])}
                    </span>
                  ) : (
                    <CountInput
                      value={count ?? null}
                      disabled={!on}
                      n={n}
                      placeholder={labels.countPlaceholder}
                      label={fillText(labels.countLabel, { kind: kindLabel })}
                      increase={labels.increase}
                      decrease={labels.decrease}
                      onText={(text) => changeCount(kind, text)}
                      onValue={(value) => setCount(kind, value)}
                    />
                  )}
                </li>
              );
            })}
          </ul>
          <label className="mt-1 flex min-h-11 cursor-pointer items-start gap-2.5 border-t px-2.5 py-2.5 text-[15px]">
            <CheckBox checked={board} onChange={() => changeBoard(!board)} className="mt-0.5" />
            <span className="flex flex-col gap-0.5">
              <span className={cn(board && "font-semibold")}>{labels.board}</span>
              <span className="text-[13px] text-muted-foreground">{labels.boardHint}</span>
            </span>
          </label>
        </div>
      </div>

      {total > 0 && (
        <div className="flex flex-col items-center gap-2 md:flex-row md:justify-end md:gap-4">
          <p aria-live="polite" className="text-sm text-muted-foreground">
            {fillText(labels.total, { count: n(total) })}
          </p>
          {ready && (
            <Link href={routes.newPractice(query)} prefetch={false} className={cn(filledButtonLg, "w-full md:w-[220px]")}>
              {labels.start}
            </Link>
          )}
        </div>
      )}
    </section>
  );
}

// "কয়টি" ঘর: লেখা যায়, ↑/↓ চাবি বা পাশের তীরে ১ করে বাড়ে-কমে (১–৯৯)। তীর mouse নিলে বা focus-এ দেখা যায়;
// touch screen-এ hover নেই, তাই সেখানে সবসময় (D-207)।
function CountInput({
  value,
  disabled,
  n,
  placeholder,
  label,
  increase,
  decrease,
  onText,
  onValue,
}: {
  value: number | null;
  disabled: boolean;
  n: (value: number) => string;
  placeholder: string;
  label: string;
  increase: string;
  decrease: string;
  onText: (text: string) => void;
  onValue: (value: number) => void;
}) {
  const step = (delta: number) => onValue(Math.min(MAX_COUNT, Math.max(1, (value ?? 0) + delta)));
  const arrowClass =
    "grid flex-1 place-items-center text-muted-foreground hover:bg-accent hover:text-primary disabled:pointer-events-none disabled:opacity-40";

  return (
    <div className="group/count relative w-[76px] shrink-0">
      <input
        type="text"
        inputMode="numeric"
        autoComplete="off"
        value={value ? n(value) : ""}
        placeholder={placeholder}
        disabled={disabled}
        onChange={(event) => onText(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "ArrowUp" || event.key === "ArrowDown") {
            event.preventDefault();
            step(event.key === "ArrowUp" ? 1 : -1);
          }
        }}
        aria-label={label}
        className="h-11 w-full rounded-md border border-input bg-background pr-6 pl-2 text-center text-[15px] transition-colors hover:border-foreground/30 focus-visible:border-primary focus-visible:outline-2 focus-visible:outline-primary disabled:border-border disabled:bg-muted"
      />
      {!disabled && (
        <div className="absolute inset-y-px right-px flex w-6 flex-col overflow-hidden rounded-r-[5px] border-l bg-background opacity-0 transition-opacity group-focus-within/count:opacity-100 group-hover/count:opacity-100 pointer-coarse:opacity-100 motion-reduce:transition-none">
          <button
            type="button"
            tabIndex={-1}
            aria-label={`${label} ${increase}`}
            disabled={value === MAX_COUNT}
            onClick={() => step(1)}
            className={arrowClass}
          >
            <ChevronUpIcon aria-hidden="true" className="size-3.5" />
          </button>
          <button
            type="button"
            tabIndex={-1}
            aria-label={`${label} ${decrease}`}
            disabled={!value || value <= 1}
            onClick={() => step(-1)}
            className={cn(arrowClass, "border-t")}
          >
            <ChevronDownIcon aria-hidden="true" className="size-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
