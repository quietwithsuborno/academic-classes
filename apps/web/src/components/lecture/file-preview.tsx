"use client";

import { memo, useEffect, useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { DownloadIcon, MinusIcon, PlusIcon, XIcon } from "lucide-react";
import { Dialog } from "radix-ui";
import { focusRing } from "@/components/common/buttons";
import { EBOOK_START_ZOOM_INDEX, EBOOK_ZOOM_STEPS } from "@/components/ebook/ebook-zoom";
import { formatNumber, formatPercent } from "@/lib/format";
import type { Locale } from "@/i18n/config";
import { cn } from "@/lib/utils";

export type PreviewFile = {
  /** "ক্লাস নোট" */
  name: string;
  /** "লেকচার ২ · লগারিদমের ধারণা" */
  lecture: string;
  pageCount: number;
  /** ক্লাসের slide আড়াআড়ি, নোট খাড়া */
  landscape: boolean;
  /** Admin ডাউনলোড বন্ধ রাখলে null */
  download: { href: string; fileName: string } | null;
};

export type PreviewLabels = {
  /** "পাতা" */
  page: string;
  pages: string;
  zoomOut: string;
  zoomIn: string;
  download: string;
  close: string;
  sampleNote: string;
};

const iconButton = cn(
  "flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors hover:bg-muted disabled:pointer-events-none disabled:opacity-40 motion-reduce:transition-none",
  focusRing
);

/**
 * লেকচারের PDF page না বদলে সামনেই দেখা (D-10 spec: Chrome-এ PDF খুললে যেমন)।
 * পাতা একটার নিচে একটা, উপরের বারে নাম, কোন পাতা, zoom, ডাউনলোড, বন্ধ। Site light হলেও এই অংশ গাঢ় (Chrome-এর মতো)।
 * Mock-এ নমুনা পাতা; backend এলে `SamplePages`-এর জায়গায় PDF-এর পাতা বসবে (P-13 ই-বুকের মতো, package তখন ঠিক হবে)।
 */
export function FilePreview({
  file,
  labels,
  locale,
  className,
  children,
}: {
  file: PreviewFile;
  labels: PreviewLabels;
  locale: Locale;
  className?: string;
  children: ReactNode;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  return (
    <Dialog.Root>
      <Dialog.Trigger className={className}>{children}</Dialog.Trigger>
      <Dialog.Portal>
        {/* দেখা যায় না, কিন্তু পেছনের page-এর scroll radix এটা দিয়েই আটকায় */}
        <Dialog.Overlay className="fixed inset-0 z-[70] bg-black" />
        <Dialog.Content
          aria-describedby={undefined}
          // শুরুতেই পাতার অংশে focus, তাই ↓ / PageDown সাথে সাথে কাজ করে
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            scrollRef.current?.focus();
          }}
          className="dark fixed inset-0 z-[70] flex flex-col bg-background text-foreground outline-none [color-scheme:dark] data-[state=open]:animate-in data-[state=open]:fade-in-0 motion-reduce:animate-none!"
        >
          <Viewer file={file} labels={labels} locale={locale} scrollRef={scrollRef} />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function Viewer({
  file,
  labels,
  locale,
  scrollRef,
}: {
  file: PreviewFile;
  labels: PreviewLabels;
  locale: Locale;
  scrollRef: React.RefObject<HTMLDivElement | null>;
}) {
  const [page, setPage] = useState(1);
  const [zoomIndex, setZoomIndex] = useState(EBOOK_START_ZOOM_INDEX);
  const zoom = EBOOK_ZOOM_STEPS[zoomIndex];

  // কোন পাতা দেখা হচ্ছে: যেটার সবচেয়ে বেশি অংশ চোখে পড়ে (scroll listener না, D-39)
  useEffect(() => {
    const root = scrollRef.current;
    if (!root) return;
    const visible = new Map<number, { height: number; whole: boolean }>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          visible.set(Number((entry.target as HTMLElement).dataset.page), {
            height: entry.intersectionRect.height,
            whole: entry.intersectionRatio > 0.99,
          });
        }
        let best = 1;
        for (const [number, { height }] of visible) {
          const top = visible.get(best)?.height ?? 0;
          if (height > top + 1 || (Math.abs(height - top) <= 1 && number < best)) best = number;
        }
        // ছোট zoom-এ কয়েকটা পাতা একসাথে পুরো দেখা যায়; একদম শেষে গেলে শেষ পাতাই গোনা
        if (visible.get(file.pageCount)?.whole && !visible.get(1)?.whole) best = file.pageCount;
        setPage(best);
      },
      { root, threshold: Array.from({ length: 21 }, (_, index) => index / 20) }
    );
    for (const element of root.querySelectorAll("[data-page]")) observer.observe(element);
    return () => observer.disconnect();
  }, [scrollRef, file.pageCount]);

  // Zoom বদলালেও একই জায়গা চোখের সামনে থাকে
  function changeZoom(next: number) {
    const root = scrollRef.current;
    const ratio = root ? (root.scrollTop + root.clientHeight / 2) / root.scrollHeight : 0;
    const atTop = !root || root.scrollTop === 0;
    flushSync(() => setZoomIndex(next));
    if (!root) return;
    root.scrollTop = atTop ? 0 : ratio * root.scrollHeight - root.clientHeight / 2;
    root.scrollLeft = (root.scrollWidth - root.clientWidth) / 2;
  }

  return (
    <>
      <div className="flex flex-wrap items-center gap-x-2 border-b px-2 py-1 lg:min-h-14 lg:flex-nowrap lg:px-4">
        <Dialog.Title className="flex min-w-0 flex-1 flex-col pl-2 leading-snug">
          <span className="truncate text-[15px] font-semibold">{file.name}</span>
          <span className="truncate text-[13px] font-normal text-muted-foreground">{file.lecture}</span>
        </Dialog.Title>

        {/* Phone/tablet-এ দ্বিতীয় সারি, desktop-এ মাঝখানে */}
        <div className="order-last flex w-full items-center justify-center gap-1 lg:order-none lg:w-auto">
          <p className="px-2 text-sm whitespace-nowrap tabular-nums">
            <span className="sr-only">{labels.page} </span>
            {formatNumber(page, locale)} / {formatNumber(file.pageCount, locale)}
          </p>
          <span aria-hidden="true" className="mx-1 h-5 w-px bg-border" />
          <button
            type="button"
            aria-label={labels.zoomOut}
            title={labels.zoomOut}
            disabled={zoomIndex === 0}
            onClick={() => changeZoom(zoomIndex - 1)}
            className={iconButton}
          >
            <MinusIcon aria-hidden="true" className="size-[18px]" />
          </button>
          <span aria-live="polite" className="min-w-12 text-center text-sm tabular-nums">
            {formatPercent(zoom, locale)}
          </span>
          <button
            type="button"
            aria-label={labels.zoomIn}
            title={labels.zoomIn}
            disabled={zoomIndex === EBOOK_ZOOM_STEPS.length - 1}
            onClick={() => changeZoom(zoomIndex + 1)}
            className={iconButton}
          >
            <PlusIcon aria-hidden="true" className="size-[18px]" />
          </button>
        </div>

        <div className="flex items-center justify-end lg:flex-1">
          {file.download && (
            <a
              href={file.download.href}
              download={file.download.fileName}
              aria-label={labels.download}
              title={labels.download}
              className={iconButton}
            >
              <DownloadIcon aria-hidden="true" className="size-5" />
            </a>
          )}
          <Dialog.Close aria-label={labels.close} title={labels.close} className={iconButton}>
            <XIcon aria-hidden="true" className="size-5" />
          </Dialog.Close>
        </div>
      </div>

      <div
        ref={scrollRef}
        role="region"
        aria-label={labels.pages}
        tabIndex={0}
        className="min-h-0 flex-1 overflow-auto overscroll-contain bg-muted p-3 outline-none lg:p-6"
      >
        <div
          className="@container mx-auto"
          style={{ width: `calc(min(100%, ${file.landscape ? 1040 : 816}px) * ${zoom / 100})` }}
        >
          <SamplePages count={file.pageCount} landscape={file.landscape} labels={labels} locale={locale} />
        </div>
      </div>
    </>
  );
}

// নমুনা পাতার লেখার লাইন (পাতা অনুযায়ী একটু আলাদা চওড়া, প্রতিবার একই)
const lines = [40, 33, 37, 17, 41, 35, 27, 39, 5, 37, 31, 23];

// Scroll-এ পাতার নম্বর বদলালে পাতাগুলো আবার আঁকা লাগে না
const SamplePages = memo(function SamplePages({
  count,
  landscape,
  labels,
  locale,
}: {
  count: number;
  landscape: boolean;
  labels: PreviewLabels;
  locale: Locale;
}) {
  return (
    // লেখার মাপ পাতার চওড়ার অনুপাতে (cqw), তাই phone বা ছোট zoom-এ পুরো পাতাটাই ছোট হয়, PDF-এর মতো
    <div className={cn("flex flex-col gap-3", landscape ? "text-[1.6cqw]" : "text-[2cqw]")}>
      {Array.from({ length: count }, (_, index) => index + 1).map((number) => (
        <article
          key={number}
          data-page={number}
          aria-label={`${labels.page} ${formatNumber(number, locale)}`}
          className={cn(
            "flex w-full flex-col overflow-hidden bg-white p-[6%] text-neutral-900 shadow-md",
            landscape ? "aspect-video" : "aspect-[595/842]"
          )}
        >
          <p className="text-[1.25em] font-bold">
            {labels.page} {formatNumber(number, locale)}
          </p>
          <div aria-hidden="true" className="mt-[4%] flex flex-col gap-[0.9em]">
            {lines.slice(0, landscape ? 5 : lines.length).map((width, index) => (
              <span
                key={index}
                className="h-[0.7em] rounded-full bg-neutral-200"
                style={{ width: `${((width + number * 7) % 45) + 55}%` }}
              />
            ))}
          </div>
          <p className="mt-auto text-[0.75em] text-neutral-500">{labels.sampleNote}</p>
        </article>
      ))}
    </div>
  );
});
