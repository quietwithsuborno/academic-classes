"use client";

import { useState, useSyncExternalStore } from "react";
import { PlayIcon, Trash2Icon, Undo2Icon } from "lucide-react";
import { filledButton, focusRing, outlineButton } from "@/components/common/buttons";
import type { Locale } from "@/i18n/config";
import { fillText } from "@/lib/fill-text";
import { formatNumber, formatPlaybackTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useLectureView } from "./lecture-view";
import { addNote, getNotes, getServerNotes, removeNote, subscribeNotes, type LectureNote } from "./note-store";

export type LectureNotesLabels = {
  title: string;
  onlyYou: string;
  input: string;
  placeholder: string;
  /** "{time}-এর নোট" */
  at: string;
  save: string;
  empty: string;
  /** "{time} থেকে দেখো" */
  play: string;
  /** "{time}-এর নোট মোছো" */
  remove: string;
  removed: string;
  undo: string;
  notStored: string;
};

/**
 * "আমার নোট" (D-240): লেখা শুরু করার মুহূর্তের সময় নোটের সাথে থাকে (লিখতে লিখতে ভিডিও এগিয়ে গেলেও)। সময়টা চাপলে ভিডিও
 * সেখানে যায়। মুছলে "ফিরিয়ে আনো" দিয়ে ফেরানো যায়। নোট শুধু student নিজে দেখে।
 */
export function LectureNotes({
  lectureId,
  maxLength,
  locale,
  labels,
}: {
  lectureId: string;
  maxLength: number;
  locale: Locale;
  labels: LectureNotesLabels;
}) {
  const { getTime, playFrom } = useLectureView();
  const notes = useSyncExternalStore(subscribeNotes, () => getNotes(lectureId), getServerNotes);
  const [text, setText] = useState("");
  /** কোন মুহূর্তের নোট; লেখা শুরু না হলে null */
  const [seconds, setSeconds] = useState<number | null>(null);
  const [removed, setRemoved] = useState<LectureNote | null>(null);
  const [stored, setStored] = useState(true);
  const time = (value: number) => formatPlaybackTime(value, locale);

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (text.trim() === "") return;
    setStored(addNote(lectureId, { id: crypto.randomUUID(), seconds: seconds ?? getTime(), text: text.trim() }));
    setText("");
    setSeconds(null);
    setRemoved(null);
  };

  return (
    <section aria-labelledby="notes-title" className="flex flex-col gap-3 lg:rounded-[10px] lg:border lg:bg-card lg:p-4">
      <div className="flex flex-wrap items-baseline gap-x-2.5">
        <h2 id="notes-title" className="text-[17px] font-bold">
          {labels.title}
        </h2>
        <span className="text-[13px] text-muted-foreground">{labels.onlyYou}</span>
      </div>
      <form onSubmit={submit} className="flex flex-col gap-2">
        <textarea
          aria-label={labels.input}
          placeholder={labels.placeholder}
          rows={2}
          value={text}
          onChange={(event) => {
            const value = [...event.target.value].slice(0, maxLength).join("");
            if (value === "") setSeconds(null);
            else if (seconds === null) setSeconds(getTime());
            setText(value);
          }}
          className="min-h-16 w-full resize-y rounded-lg border border-input bg-background px-3 py-2.5 text-base placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-primary lg:text-[15px]"
        />
        <div className="flex items-center justify-between gap-2">
          <p className="text-[13px] text-muted-foreground tabular-nums">
            {seconds !== null && `${fillText(labels.at, { time: time(seconds) })} · ${formatNumber([...text].length, locale)}/${formatNumber(maxLength, locale)}`}
          </p>
          <button type="submit" disabled={text.trim() === ""} className={filledButton}>
            {labels.save}
          </button>
        </div>
      </form>
      {!stored && (
        <p role="alert" className="text-sm text-destructive">
          {labels.notStored}
        </p>
      )}
      {removed && (
        <p role="status" className="flex items-center justify-between gap-2 rounded-[10px] bg-muted py-1.5 pr-1.5 pl-3.5 text-sm">
          {labels.removed}
          <button
            type="button"
            onClick={() => {
              addNote(lectureId, removed);
              setRemoved(null);
            }}
            className={outlineButton}
          >
            <Undo2Icon aria-hidden="true" className="size-4" />
            {labels.undo}
          </button>
        </p>
      )}
      {notes.length === 0 ? (
        !removed && <p className="text-[15px] text-muted-foreground">{labels.empty}</p>
      ) : (
        <ul className="flex flex-col">
          {notes.map((note) => (
            <li key={note.id} className="flex items-start gap-2 border-t py-2">
              <button
                type="button"
                aria-label={fillText(labels.play, { time: time(note.seconds) })}
                onClick={() => playFrom(note.seconds)}
                className={cn(
                  "flex min-h-11 shrink-0 items-center gap-1.5 rounded-[10px] bg-secondary px-3 text-sm font-bold text-secondary-foreground tabular-nums transition-colors hover:bg-primary hover:text-primary-foreground motion-reduce:transition-none",
                  focusRing
                )}
              >
                <PlayIcon aria-hidden="true" className="size-3.5 fill-current" />
                {time(note.seconds)}
              </button>
              <p className="min-w-0 flex-1 py-2.5 text-[15px] leading-snug break-words whitespace-pre-line">{note.text}</p>
              <button
                type="button"
                aria-label={fillText(labels.remove, { time: time(note.seconds) })}
                onClick={() => {
                  removeNote(lectureId, note.id);
                  setRemoved(note);
                }}
                className={cn("grid size-11 shrink-0 place-items-center rounded-[10px] text-muted-foreground transition-colors hover:bg-accent hover:text-primary motion-reduce:transition-none", focusRing)}
              >
                <Trash2Icon aria-hidden="true" className="size-[18px]" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
