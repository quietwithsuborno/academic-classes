"use client";

import { useState, useSyncExternalStore, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { Dialog } from "radix-ui";
import { FileStackIcon, FolderInputIcon, Trash2Icon, XIcon } from "lucide-react";
import { disabledButton, filledButton, focusRing, outlineButton } from "@/components/common/buttons";
import { showQbToast } from "@/components/question-bank/qb-toast";
import { routes } from "@/config/site";
import { defaultLocale, isLocale } from "@/i18n/config";
import { formatNumber } from "@/lib/format";
import { qbMoveQuestions } from "@/lib/mock-data/question-bank-list-actions";
import { cn } from "@/lib/utils";
import {
  clearQbPicked,
  getQbPicked,
  getServerQbPicked,
  setQbPickedMany,
  subscribeQbPicked,
  type QbPicked,
} from "./qb-selection-store";
import { QbDeleteDialog, focusAfterQbAction } from "./qb-delete";

export type QbTopicTree = Record<string, { name: string; chapters: { id: string; name: string; topics: { id: string; name: string }[] }[] }>;

// Q-02-এর একসাথের কাজের বার (Q2-3; wireframe Q02-List-এর "এই পাতার সব বাছুন" + "বাছাই করা দিয়ে প্রশ্নপত্র",
// spec §৪-এর "টপিক বদলান" আর "মুছুন"; মোছার dialog `qb-delete.tsx`-এ, এক প্রশ্নের সাথে একই)।
// সংখ্যা browser-এ বদলায়, তাই লেখা এখানে `useTranslations` দিয়ে (বাকি page-এর মতো server থেকে props-এ না)।
export function QbBulkBar({
  pageItems,
  canPaper,
  topics,
}: {
  /** এই পাতার প্রশ্ন ("এই পাতার সব বাছুন") */
  pageItems: ({ id: string } & QbPicked)[];
  /** প্রশ্নপত্র বানানোর permission */
  canPaper: boolean;
  /** টপিক বদলের তালিকা, বিষয় ধরে */
  topics: QbTopicTree;
}) {
  const t = useTranslations("QbList.bulk");
  const rawLocale = useLocale();
  const locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const picked = useSyncExternalStore(subscribeQbPicked, getQbPicked, getServerQbPicked);
  const [open, setOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  // প্রতিবার খোলায় নতুন dialog (key), বন্ধে না (qb-delete.tsx-এর QbDeleteButton-এর মতো)
  const [session, setSession] = useState(0);

  const count = picked.size;
  const onPage = pageItems.filter((item) => picked.has(item.id)).length;
  const all = pageItems.length > 0 && onPage === pageItems.length;
  const subjects = new Set([...picked.values()].map((item) => item.subjectId));
  const subjectId = subjects.size === 1 ? [...subjects][0] : null;
  const allEditable = [...picked.values()].every((item) => item.editable);
  // টপিক বদল কেন বন্ধ, বারের নিচে এক লাইনে (button disabled থাকলে কারণ না জানলে বিরক্তিকর)
  const moveBlock = count === 0 ? null : !subjectId ? t("mixedSubjects") : !allEditable ? t("notYours") : null;
  const canMove = count > 0 && !moveBlock && subjectId !== null && topics[subjectId] !== undefined;
  const canDelete = count > 0 && [...picked.values()].every((item) => item.deletable);
  const used = [...picked.values()].reduce((sum, item) => sum + item.used, 0);
  // বন্ধ থাকার কারণ এক লাইনে (টপিক আর মোছা দুটোরই হলে দুটো)
  const blocks = [moveBlock, count > 0 && !canDelete ? t("cantDelete") : null].filter(Boolean);

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <label className="flex min-h-11 cursor-pointer items-center gap-2.5 pr-1 text-[15px] font-semibold">
          <input
            type="checkbox"
            checked={all}
            ref={(element) => {
              if (element) element.indeterminate = onPage > 0 && !all;
            }}
            onChange={(event) => setQbPickedMany(pageItems, event.target.checked)}
            className="size-[18px] cursor-pointer accent-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          />
          {t("pickPage")}
        </label>
        <p className="text-sm text-muted-foreground" aria-live="polite">
          {count > 0 && t("count", { count, countText: formatNumber(count, locale) })}
        </p>
        {count > 0 && (
          <button
            type="button"
            onClick={clearQbPicked}
            className={cn("inline-flex min-h-11 items-center gap-1 rounded-[10px] px-2 text-sm font-semibold text-primary hover:underline", focusRing)}
          >
            <XIcon aria-hidden="true" className="size-4" />
            {t("clear")}
          </button>
        )}
        <span className="flex-1" />
        <div className="flex flex-wrap gap-2">
          {canPaper &&
            (count > 0 ? (
              <Link href={`${routes.qbPapers}?questions=${[...picked.keys()].join(",")}`} className={filledButton}>
                <FileStackIcon aria-hidden="true" className="size-[18px]" />
                {t("paper")}
              </Link>
            ) : (
              <span aria-disabled="true" className={disabledButton}>
                <FileStackIcon aria-hidden="true" className="size-[18px]" />
                {t("paper")}
              </span>
            ))}
          <button
            type="button"
            disabled={!canMove}
            onClick={() => {
              setSession((value) => value + 1);
              setOpen(true);
            }}
            className={canMove ? outlineButton : disabledButton}
          >
            <FolderInputIcon aria-hidden="true" className="size-[18px]" />
            {t("move")}
          </button>
          <button
            type="button"
            disabled={!canDelete}
            onClick={() => {
              setSession((value) => value + 1);
              setDeleting(true);
            }}
            className={canDelete ? outlineButton : disabledButton}
          >
            <Trash2Icon aria-hidden="true" className="size-[18px]" />
            {t("delete")}
          </button>
        </div>
      </div>
      {blocks.map((text) => (
        <p key={text} className="text-[13px] text-muted-foreground">
          {text}
        </p>
      ))}
      {canDelete && (
        <QbDeleteDialog key={`delete-${session}`} open={deleting} onOpenChange={setDeleting} ids={[...picked.keys()]} used={used} />
      )}
      {canMove && subjectId && (
        <QbMoveDialog
          key={`move-${session}`}
          open={open}
          onOpenChange={setOpen}
          ids={[...picked.keys()]}
          subject={topics[subjectId]}
          countText={t("count", { count, countText: formatNumber(count, locale) })}
          doneText={(n) => t("moved", { count: n, countText: formatNumber(n, locale) })}
        />
      )}
    </div>
  );
}

function QbMoveDialog({
  open,
  onOpenChange,
  ids,
  subject,
  countText,
  doneText,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  ids: string[];
  subject: QbTopicTree[string];
  countText: string;
  doneText: (count: number) => string;
}) {
  const t = useTranslations("QbList.bulk");
  const router = useRouter();
  const [topicId, setTopicId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [isPending, startTransition] = useTransition();

  const submit = () => {
    if (!topicId) {
      setError(t("pickTopic"));
      return;
    }
    startTransition(async () => {
      const result = await qbMoveQuestions(ids, topicId);
      if (!result.ok) {
        setError(t(`errors.${result.reason}`));
        return;
      }
      setDone(true);
      onOpenChange(false);
      focusAfterQbAction();
      clearQbPicked();
      showQbToast(doneText(result.count));
      router.refresh();
    });
  };

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-[rgb(40_40_40/0.45)] data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0 motion-reduce:animate-none!" />
        <Dialog.Content
          onCloseAutoFocus={(event) => {
            // সফল হলে focus শিরোনামে যায় (focusAfterQbAction); radix যেন আবার সরিয়ে না নেয়
            if (done) event.preventDefault();
          }}
          className="fixed top-1/2 left-1/2 z-50 flex w-[calc(100%-32px)] max-w-[440px] -translate-x-1/2 -translate-y-1/2 flex-col gap-4 rounded-2xl border bg-card p-5 text-card-foreground shadow-lg data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0 motion-reduce:animate-none!">
          <div>
            <Dialog.Title className="text-lg font-bold">{t("moveTitle")}</Dialog.Title>
            <Dialog.Description className="mt-1 text-sm text-muted-foreground">
              {countText} · {subject.name}
            </Dialog.Description>
          </div>
          <label className="flex flex-col gap-1.5">
            <span className="text-sm font-semibold">{t("newTopic")}</span>
            <select
              value={topicId}
              onChange={(event) => {
                setTopicId(event.target.value);
                setError(null);
              }}
              aria-invalid={error !== null}
              aria-describedby={error ? "qb-move-error" : undefined}
              className="min-h-11 w-full rounded-[10px] border border-input bg-background px-3 text-[15px] outline-none focus-visible:border-primary focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary aria-invalid:border-destructive"
            >
              <option value="">{t("choose")}</option>
              {subject.chapters.map((chapter) => (
                <optgroup key={chapter.id} label={chapter.name}>
                  {chapter.topics.map((topic) => (
                    <option key={topic.id} value={topic.id}>
                      {topic.name}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
            {error && (
              <span id="qb-move-error" role="alert" className="text-sm text-destructive">
                {error}
              </span>
            )}
          </label>
          <p className="text-[13px] text-muted-foreground">{t("moveNote")}</p>
          <div className="flex flex-wrap justify-end gap-2">
            <Dialog.Close className={outlineButton}>{t("cancel")}</Dialog.Close>
            <button type="button" onClick={submit} disabled={isPending} className={filledButton}>
              {isPending ? t("saving") : t("moveSubmit")}
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
