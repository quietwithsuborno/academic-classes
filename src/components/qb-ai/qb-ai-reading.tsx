"use client";

import { useEffect, useRef, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CircleStopIcon, FilePlusIcon, ImagePlusIcon, PencilLineIcon, SkipForwardIcon } from "lucide-react";
import { filledButton, outlineButton } from "@/components/common/buttons";
import { showQbToast } from "@/components/question-bank/qb-toast";
import { qbAiFixPage, qbAiStop } from "@/lib/mock-data/question-bank-ai-actions";
import type { QbAiUnreadPage } from "@/lib/types";
import { fillText, toDigits } from "./qb-ai-text";

/**
 * AI পড়ার সময় পাতা নিজে থেকে হালনাগাদ (mock: ২ সেকেন্ড পরপর server থেকে আবার; backend এলে socket-এর বার্তায়)।
 * কিছু আঁকে না।
 */
export function QbAiPoll({ every = 2000 }: { every?: number }) {
  const router = useRouter();
  useEffect(() => {
    const timer = setInterval(() => router.refresh(), every);
    return () => clearInterval(timer);
  }, [router, every]);
  return null;
}

/** Q06-Reading-এর শিরোনামের ডানের বোতাম: থামান, আরেকটি কাজ দিন, যেগুলো তৈরি দেখুন */
export function QbAiReadingActions({
  jobId,
  canStop,
  hasMade,
  hrefs,
  labels,
}: {
  jobId: string;
  canStop: boolean;
  hasMade: boolean;
  hrefs: { another: string; studio: string };
  labels: { stop: string; another: string; seeMade: string; stopped: string; failed: string };
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <div className="flex flex-wrap gap-2">
      {canStop && (
        <button
          type="button"
          disabled={pending}
          className={outlineButton}
          onClick={() =>
            startTransition(async () => {
              const result = await qbAiStop(jobId);
              showQbToast(result.ok ? labels.stopped : labels.failed);
              if (result.ok) router.refresh();
            })
          }
        >
          <CircleStopIcon aria-hidden="true" className="size-[18px]" />
          {labels.stop}
        </button>
      )}
      <Link href={hrefs.another} className={outlineButton}>
        <FilePlusIcon aria-hidden="true" className="size-[18px]" />
        {labels.another}
      </Link>
      {hasMade && (
        <Link href={hrefs.studio} className={filledButton}>
          {labels.seeMade}
        </Link>
      )}
    </div>
  );
}

export type QbAiUnreadLabels = {
  blurryTitle: string;
  blurryBody: string;
  noneTitle: string;
  noneBody: string;
  newImage: string;
  write: string;
  skip: string;
  fixed: string;
  skipped: string;
  listLabel: string;
};

// Q06-Unread: পড়া যায়নি এমন পাতা, পাশাপাশি card (বড় screen-এ এক সারিতে দুটো)।
// "নতুন ছবি দিন" = ছবি বাছা (mock: বাছলেই পাতা আবার পড়া হয়ে যায়), "হাতে লিখুন" = Q-03, "পাতাটা বাদ দিন"।
export function QbAiUnread({
  jobId,
  pages,
  writeHref,
  labels: l,
  failed,
  digits,
}: {
  jobId: string;
  pages: QbAiUnreadPage[];
  writeHref: string;
  labels: QbAiUnreadLabels;
  failed: string;
  digits: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const fileInput = useRef<HTMLInputElement>(null);
  const forPage = useRef<number | null>(null);

  const act = (page: number, action: "fix" | "skip") =>
    startTransition(async () => {
      const result = await qbAiFixPage(jobId, page, action);
      if (!result.ok) {
        showQbToast(failed);
        return;
      }
      showQbToast(fillText(action === "fix" ? l.fixed : l.skipped, { n: toDigits(page, digits) }));
      router.refresh();
    });

  return (
    <>
      <input
        ref={fileInput}
        type="file"
        accept="image/*"
        hidden
        onChange={(event) => {
          const page = forPage.current;
          if (event.target.files?.[0] && page !== null) act(page, "fix");
          event.target.value = "";
        }}
      />
      <ul aria-label={l.listLabel} className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {pages.map((page) => {
          const blurry = page.reason === "blurry";
          return (
            <li key={page.page} className="flex flex-col gap-3 rounded-[10px] border bg-card px-4 py-4 md:px-5">
              <h2 className="text-lg font-bold">{fillText(blurry ? l.blurryTitle : l.noneTitle, { n: toDigits(page.page, digits) })}</h2>
              <p className="text-[15px] text-muted-foreground">{blurry ? l.blurryBody : l.noneBody}</p>
              <div className="mt-auto flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={pending}
                  className={filledButton}
                  onClick={() => {
                    forPage.current = page.page;
                    fileInput.current?.click();
                  }}
                >
                  <ImagePlusIcon aria-hidden="true" className="size-[18px]" />
                  {l.newImage}
                </button>
                <Link href={writeHref} className={outlineButton}>
                  <PencilLineIcon aria-hidden="true" className="size-[18px]" />
                  {l.write}
                </Link>
                <button type="button" disabled={pending} className={outlineButton} onClick={() => act(page.page, "skip")}>
                  <SkipForwardIcon aria-hidden="true" className="size-[18px]" />
                  {l.skip}
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}
