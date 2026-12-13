"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { flushSync } from "react-dom";
import { DropdownMenu } from "radix-ui";
import { CheckIcon, MessageSquareIcon, PinIcon, SendIcon, WifiOffIcon, XIcon } from "lucide-react";
import { UserAvatar } from "@/components/profile/user-avatar";
import { liveClassConfig } from "@/config/site";
import type { Locale } from "@/i18n/config";
import { formatNumber } from "@/lib/format";
import { fillTemplate, maskPhones } from "@/lib/live-chat";
import { currentTime } from "@/lib/schedule-format";
import type { LiveChatMessage } from "@/lib/types";
import { cn } from "@/lib/utils";

export type LiveChatLabels = {
  title: string;
  hide: string;
  messages: string;
  notStarted: string;
  notStartedText: string;
  closedUntil: string;
  closedUntilText: string;
  teacherClosed: string;
  teacherClosedText: string;
  offline: string;
  pinned: string;
  pinnedLabel: string;
  teacher: string;
  question: string;
  you: string;
  askTeacher: string;
  placeholder: string;
  send: string;
  reply: string;
  report: string;
  reported: string;
  reportDone: string;
  delete: string;
  deleted: string;
  pending: string;
  /** `{name}` বসে */
  replyingTo: string;
  cancelReply: string;
  /** `{count}` বসে */
  tooFast: string;
  /** `{count}`, `{max}` বসে */
  counter: string;
};

/** open = লেখা যায়; teacherClosed = শিক্ষক বন্ধ রেখেছেন (পড়া যায়, LC-B11); notStarted/closedUntil = ক্লাস শুরু হয়নি */
export type LiveChatMode = "open" | "teacherClosed" | "notStarted" | "closedUntil";

type ChatMessage = LiveChatMessage & { pending?: boolean };

const focusRing = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";

// D-15-এর চ্যাট (LC-B07–B12): আমাদের নিজের চ্যাট, YouTube-এর না। Mock: মেসেজ শুধু এই browser-এ থাকে।
// নিচে নতুন মেসেজ; মেসেজে চাপলে উত্তর/রিপোর্ট (নিজের হলে মোছা)। সংযোগ না থাকলে লেখা জমে থাকে, সংযোগ এলে যায়।
export function LiveChat({
  initialMessages,
  pinned,
  mode,
  connected,
  me,
  locale,
  labels,
  full,
  hideable = false,
  portalContainer,
  onHide,
}: {
  initialMessages: LiveChatMessage[];
  pinned: string | null;
  mode: LiveChatMode;
  connected: boolean;
  me: { userId: string; name: string };
  locale: Locale;
  labels: LiveChatLabels;
  /** পুরো screen-এ পাশের চ্যাট: উপরে লুকানোর button */
  full: boolean;
  /** Page-এ (পুরো screen না) desktop-এ লুকানো যায় — ভিডিও চলার সময় (D-201) */
  hideable?: boolean;
  /** পুরো screen-এ menu-কে ওই element-এর ভেতরে রাখতে হয়, নইলে দেখা যায় না */
  portalContainer: HTMLElement | null;
  onHide: () => void;
}) {
  const [messages, setMessages] = useState<ChatMessage[]>(initialMessages);
  const [draft, setDraft] = useState("");
  const [question, setQuestion] = useState(false);
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const [reported, setReported] = useState<string[]>([]);
  const [hint, setHint] = useState<string | null>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const lastSentRef = useRef(Number.NEGATIVE_INFINITY);
  const nextIdRef = useRef(1);
  const focusInputRef = useRef(false);

  // পরে ঢুকলেও আগের মেসেজ দেখা যায়, শুরুতে একদম নিচে (সবচেয়ে নতুন)
  useEffect(() => {
    const list = listRef.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, []);

  const { chatMaxLength: max, chatGapSeconds: gap } = liveClassConfig;
  const n = (value: number) => formatNumber(value, locale);
  const writable = mode === "open";

  const send = (event: FormEvent) => {
    event.preventDefault();
    const text = draft.trim();
    if (!text) return;
    const now = currentTime();
    if (now - lastSentRef.current < gap * 1000) {
      setHint(fillTemplate(labels.tooFast, { count: n(gap) }));
      return;
    }
    lastSentRef.current = now;
    const message: ChatMessage = {
      id: `me-${nextIdRef.current++}`,
      author: me.name,
      role: "me",
      text: maskPhones(text),
      question,
      replyTo: replyTo ?? undefined,
      pending: !connected,
    };
    // নতুন মেসেজ DOM-এ আসার পরেই নিচে নামানো যায়
    flushSync(() => {
      setMessages((list) => [...list, message]);
      setDraft("");
      setQuestion(false); // একবার পাঠালে নিজে থেকে বন্ধ (LC-B08)
      setReplyTo(null);
      setHint(null);
    });
    const list = listRef.current;
    if (list) list.scrollTop = list.scrollHeight;
  };

  const counter =
    draft.length >= max - 50 ? fillTemplate(labels.counter, { count: n(draft.length), max: n(max) }) : null;

  return (
    <section aria-label={labels.title} className="flex min-h-0 flex-1 flex-col bg-background">
      <div className="flex min-h-12 shrink-0 items-center justify-between gap-2 border-b px-4">
        <h2 className="text-base font-bold">{labels.title}</h2>
        {(full || hideable) && (
          <button
            type="button"
            onClick={onHide}
            aria-label={labels.hide}
            className={cn(
              "-mr-2 grid size-11 place-items-center rounded-full hover:bg-muted",
              !full && "max-lg:hidden",
              focusRing
            )}
          >
            <XIcon aria-hidden="true" className="size-5" />
          </button>
        )}
      </div>

      {mode === "notStarted" || mode === "closedUntil" ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-1.5 px-6 py-10 text-center">
          <MessageSquareIcon aria-hidden="true" className="mb-1 size-6 text-muted-foreground" />
          <p className="font-bold">{mode === "notStarted" ? labels.notStarted : labels.closedUntil}</p>
          <p className="text-sm text-muted-foreground">
            {mode === "notStarted" ? labels.notStartedText : labels.closedUntilText}
          </p>
        </div>
      ) : (
        <>
          {!connected ? (
            <p className="flex shrink-0 items-center gap-2 border-b bg-muted px-4 py-2.5 text-sm" role="status">
              <WifiOffIcon aria-hidden="true" className="size-4 shrink-0" />
              {labels.offline}
            </p>
          ) : (
            pinned && (
              <p className="flex shrink-0 items-start gap-2 border-b bg-muted px-4 py-2.5 text-sm">
                <PinIcon aria-label={labels.pinnedLabel} className="mt-0.5 size-4 shrink-0" />
                <span>
                  <b>{labels.pinned}</b> {pinned}
                </span>
              </p>
            )
          )}

          <ul
            ref={listRef}
            aria-label={labels.messages}
            className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto px-2 py-3 [&>li:first-child]:mt-auto"
          >
            {messages.map((message) => {
              const mine = message.role === "me";
              const teacher = message.role === "teacher";
              const isReported = reported.includes(message.id);
              const name = mine ? labels.you : message.author;
              return (
                <li key={message.id}>
                  <DropdownMenu.Root modal={false}>
                    <DropdownMenu.Trigger
                      className={cn(
                        "flex w-full items-start gap-2.5 rounded-lg p-1.5 text-left transition-colors hover:bg-muted/60 data-[state=open]:bg-muted/60 motion-reduce:transition-none",
                        focusRing
                      )}
                    >
                      {mine ? (
                        <UserAvatar userId={me.userId} name={me.name} className="mt-0.5 size-8 text-xs" />
                      ) : (
                        <span
                          aria-hidden="true"
                          className={cn(
                            "mt-0.5 grid size-8 shrink-0 place-items-center rounded-full text-xs font-semibold",
                            teacher ? "bg-primary text-primary-foreground" : "bg-muted"
                          )}
                        >
                          {message.author.charAt(0)}
                        </span>
                      )}
                      <span
                        className={cn(
                          "min-w-0 flex-1",
                          teacher && "rounded-[10px] bg-secondary px-3 py-2",
                          mine && "rounded-[10px] border px-3 py-2"
                        )}
                      >
                        <span className="flex flex-wrap items-center gap-1.5 text-[13px] text-muted-foreground">
                          {name}
                          {teacher && (
                            <span className="rounded-md bg-primary px-1.5 text-[11px] leading-[18px] font-semibold text-primary-foreground">
                              {labels.teacher}
                            </span>
                          )}
                          {message.question && (
                            <span className="rounded-md border border-foreground/40 px-1.5 text-[11px] leading-4 font-semibold text-foreground">
                              {labels.question}
                            </span>
                          )}
                        </span>
                        <span className="block text-[15px] leading-6 break-words">
                          {message.replyTo && <b>@{message.replyTo} </b>}
                          {message.text}
                        </span>
                        {message.pending && !connected && (
                          <span className="block text-xs text-muted-foreground">{labels.pending}</span>
                        )}
                      </span>
                    </DropdownMenu.Trigger>
                    <DropdownMenu.Portal container={portalContainer}>
                      <DropdownMenu.Content
                        align="start"
                        sideOffset={4}
                        collisionPadding={8}
                        onCloseAutoFocus={(event) => {
                          if (!focusInputRef.current) return;
                          focusInputRef.current = false;
                          event.preventDefault();
                          inputRef.current?.focus();
                        }}
                        className="z-[60] min-w-44 rounded-[10px] border bg-popover p-1 text-popover-foreground shadow-lg"
                      >
                        {mine ? (
                          <DropdownMenu.Item
                            onSelect={() => {
                              setMessages((list) => list.filter((item) => item.id !== message.id));
                              setHint(labels.deleted);
                            }}
                            className="flex min-h-11 cursor-pointer items-center rounded-md px-3 text-sm font-semibold text-destructive outline-none data-highlighted:bg-muted"
                          >
                            {labels.delete}
                          </DropdownMenu.Item>
                        ) : (
                          <>
                            {writable && (
                              <DropdownMenu.Item
                                onSelect={() => {
                                  setReplyTo(message.author);
                                  focusInputRef.current = true;
                                }}
                                className="flex min-h-11 cursor-pointer items-center rounded-md px-3 text-sm font-semibold outline-none data-highlighted:bg-muted"
                              >
                                {labels.reply}
                              </DropdownMenu.Item>
                            )}
                            <DropdownMenu.Item
                              disabled={isReported}
                              onSelect={() => {
                                setReported((list) => [...list, message.id]);
                                setHint(labels.reportDone);
                              }}
                              className="flex min-h-11 cursor-pointer items-center rounded-md px-3 text-sm font-semibold outline-none data-disabled:cursor-default data-disabled:text-muted-foreground data-highlighted:bg-muted"
                            >
                              {isReported ? labels.reported : labels.report}
                            </DropdownMenu.Item>
                          </>
                        )}
                      </DropdownMenu.Content>
                    </DropdownMenu.Portal>
                  </DropdownMenu.Root>
                </li>
              );
            })}
          </ul>

          <div className="shrink-0 border-t px-3 pt-3 pb-[calc(12px+env(safe-area-inset-bottom))]">
            {writable ? (
              <>
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    aria-pressed={question}
                    onClick={() => setQuestion((on) => !on)}
                    className={cn(
                      "inline-flex min-h-9 items-center gap-1 rounded-full border px-3 text-sm font-semibold transition-colors motion-reduce:transition-none",
                      question ? "border-primary bg-primary text-primary-foreground" : "hover:border-primary hover:text-primary",
                      focusRing
                    )}
                  >
                    {question && <CheckIcon aria-hidden="true" className="size-4" />}
                    {labels.askTeacher}
                  </button>
                  {replyTo && (
                    <span className="inline-flex min-h-9 items-center gap-1 rounded-full bg-secondary pl-3 text-sm text-secondary-foreground">
                      {fillTemplate(labels.replyingTo, { name: replyTo })}
                      <button
                        type="button"
                        onClick={() => setReplyTo(null)}
                        aria-label={labels.cancelReply}
                        className={cn("grid size-9 place-items-center rounded-full", focusRing)}
                      >
                        <XIcon aria-hidden="true" className="size-4" />
                      </button>
                    </span>
                  )}
                </div>
                <form onSubmit={send} className="flex items-center gap-2">
                  <input
                    ref={inputRef}
                    value={draft}
                    onChange={(event) => {
                      setDraft(event.target.value);
                      setHint(null);
                    }}
                    maxLength={max}
                    placeholder={labels.placeholder}
                    aria-label={labels.placeholder}
                    enterKeyHint="send"
                    autoComplete="off"
                    className="h-11 min-w-0 flex-1 rounded-full border bg-background px-4 text-[15px] outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/30"
                  />
                  <button
                    type="submit"
                    aria-label={labels.send}
                    disabled={!draft.trim()}
                    className={cn(
                      "grid size-11 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground transition-opacity disabled:opacity-50 motion-reduce:transition-none",
                      focusRing
                    )}
                  >
                    <SendIcon aria-hidden="true" className="size-5" />
                  </button>
                </form>
                <p role="status" className="mt-1 flex justify-between gap-2 px-1 text-xs text-muted-foreground empty:hidden">
                  {hint && <span>{hint}</span>}
                  {counter && <span className="ml-auto tabular-nums">{counter}</span>}
                </p>
              </>
            ) : (
              <p role="status" className="py-2 text-center text-sm">
                <b>{labels.teacherClosed}</b> {labels.teacherClosedText}
                {hint && <span className="mt-1 block text-xs text-muted-foreground">{hint}</span>}
              </p>
            )}
          </div>
        </>
      )}
    </section>
  );
}
