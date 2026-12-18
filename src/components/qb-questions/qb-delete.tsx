"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { Dialog } from "radix-ui";
import { Trash2Icon } from "lucide-react";
import { filledButton, outlineButton } from "@/components/common/buttons";
import { showQbToast } from "@/components/question-bank/qb-toast";
import { defaultLocale, isLocale } from "@/i18n/config";
import { formatNumber } from "@/lib/format";
import { qbDeleteQuestions } from "@/lib/mock-data/question-bank-list-actions";
import { dropQbPicked } from "./qb-selection-store";

// মোছার dialog (Q2-4, wireframe Q02-Delete): এক প্রশ্নে "প্রশ্নটি মুছবেন?" + প্রশ্নের লেখা,
// একসাথে "৫টি প্রশ্ন মুছবেন?"। পরীক্ষায় ব্যবহার হয়ে থাকলে বলা হয় সেগুলো বদলাবে না (spec §৪)।
// মোছার পর focus page-এর শিরোনামে (`focusAfterQbAction`), কারণ যে button থেকে খোলা, সেটা আর থাকে না।

export function QbDeleteDialog({
  open,
  onOpenChange,
  ids,
  question,
  used,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  ids: string[];
  /** এক প্রশ্ন মুছলে তার লেখা (dialog-এ দেখায়) */
  question?: string;
  /** কয়টা পরীক্ষায় ব্যবহার (এক প্রশ্নে সংখ্যা; একসাথে হলে > 0 মানে "কিছু") */
  used: number;
}) {
  const t = useTranslations("QbList.delete");
  const rawLocale = useLocale();
  const locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [isPending, startTransition] = useTransition();
  const single = ids.length === 1;
  const n = (value: number) => formatNumber(value, locale);

  const confirm = () => {
    startTransition(async () => {
      const result = await qbDeleteQuestions(ids);
      if (!result.ok) {
        setError(t(`errors.${result.reason}`));
        return;
      }
      setDone(true);
      onOpenChange(false);
      focusAfterQbAction();
      dropQbPicked(ids);
      showQbToast(single ? t("doneOne") : t("doneMany", { count: result.count, countText: n(result.count) }));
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
          className="fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-32px)] w-[calc(100%-32px)] max-w-[560px] -translate-x-1/2 -translate-y-1/2 flex-col gap-4 overflow-y-auto rounded-2xl border bg-card p-5 text-card-foreground shadow-lg data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0 motion-reduce:animate-none! md:p-6"
        >
          <Dialog.Title className="text-lg font-bold">
            {single ? t("titleOne") : t("titleMany", { count: ids.length, countText: n(ids.length) })}
          </Dialog.Title>
          {single && question && <p className="rounded-[10px] bg-muted/60 px-3.5 py-3 text-[15px] font-semibold">{question}</p>}
          <Dialog.Description className="text-[15px] text-muted-foreground">
            {single ? t("bodyOne") : t("bodyMany")}{" "}
            {used > 0 && (single ? t("usedOne", { count: used, countText: n(used) }) : t("usedMany"))}
          </Dialog.Description>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <div className="flex flex-wrap justify-end gap-2">
            <Dialog.Close className={outlineButton}>{t("cancel")}</Dialog.Close>
            <button type="button" onClick={confirm} disabled={isPending} className={filledButton}>
              <Trash2Icon aria-hidden="true" className="size-[18px]" />
              {isPending ? t("deleting") : t("confirm")}
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/**
 * কাজ শেষে focus page-এর শিরোনামে। Dialog বন্ধ হওয়ার পর যে button থেকে খোলা, সেটা প্রায়ই আর থাকে না
 * (সারি মুছে গেছে, বা বাছাই খালি হয়ে বোতাম বন্ধ), তখন focus `body`-তে পড়ে keyboard-এর মানুষ হারিয়ে যান।
 */
export function focusAfterQbAction() {
  requestAnimationFrame(() => document.querySelector<HTMLElement>("[data-qb-focus-after]")?.focus());
}

/** খোলা সারির "মুছুন" */
export function QbDeleteButton({ id, question, used, label }: { id: string; question: string; used: number; label: string }) {
  const [open, setOpen] = useState(false);
  // প্রতিবার খোলায় নতুন dialog (আগের ভুলের লেখা মুছে); বন্ধে key বদলায় না, তাই বন্ধের animation আর focus ফেরানো চলে
  const [session, setSession] = useState(0);
  return (
    <>
      <button
        type="button"
        onClick={() => {
          setSession((value) => value + 1);
          setOpen(true);
        }}
        className={outlineButton}
      >
        <Trash2Icon aria-hidden="true" className="size-[18px]" />
        {label}
      </button>
      <QbDeleteDialog key={session} open={open} onOpenChange={setOpen} ids={[id]} question={question} used={used} />
    </>
  );
}
