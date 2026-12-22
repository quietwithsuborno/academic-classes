"use client";

import { useState, useTransition, type ComponentProps } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { flushSync } from "react-dom";
import { DropdownMenu } from "radix-ui";
import { CheckIcon, ChevronDownIcon, PlusIcon, SaveIcon, SendIcon } from "lucide-react";
import { filledButton, focusRing, outlineButton } from "@/components/common/buttons";
import { closeNibir } from "@/components/question-bank/nibir-store";
import { showQbToast } from "@/components/question-bank/qb-toast";
import { routes } from "@/config/site";
import { qbWriteSave, type QbSimilarQuestion } from "@/lib/mock-data/question-bank-write-actions";
import {
  QB_MAIN_TYPES,
  QB_MORE_TYPES,
  emptyQbWriteForm,
  qbHasOptions,
  qbWriteMissing,
  type QbWriteForm,
  type QbWriteMissing,
} from "@/lib/qb-write";
import { QbSimilarDialog, type QbSimilarLabels } from "./qb-similar-dialog";
import { QbTypeFields, qbFieldId, type QbFieldLabels } from "./qb-write-fields";
import { QbWritePreview, type QbPreviewLabels } from "./qb-write-preview";
import type { QbQuestionType } from "@/lib/types";
import { cn } from "@/lib/utils";

// Q-03 হাতে লিখুন (spec §৫, wireframe Q03-MCQ / Q03-Types), ধাপ Q3-1: পাতার কাঠামো।
// বাঁয়ে লেখা (ধরনের সারি, প্রশ্ন, অপশন বা অংশ, ব্যাখ্যা), ডানে "কোথায় থাকবে" (wireframe-এর flex 3 : 2, ছোট screen-এ নিচে)।
// প্রতিটা ধরনের ছাঁচ `qb-write-fields.tsx`-এ (Q3-2); ঘরগুলো এখনো সাধারণ লেখার ঘর, Q3-3-এ toolbar-ওয়ালা editor।
// ধরন বদলালে শুধু ছাঁচ বদলায়, লেখা হারায় না (অপশন লুকানো থাকলেও state-এ থাকে)।
// Q3-6: ডান কলামে "কোথায় থাকবে"-এর নিচে "শিক্ষার্থী যেমন দেখবে" (flag), পাঠানোর সময় একই রকম প্রশ্ন পেলে সতর্কতার dialog।

type Option = { value: string; label: string; parent?: string };

export type QbWriteLabels = {
  title: string;
  hint: string | null;
  /** "খসড়া রাখা হয়েছে, {time}" */
  draftSaved: string;
  /** কপি / বদলের সময় শিরোনামের নিচে ছোট নোট; না থাকলে null */
  note: string | null;
  keepDraft: string;
  submit: string;
  saving: string;
  typesLabel: string;
  more: string;
  moreNote: string;
  manageTypes: string | null;
  types: Record<QbQuestionType, string>;
  typeHints: Partial<Record<QbQuestionType, string>>;
  fields: QbFieldLabels;
  place: string;
  meta: { class: string; subject: string; chapter: string; topic: string; board: string; year: string; difficulty: string };
  choose: string;
  notBoard: string;
  noYear: string;
  missingTitle: string;
  missing: Record<QbWriteMissing, string>;
  done: { bank: string; approval: string; reapproval: string };
  errors: { invalid: string; permission: string };
  /** "শিক্ষার্থী যেমন দেখবে"; admin বন্ধ রাখলে null */
  preview: QbPreviewLabels | null;
  similar: QbSimilarLabels;
};

const select = "h-11 w-full min-w-0 rounded-[10px] border border-input bg-background px-2.5 text-[15px] aria-invalid:border-destructive disabled:cursor-not-allowed disabled:opacity-60";

export function QbWriteFormView({
  initial,
  editId,
  options,
  labels,
}: {
  initial: QbWriteForm;
  /** Q-02 থেকে "বদলান" হলে প্রশ্নের id */
  editId: string | null;
  /** Q-08-এ চালু ধরন (বন্ধগুলো লেখার সময় দেখায় না; এডিটের প্রশ্নের নিজের ধরন তবু থাকে) */
  /** customTypes: Q-08-এ Super Admin-এর বানানো চালু ধরন (লেখা সংক্ষিপ্তের মতো) */
  options: { types: QbQuestionType[]; customTypes: { id: string; name: string; template: string }[]; classes: Option[]; subjects: Option[]; chapters: Option[]; topics: Option[]; boards: Option[]; years: Option[]; difficulties: Option[] };
  labels: QbWriteLabels;
}) {
  const router = useRouter();
  const [form, setForm] = useState(initial);
  const [shown, setShown] = useState<QbWriteMissing[]>([]);
  const [savedText, setSavedText] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const [pendingIntent, setPendingIntent] = useState<"draft" | "submit" | null>(null);
  /** প্রশ্নব্যাংকে প্রায় একই রকম প্রশ্ন (dialog খোলা) */
  const [similar, setSimilar] = useState<QbSimilarQuestion | null>(null);

  // দেখানো ভুলগুলো লেখার সাথে সাথে মিলিয়ে নেওয়া (ঘর ভরলে দাগ চলে যায়, নতুন দাগ পাঠানোর সময়ই)
  const stillMissing = qbWriteMissing(form);
  const missing = shown.filter((name) => stillMissing.includes(name));
  const invalid = (name: QbWriteMissing) => missing.includes(name) || undefined;

  const set = <K extends keyof QbWriteForm>(key: K, value: QbWriteForm[K]) => setForm((current) => ({ ...current, [key]: value }));

  /** পরের প্রশ্ন: ধরন আর "কোথায় থাকবে" থাকে (একই টপিকে পরপর লেখা হয়), লেখা খালি */
  const nextQuestion = () => {
    // আগের প্রশ্নের ঘরে খোলা নিবিড়ের কথা বন্ধ (বসানো চিহ্ন থাকে, চাপলে আবার খোলে)
    closeNibir();
    setShown([]);
    setSavedText(null);
    setForm((current) => ({
      ...emptyQbWriteForm(current.type),
      classId: current.classId,
      subjectId: current.subjectId,
      chapterId: current.chapterId,
      topicId: current.topicId,
      board: current.board,
      year: current.year,
      difficulty: current.difficulty,
    }));
    window.scrollTo({ top: 0 });
    document.getElementById("qw-text")?.focus({ preventScroll: true });
  };

  const save = (intent: "draft" | "submit", allowSimilar = false) => {
    setError(null);
    if (intent === "submit") {
      const now = qbWriteMissing(form);
      if (now.length > 0) {
        // ভুলের তালিকায় focus (screen reader পড়ে, তারপর তালিকার বোতাম দিয়ে ঘরে যাওয়া যায়)
        flushSync(() => setShown(now));
        document.getElementById("qw-missing")?.focus();
        return;
      }
    }
    setPendingIntent(intent);
    startTransition(async () => {
      const result = await qbWriteSave(form, intent, editId, allowSimilar);
      setPendingIntent(null);
      if (!result.ok) {
        if (result.reason === "missing") setShown(result.missing);
        else if (result.reason === "similar") setSimilar(result.similar);
        else setError(labels.errors[result.reason]);
        return;
      }
      setSimilar(null);
      if (result.kind === "draft") {
        setSavedText(labels.draftSaved.replace("{time}", result.savedText));
        return;
      }
      showQbToast(labels.done[result.kind]);
      if (editId) {
        router.push(routes.qbQuestions);
        return;
      }
      nextQuestion();
    });
  };

  // সতর্কতার বাঁ পাশ: এখন যা লেখা হচ্ছে (প্রশ্ন আর উত্তর)
  const letters = labels.fields.letters;
  const optionAnswer = qbHasOptions(form.type) && form.answer !== null ? form.answer : null;
  const mine = {
    text: form.text,
    answerLetter: optionAnswer === null ? null : (letters[optionAnswer] ?? null),
    answer: optionAnswer === null ? form.explanation : (form.options[optionAnswer] ?? ""),
  };

  const shownType = (type: QbQuestionType) => options.types.includes(type) || type === initial.type;
  const mainTypes = QB_MAIN_TYPES.filter(shownType);
  const moreTypes = QB_MORE_TYPES.filter(shownType);
  const custom = options.customTypes.find((item) => item.id === form.customType) ?? null;
  const moreType = custom ? null : moreTypes.includes(form.type) ? form.type : null;
  const pickType = (value: string) =>
    value.startsWith("custom:")
      ? setForm((current) => ({ ...current, type: "short", customType: value.slice("custom:".length) }))
      : setForm((current) => ({ ...current, type: value as QbQuestionType, customType: "" }));
  const fl = labels.meta;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex min-w-0 flex-col gap-0.5">
          <h1 className="text-[22px] font-bold lg:text-[30px]">{labels.title}</h1>
          {(labels.hint || savedText) && (
            <p className="text-[15px] text-muted-foreground" aria-live="polite">
              {[labels.hint, savedText].filter(Boolean).join(" · ")}
            </p>
          )}
        </div>
        <span className="flex-1" />
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => save("draft")} disabled={isPending} className={outlineButton}>
            <SaveIcon aria-hidden="true" className="size-[18px]" />
            {pendingIntent === "draft" ? labels.saving : labels.keepDraft}
          </button>
          <button type="button" onClick={() => save("submit")} disabled={isPending} className={filledButton}>
            <SendIcon aria-hidden="true" className="size-[18px]" />
            {pendingIntent === "submit" ? labels.saving : labels.submit}
          </button>
        </div>
      </div>

      {labels.note && <p className="rounded-[10px] border bg-card px-4 py-3 text-[15px]">{labels.note}</p>}

      {missing.length > 0 && (
        <div id="qw-missing" tabIndex={-1} role="alert" className="rounded-[10px] border border-destructive/50 bg-card px-4 py-3 outline-none">
          <p className="font-semibold text-destructive">{labels.missingTitle}</p>
          <ul className="mt-1.5 flex flex-wrap gap-2">
            {missing.map((name) => (
              <li key={name}>
                <button
                  type="button"
                  onClick={() => document.getElementById(qbFieldId(name, form))?.focus()}
                  className={cn("min-h-11 rounded-md px-2 text-[15px] text-destructive underline underline-offset-4", focusRing)}
                >
                  {labels.missing[name]}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}

      <div className="flex flex-wrap items-start gap-6">
        {/* বাঁয়ে: লেখা */}
        <div className="flex min-w-0 flex-[3_1_460px] flex-col gap-5">
          <div role="group" aria-label={labels.typesLabel} className="flex flex-wrap gap-2">
            {mainTypes.map((type) => (
              <TypeButton key={type} active={!custom && form.type === type} aria-pressed={!custom && form.type === type} onClick={() => pickType(type)}>
                {labels.types[type]}
              </TypeButton>
            ))}
            <DropdownMenu.Root>
              <DropdownMenu.Trigger asChild>
                <TypeButton active={moreType !== null || custom !== null}>
                  {custom ? custom.name : moreType ? labels.types[moreType] : labels.more}
                  <ChevronDownIcon aria-hidden="true" className="size-4" />
                </TypeButton>
              </DropdownMenu.Trigger>
              <DropdownMenu.Portal>
                <DropdownMenu.Content
                  align="start"
                  sideOffset={6}
                  className="z-50 w-[min(340px,calc(100vw-32px))] rounded-[10px] border bg-popover p-1.5 text-popover-foreground shadow-lg data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0 motion-reduce:animate-none!"
                >
                  <DropdownMenu.RadioGroup value={custom ? `custom:${custom.id}` : form.type} onValueChange={pickType}>
                    {[...mainTypes, ...moreTypes].map((type) => (
                      <DropdownMenu.RadioItem
                        key={type}
                        value={type}
                        className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-md px-3 py-1.5 outline-none data-[highlighted]:bg-secondary data-[highlighted]:text-secondary-foreground"
                      >
                        <span className="flex size-4 shrink-0 items-center justify-center">
                          <DropdownMenu.ItemIndicator>
                            <CheckIcon aria-hidden="true" className="size-4 text-primary" />
                          </DropdownMenu.ItemIndicator>
                        </span>
                        <span className="flex min-w-0 flex-col">
                          <span className="text-[15px] font-semibold">{labels.types[type]}</span>
                          {labels.typeHints[type] && <span className="text-[13px] text-muted-foreground">{labels.typeHints[type]}</span>}
                        </span>
                      </DropdownMenu.RadioItem>
                    ))}
                    {/* Q-08-এ বানানো ধরন: নাম আর ছাঁচ */}
                    {options.customTypes.map((item) => (
                      <DropdownMenu.RadioItem
                        key={item.id}
                        value={`custom:${item.id}`}
                        className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-md px-3 py-1.5 outline-none data-[highlighted]:bg-secondary data-[highlighted]:text-secondary-foreground"
                      >
                        <span className="flex size-4 shrink-0 items-center justify-center">
                          <DropdownMenu.ItemIndicator>
                            <CheckIcon aria-hidden="true" className="size-4 text-primary" />
                          </DropdownMenu.ItemIndicator>
                        </span>
                        <span className="flex min-w-0 flex-col">
                          <span className="text-[15px] font-semibold">{item.name}</span>
                          {item.template && <span className="text-[13px] text-muted-foreground">{item.template}</span>}
                        </span>
                      </DropdownMenu.RadioItem>
                    ))}
                  </DropdownMenu.RadioGroup>
                  <DropdownMenu.Separator className="my-1.5 h-px bg-border" />
                  <p className="px-3 pb-1.5 text-[13px] text-muted-foreground">{labels.moreNote}</p>
                  {labels.manageTypes && (
                    <DropdownMenu.Item asChild>
                      <Link
                        href={`${routes.qbTopics}?view=types`}
                        className="flex min-h-11 items-center gap-2 rounded-md px-3 text-[15px] font-semibold text-primary outline-none data-[highlighted]:bg-secondary"
                      >
                        <PlusIcon aria-hidden="true" className="size-4" />
                        {labels.manageTypes}
                      </Link>
                    </DropdownMenu.Item>
                  )}
                </DropdownMenu.Content>
              </DropdownMenu.Portal>
            </DropdownMenu.Root>
          </div>
          {/* নিজের বানানো ধরন: ছাঁচ (কেমন প্রশ্ন লিখতে হবে) মনে করিয়ে দেওয়া */}
          {custom?.template && <p className="-mt-3 text-[13px] text-muted-foreground">{custom.template}</p>}

          <QbTypeFields form={form} setForm={setForm} invalid={invalid} labels={labels.fields} />
        </div>

        {/* ডানে: কোথায় থাকবে, তার নিচে শিক্ষার্থী যেমন দেখবে */}
        <div className="flex min-w-0 flex-[2_1_360px] flex-col gap-6">
        <section aria-labelledby="qw-place" className="flex min-w-0 flex-col gap-3.5 rounded-[10px] border bg-card p-5">
          <h2 id="qw-place" className="text-lg font-bold">
            {labels.place}
          </h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <MetaSelect id="qw-class" label={fl.class} required invalid={invalid("class")} value={form.classId} choose={labels.choose}
              items={options.classes}
              onChange={(value) => setForm((current) => ({ ...current, classId: value, subjectId: "", chapterId: "", topicId: "" }))}
            />
            <MetaSelect id="qw-subject" label={fl.subject} required invalid={invalid("subject")} value={form.subjectId} choose={labels.choose}
              items={options.subjects.filter((item) => item.parent === form.classId)}
              onChange={(value) => setForm((current) => ({ ...current, subjectId: value, chapterId: "", topicId: "" }))}
            />
            <MetaSelect id="qw-chapter" label={fl.chapter} required invalid={invalid("chapter")} value={form.chapterId} choose={labels.choose}
              items={options.chapters.filter((item) => item.parent === form.subjectId)}
              onChange={(value) => setForm((current) => ({ ...current, chapterId: value, topicId: "" }))}
            />
            <MetaSelect id="qw-topic" label={fl.topic} required invalid={invalid("topic")} value={form.topicId} choose={labels.choose}
              items={options.topics.filter((item) => item.parent === form.chapterId)}
              onChange={(value) => set("topicId", value)}
            />
            <MetaSelect id="qw-board" label={fl.board} value={form.board} choose={labels.notBoard} items={options.boards}
              onChange={(value) => set("board", value)}
            />
            <MetaSelect id="qw-year" label={fl.year} value={form.year} choose={labels.noYear} items={options.years}
              onChange={(value) => set("year", value)}
            />
            <MetaSelect id="qw-difficulty" label={fl.difficulty} required invalid={invalid("difficulty")} value={form.difficulty}
              choose={labels.choose} items={options.difficulties}
              onChange={(value) => set("difficulty", value as QbWriteForm["difficulty"])}
            />
          </div>
        </section>
        {labels.preview && <QbWritePreview form={form} labels={labels.preview} />}
        </div>
      </div>

      <QbSimilarDialog
        similar={similar}
        mine={mine}
        letters={letters}
        fallback={labels.fields.rich.figure.button}
        labels={labels.similar}
        pending={isPending}
        onSendAnyway={() => save("submit", true)}
        onDrop={() => {
          setSimilar(null);
          nextQuestion();
        }}
        onClose={() => setSimilar(null)}
      />
    </div>
  );
}

/** ধরনের সারির বোতাম। মেনুর বোতামে (`DropdownMenu.Trigger asChild`) radix-এর props আর ref `rest`-এ আসে */
function TypeButton({ active, className, children, ...rest }: ComponentProps<"button"> & { active: boolean }) {
  return (
    <button
      type="button"
      {...rest}
      className={cn(
        "inline-flex min-h-11 items-center gap-1.5 rounded-[10px] border px-4 text-[15px] font-semibold whitespace-nowrap transition-colors motion-reduce:transition-none",
        active ? "border-primary bg-primary text-primary-foreground" : "bg-background hover:bg-accent",
        focusRing,
        className
      )}
    >
      {children}
    </button>
  );
}

function MetaSelect({
  id,
  label,
  required,
  invalid,
  value,
  choose,
  items,
  onChange,
}: {
  id: string;
  label: string;
  required?: boolean;
  invalid?: boolean;
  value: string;
  choose: string;
  items: Option[];
  onChange: (value: string) => void;
}) {
  return (
    <label className="flex min-w-0 flex-col gap-1 text-sm font-semibold text-muted-foreground">
      <span>
        {label} {required && <span aria-hidden="true">*</span>}
      </span>
      <select
        id={id}
        value={value}
        disabled={items.length === 0 && value === ""}
        onChange={(event) => onChange(event.target.value)}
        aria-required={required || undefined}
        aria-invalid={invalid}
        className={cn(select, "font-normal text-foreground")}
      >
        <option value="">{choose}</option>
        {items.map((item) => (
          <option key={item.value} value={item.value}>
            {item.label}
          </option>
        ))}
      </select>
    </label>
  );
}
