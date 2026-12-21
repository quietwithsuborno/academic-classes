"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangleIcon, Trash2Icon } from "lucide-react";
import { filledButton, outlineButton } from "@/components/common/buttons";
import { QbAiDialog } from "@/components/qb-ai/qb-ai-dialog";
import { fillText } from "@/components/qb-ai/qb-ai-text";
import { focusAfterQbAction } from "@/components/qb-questions/qb-delete";
import { showQbToast } from "@/components/question-bank/qb-toast";
import { qbDeleteChapter, qbDeleteTopic } from "@/lib/mock-data/question-bank-catalog-actions";
import { cn } from "@/lib/utils";
import { qbTopicError, type QbTopicText } from "./qb-topic-text";
import type { QbTopicView } from "./qb-topic-board";

// প্রশ্ন আছে এমন টপিক মোছা (wireframe Q08-Delete → Q08-Delete-Forever), একই dialog-এ দুই ধাপ:
// ১. প্রশ্নগুলো কোন টপিকে যাবে (select, বাধ্যতামূলক) → "প্রশ্ন সরিয়ে টপিক মুছুন"; বাঁয়ে আলাদা "পার্মানেন্টলি ডিলিট"।
// ২. পার্মানেন্টলি: কয়টা প্রশ্ন চিরতরে যাবে, কয়টা পরীক্ষায় ব্যবহার হয়েছে; "ফিরে যান" / "পার্মানেন্টলি ডিলিট" (বাড়তি টিক নেই, spec)।
// আগের পরীক্ষার নিজের কপি থাকে, তাই সেগুলোর প্রশ্ন আর ফল বদলায় না।

export type QbTopicTargetGroup = { chapterId: string; label: string; topics: { id: string; name: string }[] };

export function QbTopicRemove({
  kind = "topic",
  topic,
  targets,
  showUsed,
  text,
  onClose,
}: {
  /** অধ্যায় মোছা হলে "chapter": `topic`-এ অধ্যায়ের নাম আর মোট প্রশ্ন, `topicCount`-এ টপিকের সংখ্যা */
  kind?: "topic" | "chapter";
  topic: QbTopicView & { topicCount?: string };
  targets: QbTopicTargetGroup[];
  showUsed: boolean;
  text: QbTopicText;
  onClose: () => void;
}) {
  const router = useRouter();
  const [step, setStep] = useState<"move" | "forever">("move");
  const [target, setTarget] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const r = kind === "chapter" ? { ...text.remove, ...text.remove.chapter } : text.remove;
  const targetName = targets.flatMap((group) => group.topics).find((item) => item.id === target)?.name ?? "";

  const run = (how: { moveTo: string } | { forever: true }) => {
    if ("moveTo" in how && !how.moveTo) {
      setError(text.errors.target);
      return;
    }
    startTransition(async () => {
      const result = kind === "chapter" ? await qbDeleteChapter(topic.id, how) : await qbDeleteTopic(topic.id, how);
      const problem = qbTopicError(result, text);
      if (problem) {
        setError(problem);
        return;
      }
      onClose();
      focusAfterQbAction();
      showQbToast(
        "moveTo" in how
          ? fillText(text.toast.moved, { n: topic.countText, target: targetName, name: topic.name })
          : topic.count === 0
            ? fillText(text.toast.deleted, { name: topic.name })
            : fillText(text.toast.deletedForever, { name: topic.name, n: topic.countText })
      );
      router.refresh();
    });
  };

  // প্রশ্ন নেই এমন অধ্যায়: টপিকগুলোও যায়, তাই এক ধাপের নিশ্চিত করা (টপিকে এটা লাগে না, সরাসরি মোছে)
  if (kind === "chapter" && topic.count === 0) {
    return (
      <QbAiDialog open onClose={onClose} title={fillText(r.title, { name: topic.name })} description={fillText(text.remove.chapter.empty, { t: topic.topicCount ?? "" })} closeLabel={r.close}>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" onClick={onClose} disabled={isPending} className={outlineButton}>
            {r.keep}
          </button>
          <button type="button" onClick={() => run({ forever: true })} disabled={isPending} className={cn(filledButton, "bg-destructive hover:bg-destructive/90")}>
            <Trash2Icon aria-hidden="true" className="size-[18px]" />
            {isPending ? r.working : text.remove.chapter.deleteEmpty}
          </button>
        </div>
      </QbAiDialog>
    );
  }

  if (step === "forever") {
    return (
      <QbAiDialog open onClose={onClose} title={fillText(r.foreverTitle, { n: topic.countText })} closeLabel={r.close}>
        <div className="flex gap-3 rounded-[10px] border border-destructive/40 bg-destructive/8 p-4">
          <AlertTriangleIcon aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-destructive" />
          <div className="flex flex-col gap-1.5 text-[15px]">
            <p className="font-bold text-destructive">{r.warnTitle}</p>
            <p>{fillText(r.warnBody, { name: topic.name, n: topic.countText })}</p>
            {showUsed && topic.used > 0 && <p>{fillText(r.used, { u: topic.usedText })}</p>}
            <p className="text-muted-foreground">{r.past}</p>
          </div>
        </div>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" onClick={() => setStep("move")} disabled={isPending} className={outlineButton}>
            {r.back}
          </button>
          <button type="button" onClick={() => run({ forever: true })} disabled={isPending} className={cn(filledButton, "bg-destructive hover:bg-destructive/90")}>
            <Trash2Icon aria-hidden="true" className="size-[18px]" />
            {isPending ? r.working : r.forever}
          </button>
        </div>
      </QbAiDialog>
    );
  }

  return (
    <QbAiDialog open onClose={onClose} title={fillText(r.title, { name: topic.name })} description={fillText(r.body, { n: topic.countText })} closeLabel={r.close}>
      {targets.length > 0 ? (
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-semibold">
            {r.moveTo} <span aria-hidden="true" className="text-primary">*</span>
          </span>
          <select
            value={target}
            required
            aria-invalid={error ? true : undefined}
            onChange={(event) => {
              setTarget(event.target.value);
              setError(null);
            }}
            className="min-h-11 w-full rounded-[10px] border border-input bg-background px-3 text-[15px] outline-none focus-visible:border-primary focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary aria-invalid:border-destructive"
          >
            <option value="">{r.choose}</option>
            {targets.map((group) => (
              <optgroup key={group.label} label={group.label}>
                {group.topics.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
          <span className="text-[13px] text-muted-foreground">{r.moveHint}</span>
        </label>
      ) : (
        <p className="rounded-[10px] bg-muted/60 px-3.5 py-3 text-[15px]">{r.noTarget}</p>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => setStep("forever")} disabled={isPending} className={cn(outlineButton, "border-destructive/50 text-destructive hover:bg-destructive/8")}>
          {r.forever}
        </button>
        <span className="flex-1" />
        <button type="button" onClick={onClose} disabled={isPending} className={outlineButton}>
          {r.keep}
        </button>
        {targets.length > 0 && (
          <button type="button" onClick={() => run({ moveTo: target })} disabled={isPending} className={filledButton}>
            {isPending ? r.working : r.moveDelete}
          </button>
        )}
      </div>
    </QbAiDialog>
  );
}
