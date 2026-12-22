"use client";

import { useEffect, useRef, useState, type ClipboardEvent } from "react";
import { ImageIcon, MicIcon, SendIcon, XIcon } from "lucide-react";
import { filledButton, focusRing, outlineButton } from "@/components/common/buttons";
import { NibirFace } from "@/components/question-bank/nibir-face";
import { closeNibir, sendToNibir, type NibirPin, type NibirProposal } from "@/components/question-bank/nibir-store";
import { cn } from "@/lib/utils";
import { QbRichView } from "./qb-rich-view";

// Q-03 লেখার ঘরে নিবিড় (Q3-6, wireframe Q03-Pin, spec §২.৪ / §৫)।
// - Toolbar-এর "নিবিড়" বোতাম (বা ভাসমান নিবিড়কে ঘরে বসানো) → ঘরের ঠিক নিচে কথার box: "নিবিড় · অপশন খ",
//   লিখে বা ছবি পেস্ট/বেছে বলা। ভাসমান panel খোলে না (pin-এর `inline`)।
// - নিবিড়ের উত্তরের সাথে বদলটা ঘরের ভেতরেই: পুরোনো লেখা কাটা, নতুনটা চিহ্নিত; "রাখুন (Tab)" / "আগেরটা (Esc)"।
// - মুখে বলা (wireframe Q06-Voice, Q-06-এ যোগ, Q-03-এও চলে): মাইক চাপলে "শুনছি…", "থামুন" চাপলে বলা কথা লেখার ঘরে
//   আসে, দেখে নিয়ে পাঠানো (সরাসরি যায় না, ভুল শোনা ঠিক করার সুযোগ)। Mock: নমুনা লেখা; backend এলে speech-to-text।
// Mock: নিবিড়ের বদল সত্যি AI না (`qbNibirMockEdit`); backend এলে উত্তর আর বদল দুটোই server থেকে।

export type QbNibirLabels = {
  button: string;
  /** বোতামের পড়ার নাম: "এই ঘরে নিবিড়কে ডাকুন" */
  call: string;
  name: string;
  close: string;
  input: string;
  placeholder: string;
  attach: string;
  /** "{name} বাদ দিন" */
  removeAttachment: string;
  pasteHint: string;
  send: string;
  thinking: string;
  empty: string;
  reply: string;
  change: string;
  old: string;
  next: string;
  keep: string;
  revert: string;
  kept: string;
  reverted: string;
  /** Mock: খালি ঘরে নিবিড়ের লেখা */
  sample: string;
  /** Mock: লেখা থাকলে শেষে যোগ */
  mockAdd: string;
  /** "{field}: এখানে বসান" */
  place: string;
  /** "{field}-এ বসানো নিবিড়: কথা খুলুন" */
  open: string;
  dropHere: string;
  /** মুখে বলা (না দিলে মাইক নেই) */
  voice?: { mic: string; listening: string; hint: string; stop: string; cancel: string; sample: string };
};

/** ঘরের id থেকে নিবিড়ের ঠিকানা (ভাসমান নিবিড় `data-nibir-target` দেখে চেনে) */
export const qbNibirTarget = (fieldId: string) => `qw:${fieldId}`;

const escapeHtml = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Mock বদল: খালি ঘরে নমুনা লেখা, না হলে শেষে ছোট যোগ (দেখানোর জন্য, আসলে AI) */
export function qbNibirMockEdit(old: string, labels: Pick<QbNibirLabels, "sample" | "mockAdd">, blank: boolean): string {
  return blank ? escapeHtml(labels.sample) : `${old} ${escapeHtml(labels.mockAdd)}`;
}

/** ঘরের নিচের কথার box */
export function QbNibirTalk({
  pin,
  labels,
  makeProposal,
  makeReply,
  onClose,
}: {
  pin: NibirPin;
  labels: QbNibirLabels;
  /** পাঠানোর সময় ঘরের এখনকার লেখা (আর যা বলা হলো) থেকে নিবিড়ের (mock) বদল; null = বদল নেই */
  makeProposal: (said: string) => NibirProposal | null;
  /** যা বলা হলো তার উত্তর (না দিলে `labels.reply`); `makeProposal`-এর পরে ডাকা হয় (Q-07: কোন প্রশ্নে বদলাল) */
  makeReply?: (said: string) => string;
  onClose: () => void;
}) {
  const [text, setText] = useState("");
  const [attachment, setAttachment] = useState<string | null>(null);
  const [listening, setListening] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const titleId = `${pin.targetId}-nibir`;

  // খুললেই লেখার ঘরে focus (DOM-এর কাজ, setState না)
  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const send = () => {
    if (pin.thinking || (!text.trim() && !attachment)) return;
    const proposal = makeProposal(text) ?? undefined;
    sendToNibir(pin.targetId, text, makeReply?.(text) ?? labels.reply, { attachment: attachment ?? undefined, proposal });
    setText("");
    setAttachment(null);
  };

  const onPaste = (event: ClipboardEvent<HTMLInputElement>) => {
    const image = Array.from(event.clipboardData.files).find((file) => file.type.startsWith("image/"));
    if (!image) return;
    event.preventDefault();
    setAttachment(image.name || "image.png");
  };

  return (
    <section
      aria-labelledby={titleId}
      onKeyDown={(event) => {
        // বদল দেখানো থাকলে Esc = "আগেরটা" (ঘরের নিজের handler); না থাকলে box বন্ধ
        if (event.key === "Escape" && !pin.proposal) {
          event.preventDefault();
          closeNibir();
          onClose();
        }
      }}
      className="border-t bg-muted/40 p-3"
    >
      <div className="flex items-center gap-2">
        <NibirFace className="size-7" />
        <h3 id={titleId} className="min-w-0 flex-1 truncate text-[15px] font-bold">
          {labels.name} <span className="font-normal text-muted-foreground">· {pin.label}</span>
        </h3>
        <button
          type="button"
          onClick={() => {
            closeNibir();
            onClose();
          }}
          aria-label={labels.close}
          className={cn("flex size-11 items-center justify-center rounded-lg hover:bg-background", focusRing)}
        >
          <XIcon aria-hidden="true" className="size-5" />
        </button>
      </div>

      <ol aria-live="polite" className="mt-1 flex flex-col gap-2 text-[15px]">
        {pin.messages.length === 0 && <li className="text-sm text-muted-foreground">{labels.empty}</li>}
        {pin.messages.map((message) => (
          <li
            key={message.id}
            className={cn(
              "flex max-w-[90%] flex-col gap-1 rounded-[10px] px-3 py-2",
              message.from === "me" ? "self-end bg-primary text-primary-foreground" : "self-start bg-background"
            )}
          >
            {message.attachment && (
              <span className="inline-flex items-center gap-1.5 text-sm font-semibold">
                <ImageIcon aria-hidden="true" className="size-4" />
                {message.attachment}
              </span>
            )}
            {message.text && <span>{message.text}</span>}
          </li>
        ))}
        {pin.thinking && <li className="self-start text-sm text-muted-foreground">{labels.thinking}</li>}
      </ol>

      <form
        onSubmit={(event) => {
          event.preventDefault();
          send();
        }}
        className="mt-2.5 flex flex-col gap-1.5"
      >
        {attachment && (
          <span className="inline-flex items-center gap-1 self-start rounded-full border bg-background py-0.5 pr-0.5 pl-2.5 text-sm">
            <ImageIcon aria-hidden="true" className="size-4 text-muted-foreground" />
            {attachment}
            <button
              type="button"
              onClick={() => setAttachment(null)}
              aria-label={labels.removeAttachment.replace("{name}", attachment)}
              className={cn("flex size-8 items-center justify-center rounded-full hover:bg-muted", focusRing)}
            >
              <XIcon aria-hidden="true" className="size-4" />
            </button>
          </span>
        )}
        {listening && labels.voice && (
          <div role="status" className="flex flex-wrap items-center gap-3 rounded-[10px] border border-primary/40 bg-background px-3 py-2">
            <span aria-hidden="true" className="flex h-6 items-end gap-0.5">
              {[0, 1, 2, 3, 4].map((bar) => (
                <span
                  key={bar}
                  className="qb-voice-bar h-full w-1 origin-bottom rounded-full bg-primary motion-reduce:animate-none"
                  style={{ animationDelay: `${bar * 0.12}s` }}
                />
              ))}
            </span>
            <span className="min-w-0 flex-1 text-sm">
              <b className="block">{labels.voice.listening}</b>
              <span className="text-muted-foreground">{labels.voice.hint}</span>
            </span>
            <button
              type="button"
              onClick={() => {
                setText((value) => (value.trim() ? `${value.trim()} ${labels.voice?.sample ?? ""}` : (labels.voice?.sample ?? "")));
                setListening(false);
                inputRef.current?.focus();
              }}
              className={cn(filledButton, "shrink-0")}
            >
              {labels.voice.stop}
            </button>
            <button
              type="button"
              onClick={() => {
                setListening(false);
                inputRef.current?.focus();
              }}
              className={cn(outlineButton, "shrink-0")}
            >
              {labels.voice.cancel}
            </button>
          </div>
        )}
        <div className="flex items-center gap-2">
          <input
            ref={inputRef}
            value={text}
            onChange={(event) => setText(event.target.value)}
            onPaste={onPaste}
            aria-label={labels.input}
            aria-describedby={`${titleId}-hint`}
            placeholder={labels.placeholder}
            className="min-h-11 min-w-0 flex-1 rounded-[10px] border border-input bg-background px-3 text-[15px] outline-none focus-visible:border-primary focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary"
          />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            aria-label={labels.attach}
            className={cn("flex size-11 shrink-0 items-center justify-center rounded-[10px] border bg-background hover:bg-accent", focusRing)}
          >
            <ImageIcon aria-hidden="true" className="size-[18px]" />
          </button>
          {labels.voice && (
            <button
              type="button"
              onClick={() => setListening(true)}
              aria-label={labels.voice.mic}
              aria-pressed={listening}
              className={cn(
                "flex size-11 shrink-0 items-center justify-center rounded-[10px] border bg-background hover:bg-accent",
                listening && "border-primary text-primary",
                focusRing
              )}
            >
              <MicIcon aria-hidden="true" className="size-[18px]" />
            </button>
          )}
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            hidden
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) setAttachment(file.name);
              event.target.value = "";
            }}
          />
          <button type="submit" disabled={pin.thinking || (!text.trim() && !attachment)} className={cn(filledButton, "shrink-0 px-3.5")}>
            <SendIcon aria-hidden="true" className="size-[18px]" />
            <span className="sr-only sm:not-sr-only">{labels.send}</span>
          </button>
        </div>
        <p id={`${titleId}-hint`} className="text-xs text-muted-foreground">
          {labels.pasteHint}
        </p>
      </form>
    </section>
  );
}

/** ঘরের ভেতরে নিবিড়ের বদল: পুরোনো কাটা, নতুনটা চিহ্নিত, নিচে রাখা/ফেরানো */
export function QbNibirChange({
  proposal,
  labels,
  fallback,
  onKeep,
  onRevert,
}: {
  proposal: NibirProposal;
  labels: QbNibirLabels;
  fallback: string;
  onKeep: () => void;
  onRevert: () => void;
}) {
  return (
    <div role="group" aria-label={labels.change} className="flex flex-col gap-2.5 px-3 py-2.5">
      <div className="flex flex-wrap items-start gap-x-3 gap-y-1.5 text-[15px] leading-relaxed">
        {proposal.old && (
          <del className="min-w-0 text-muted-foreground decoration-destructive decoration-2">
            <span className="sr-only">{labels.old}: </span>
            <QbRichView html={proposal.old} fallback={fallback} inline />
          </del>
        )}
        <ins className="min-w-0 rounded-md bg-success/12 px-1.5 no-underline">
          <span className="sr-only">{labels.next}: </span>
          <QbRichView html={proposal.next} fallback={fallback} inline />
        </ins>
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={onKeep} className={filledButton}>
          {labels.keep}
        </button>
        <button type="button" onClick={onRevert} className={outlineButton}>
          {labels.revert}
        </button>
      </div>
    </div>
  );
}
