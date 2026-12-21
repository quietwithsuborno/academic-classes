"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { PlusIcon, Trash2Icon } from "lucide-react";
import { filledButton, focusRing, outlineButton } from "@/components/common/buttons";
import { EmptyNote } from "@/components/common/empty-state";
import { fillText } from "@/components/qb-ai/qb-ai-text";
import { QbPaperSortable } from "@/components/qb-papers/qb-paper-sortable";
import { focusAfterQbAction } from "@/components/qb-questions/qb-delete";
import { showQbToast } from "@/components/question-bank/qb-toast";
import { qbAddChapter, qbAddTopic, qbDeleteTopic, qbOrderTopics, qbRenameCatalogItem } from "@/lib/mock-data/question-bank-catalog-actions";
import { cn } from "@/lib/utils";
import { QbInlineName } from "./qb-inline-name";
import { QbTopicRemove, type QbTopicTargetGroup } from "./qb-topic-remove";
import { qbTopicError, type QbTopicText } from "./qb-topic-text";

// Q-08 অধ্যায় ও টপিক (spec §১০, wireframe Q08-Topics)।
// - শ্রেণি/বিষয় select (`QbTopicPicker`, শিরোনামের পাশে) আর অধ্যায় URL-এ (`?class=&subject=&chapter=`); বাছলে server নতুন তালিকা পাঠায়।
// - বাঁয়ে অধ্যায় (নম্বর বইয়ের, তাই অধ্যায় টেনে সরে না), ডানে বাছা অধ্যায়ের টপিক — হাতল টেনে বা ↑/↓ দিয়ে ক্রম।
// - নামে দুবার চাপলে (বা নামে focus রেখে Enter/F2) সেখানেই লেখার ঘর; আলাদা "নাম বদলান" বোতাম নেই (spec)।
// - প্রশ্ন নেই এমন টপিক "মুছুন"-এ সাথে সাথে যায়; প্রশ্ন থাকলে dialog (`QbTopicRemove`)।

export type QbChapterView = { id: string; number: string; title: string; meta: string; href: string; current: boolean };
/** বাছা অধ্যায়: নাম ("২. ভেক্টর"), মোট প্রশ্ন আর টপিক (মোছার dialog-এর জন্য) */
export type QbChapterPick = { id: string; label: string; count: number; countText: string; topicCount: string; used: number; usedText: string };
export type QbTopicView = { id: string; name: string; count: number; countText: string; used: number; usedText: string };

/** শ্রেণি আর বিষয় (wireframe: শিরোনামের ডানে; ফোনে নিচে) — বদলালে URL বদলায় */
export function QbTopicPicker({
  classes,
  subjects,
  classId,
  subjectId,
  hrefBase,
  text,
}: {
  classes: { id: string; name: string }[];
  subjects: { id: string; name: string }[];
  classId: string;
  subjectId: string;
  hrefBase: string;
  text: Pick<QbTopicText, "class" | "subject">;
}) {
  const router = useRouter();
  const go = (query: Record<string, string>) => router.push(`${hrefBase}?${new URLSearchParams(query).toString()}`, { scroll: false });
  const field =
    "min-h-11 w-full min-w-0 rounded-[10px] border border-input bg-background px-3 text-[15px] outline-none focus-visible:border-primary focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary disabled:opacity-50 sm:w-56";
  return (
    <div className="flex flex-wrap gap-3">
      <label className="flex min-w-0 flex-[1_1_220px] items-center gap-2 sm:flex-none">
        <span className="shrink-0 text-sm font-semibold">{text.class}</span>
        <select value={classId} onChange={(event) => go({ class: event.target.value })} className={field}>
          {classes.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </select>
      </label>
      <label className="flex min-w-0 flex-[1_1_220px] items-center gap-2 sm:flex-none">
        <span className="shrink-0 text-sm font-semibold">{text.subject}</span>
        <select value={subjectId} disabled={subjects.length === 0} onChange={(event) => go({ class: classId, subject: event.target.value })} className={field}>
          {subjects.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}

export function QbTopicBoard({
  hasSubjects,
  subjectId,
  chapters,
  chapter,
  topics,
  targets,
  showCounts,
  showUsed,
  text,
}: {
  hasSubjects: boolean;
  subjectId: string;
  chapters: QbChapterView[];
  /** বাছা অধ্যায় (`label` = "২. ভেক্টর") */
  chapter: QbChapterPick | null;
  topics: QbTopicView[];
  /** প্রশ্ন সরানোর জায়গা: একই বিষয়ের সব টপিক, অধ্যায় ধরে */
  targets: QbTopicTargetGroup[];
  showCounts: boolean;
  showUsed: boolean;
  text: QbTopicText;
}) {
  const router = useRouter();
  const [editingChapter, setEditingChapter] = useState<string | null>(null);
  const [addingChapter, setAddingChapter] = useState(false);

  const renameChapter = async (id: string, name: string) => {
    const problem = qbTopicError(await qbRenameCatalogItem(id, name), text);
    if (problem) return problem;
    setEditingChapter(null);
    showQbToast(text.toast.renamed);
    router.refresh();
    return null;
  };

  const addChapter = async (name: string) => {
    const problem = qbTopicError(await qbAddChapter(subjectId, name), text);
    if (problem) return problem;
    setAddingChapter(false);
    showQbToast(fillText(text.toast.added, { name: name.trim() }));
    router.refresh();
    return null;
  };

  return (
    <div className="flex flex-col gap-5">
      {!hasSubjects ? (
        <EmptyNote>{text.noSubjects}</EmptyNote>
      ) : (
        <div className="grid items-start gap-5 md:grid-cols-[minmax(220px,280px)_minmax(0,1fr)] xl:grid-cols-[minmax(250px,320px)_minmax(0,1fr)]">
          {/* অধ্যায় */}
          <section aria-labelledby="qb-chapters-title" className="flex flex-col gap-3">
            <div className="flex min-h-11 items-center gap-3">
              <h2 id="qb-chapters-title" className="flex-1 text-lg font-bold">
                {text.chapters}
              </h2>
              <button type="button" onClick={() => setAddingChapter(true)} className={outlineButton}>
                <PlusIcon aria-hidden="true" className="size-[18px]" />
                {text.addChapter}
              </button>
            </div>
            {chapters.length === 0 && !addingChapter && <EmptyNote>{text.noChapters}</EmptyNote>}
            <ul aria-label={text.chapterList} className="flex flex-col gap-2">
              {chapters.map((item) => (
                <li key={item.id}>
                  {editingChapter === item.id ? (
                    <div className="flex items-start gap-2 rounded-[10px] border bg-card p-2.5">
                      {item.number && <span className="flex h-11 min-w-7 items-center justify-center font-bold">{item.number}</span>}
                      <QbInlineName
                        initial={item.title}
                        label={text.editLabel}
                        hint={text.editHint}
                        onSave={(name) => renameChapter(item.id, name)}
                        onCancel={() => setEditingChapter(null)}
                      />
                    </div>
                  ) : (
                    <Link
                      href={item.href}
                      scroll={false}
                      aria-current={item.current ? "page" : undefined}
                      aria-label={fillText(text.nameButton, { name: `${item.number ? `${item.number}. ` : ""}${item.title}` })}
                      onDoubleClick={(event) => {
                        event.preventDefault();
                        setEditingChapter(item.id);
                      }}
                      onKeyDown={(event) => {
                        if (event.key === "F2" || (event.key === "Enter" && item.current)) {
                          event.preventDefault();
                          setEditingChapter(item.id);
                        }
                      }}
                      className={cn(
                        "flex min-h-14 items-center gap-3 rounded-[10px] border bg-card px-3.5 py-2.5 select-none hover:bg-muted/60 aria-[current=page]:border-2 aria-[current=page]:border-foreground aria-[current=page]:bg-muted",
                        focusRing
                      )}
                    >
                      {item.number && <span className="min-w-6 font-bold">{item.number}</span>}
                      {/* জায়গা কম হলে সংখ্যা নামের নিচে নামে */}
                      <span className="flex min-w-0 flex-1 flex-wrap items-baseline justify-between gap-x-3">
                        <span className="min-w-0 font-semibold">{item.title}</span>
                        <span className="text-[13px] text-muted-foreground">{item.meta}</span>
                      </span>
                    </Link>
                  )}
                </li>
              ))}
              {addingChapter && (
                <li className="rounded-[10px] border bg-card p-2.5">
                  <QbInlineName label={text.newChapter} hint={text.editHint} onSave={addChapter} onCancel={() => setAddingChapter(false)} />
                </li>
              )}
            </ul>
          </section>

          {/* বাছা অধ্যায়ের টপিক; অধ্যায় বা তালিকা বদলালে নতুন করে বসে (key), তাই ক্রমের local অবস্থা পুরোনো থাকে না */}
          {chapter && (
            <QbTopicList
              key={`${chapter.id}:${topics.map((topic) => `${topic.id}=${topic.name}=${topic.count}`).join("|")}`}
              chapter={chapter}
              topics={topics}
              targets={targets}
              showCounts={showCounts}
              showUsed={showUsed}
              text={text}
            />
          )}
        </div>
      )}
    </div>
  );
}

function QbTopicList({
  chapter,
  topics,
  targets,
  showCounts,
  showUsed,
  text,
}: {
  chapter: QbChapterPick;
  topics: QbTopicView[];
  targets: QbTopicTargetGroup[];
  showCounts: boolean;
  showUsed: boolean;
  text: QbTopicText;
}) {
  const router = useRouter();
  const [order, setOrder] = useState(() => topics.map((topic) => topic.id));
  const [editing, setEditing] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<QbTopicView | null>(null);
  const [removingChapter, setRemovingChapter] = useState(false);
  const [isPending, startTransition] = useTransition();
  const byId = new Map(topics.map((topic) => [topic.id, topic]));

  const move = (from: number, to: number) => {
    const next = [...order];
    const [id] = next.splice(from, 1);
    next.splice(to, 0, id);
    setOrder(next);
    startTransition(async () => {
      const result = await qbOrderTopics(chapter.id, next);
      const problem = qbTopicError(result, text);
      showQbToast(problem ?? text.toast.ordered);
      router.refresh();
    });
  };

  const rename = async (id: string, name: string) => {
    const problem = qbTopicError(await qbRenameCatalogItem(id, name), text);
    if (problem) return problem;
    setEditing(null);
    showQbToast(text.toast.renamed);
    router.refresh();
    return null;
  };

  const add = async (name: string) => {
    const problem = qbTopicError(await qbAddTopic(chapter.id, name), text);
    if (problem) return problem;
    setAdding(false);
    showQbToast(fillText(text.toast.added, { name: name.trim() }));
    router.refresh();
    return null;
  };

  const remove = (topic: QbTopicView) => {
    if (topic.count > 0) {
      setRemoving(topic);
      return;
    }
    // প্রশ্ন নেই: হারানোর কিছু নেই, তাই dialog ছাড়াই
    startTransition(async () => {
      const result = await qbDeleteTopic(topic.id, {});
      const problem = qbTopicError(result, text);
      showQbToast(problem ?? fillText(text.toast.deleted, { name: topic.name }));
      if (!problem) focusAfterQbAction();
      router.refresh();
    });
  };

  return (
    <section aria-labelledby="qb-topics-title" aria-busy={isPending} className="flex min-w-0 flex-col gap-3">
      <div className="flex min-h-11 flex-wrap items-center gap-3">
        <h2 id="qb-topics-title" className="min-w-0 flex-1 text-lg font-bold">
          {fillText(text.topicsOf, { chapter: chapter.label })}
        </h2>
        <button type="button" onClick={() => setAdding(true)} className={filledButton}>
          <PlusIcon aria-hidden="true" className="size-[18px]" />
          {text.addTopic}
        </button>
      </div>

      <div className="overflow-hidden rounded-[10px] border bg-card">
        <div aria-hidden="true" className="flex items-center gap-3 border-b bg-muted/60 py-2.5 pr-3 pl-12 text-sm font-semibold">
          <span className="flex-1">{text.colTopic}</span>
          {showCounts && <span className="w-16 text-right">{text.colQuestions}</span>}
          <span className="w-11 sm:w-[104px]" />
        </div>
        {order.length === 0 && !adding && <p className="px-4 py-5 text-[15px] text-muted-foreground">{text.noTopics}</p>}
        <QbPaperSortable
          ids={order}
          onMove={move}
          handleLabel={(index) => fillText(text.handle, { name: byId.get(order[index])?.name ?? "" })}
          className="divide-y"
          rowClassName="items-center gap-1 py-1.5 pr-3 pl-2"
          render={(id) => {
            const topic = byId.get(id);
            if (!topic) return null;
            return (
              <div className="flex min-w-0 flex-1 items-start gap-3">
                {editing === id ? (
                  <QbInlineName initial={topic.name} label={text.editLabel} hint={text.editHint} onSave={(name) => rename(id, name)} onCancel={() => setEditing(null)} />
                ) : (
                  <button
                    type="button"
                    aria-label={fillText(text.nameButton, { name: topic.name })}
                    onDoubleClick={() => setEditing(id)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === "F2") {
                        event.preventDefault();
                        setEditing(id);
                      }
                    }}
                    className={cn("min-h-11 min-w-0 flex-1 rounded-md px-2 text-left text-[15px] select-none hover:bg-muted", focusRing)}
                  >
                    {topic.name}
                  </button>
                )}
                {showCounts && <span className="flex h-11 w-16 shrink-0 items-center justify-end text-[15px] tabular-nums">{topic.countText}</span>}
                <button
                  type="button"
                  onClick={() => remove(topic)}
                  aria-label={fillText(text.deleteLabel, { name: topic.name })}
                  className={cn(outlineButton, "w-11 shrink-0 px-0 sm:w-auto sm:px-3")}
                >
                  <Trash2Icon aria-hidden="true" className="size-[18px]" />
                  <span className="max-sm:sr-only">{text.delete}</span>
                </button>
              </div>
            );
          }}
        />
        {adding && (
          <div className="border-t px-3 py-2.5 pl-12">
            <QbInlineName label={text.newTopic} hint={text.editHint} onSave={add} onCancel={() => setAdding(false)} />
          </div>
        )}
      </div>

      {/* অধ্যায় মোছা (client, 21 Dec): ঝুঁকির কাজ, তাই টেবিলের নিচে আলাদা, শিরোনামের পাশে না */}
      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => setRemovingChapter(true)}
          aria-label={fillText(text.remove.chapter.buttonLabel, { name: chapter.label })}
          className={cn(outlineButton, "border-destructive/50 text-destructive hover:bg-destructive/8")}
        >
          <Trash2Icon aria-hidden="true" className="size-[18px]" />
          {text.remove.chapter.button}
        </button>
      </div>

      {removingChapter && (
        <QbTopicRemove
          kind="chapter"
          topic={{ id: chapter.id, name: chapter.label, count: chapter.count, countText: chapter.countText, used: chapter.used, usedText: chapter.usedText, topicCount: chapter.topicCount }}
          targets={targets.filter((group) => group.chapterId !== chapter.id && group.topics.length > 0)}
          showUsed={showUsed}
          text={text}
          onClose={() => setRemovingChapter(false)}
        />
      )}

      {removing && (
        <QbTopicRemove
          key={removing.id}
          topic={removing}
          targets={targets.map((group) => ({ ...group, topics: group.topics.filter((item) => item.id !== removing.id) })).filter((group) => group.topics.length > 0)}
          showUsed={showUsed}
          text={text}
          onClose={() => setRemoving(null)}
        />
      )}
    </section>
  );
}
