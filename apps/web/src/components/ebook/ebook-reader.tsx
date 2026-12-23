"use client";

import { useRef, useState, useSyncExternalStore } from "react";
import { ChevronLeftIcon, ChevronRightIcon, DownloadIcon, MaximizeIcon, MinimizeIcon, MinusIcon, PlusIcon } from "lucide-react";
import { useLoginDialog } from "@/components/auth/login-dialog";
import { focusRing } from "@/components/purchase/purchase-parts";
import { cn } from "@/lib/utils";
import { EBOOK_START_ZOOM_INDEX, EBOOK_ZOOM_STEPS } from "./ebook-zoom";
import { FocusHeader } from "@/components/common/focus-header";


type Labels = {
  download: string;
  /** "পৃষ্ঠা ১ / ২৪" … প্রতিটা পৃষ্ঠার জন্য (server-এ তৈরি, বাংলা অঙ্ক) */
  pageOf: string[];
  /** "ই-বুকের পৃষ্ঠা ১" … */
  pageLabel: string[];
  /** EBOOK_ZOOM_STEPS-এর ক্রমে "১০০%" */
  zoom: string[];
  zoomLevel: string[];
  pageNav: string;
  prevPage: string;
  nextPage: string;
  zoomOut: string;
  zoomIn: string;
  fullscreen: string;
  exitFullscreen: string;
  sampleNote: string;
};

type Props = {
  totalPages: number;
  /** ডাউনলোড বন্ধ থাকলে null (button থাকে না) */
  downloadHref: string | null;
  downloadName: string;
  /** Visitor ডাউনলোড চাপলে login popup (spec "লগইন ছাড়া ডাউনলোড") */
  isVisitor: boolean;
  /** উপরের বার-এর লেখা (server-এ বানানো) */
  header: { title: string; subtitle: string; backHref: string; backLabel: string };
  labels: Labels;
};

function subscribeFullscreen(callback: () => void) {
  document.addEventListener("fullscreenchange", callback);
  return () => document.removeEventListener("fullscreenchange", callback);
}

// নমুনা পৃষ্ঠার লেখার লাইন (পৃষ্ঠা অনুযায়ী একটু আলাদা চওড়া, প্রতিবার একই)
const lineWidths = [96, 88, 92, 72, 95, 90, 82, 94, 60, 92, 86, 78];

// P-13 ই-বুক পড়া (wireframe 13–16): উপরে নাম আর ডাউনলোড, মাঝে পৃষ্ঠা, নিচে পৃষ্ঠা বদল, zoom (desktop) আর পুরো screen।
// Mock-এ পৃষ্ঠা আসল PDF না, নমুনা পৃষ্ঠা; backend এলে PDF-এর পৃষ্ঠা এখানে বসবে (journal-এ লেখা, package পরে ঠিক হবে)।
export function EbookReader({ totalPages, downloadHref, downloadName, isVisitor, header, labels }: Props) {
  const [page, setPage] = useState(1);
  const [zoomIndex, setZoomIndex] = useState(EBOOK_START_ZOOM_INDEX);
  const rootRef = useRef<HTMLDivElement>(null);
  const viewerRef = useRef<HTMLDivElement>(null);
  const openLogin = useLoginDialog();
  const isFullscreen = useSyncExternalStore(
    subscribeFullscreen,
    () => document.fullscreenElement !== null,
    () => false
  );
  const zoom = EBOOK_ZOOM_STEPS[zoomIndex];

  function goTo(next: number) {
    setPage(Math.min(totalPages, Math.max(1, next)));
    // নতুন পৃষ্ঠা উপর থেকে
    viewerRef.current?.scrollTo({ top: 0 });
  }

  function toggleFullscreen() {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void rootRef.current?.requestFullscreen?.();
  }

  const iconButton = cn(
    "flex size-11 shrink-0 items-center justify-center rounded-lg border bg-card transition-colors hover:border-primary hover:text-primary disabled:pointer-events-none disabled:opacity-40",
    focusRing
  );

  const download =
    downloadHref === null ? null : isVisitor ? (
      <>
        <button type="button" aria-haspopup="dialog" onClick={() => openLogin({ type: "stay" })} className={cn(iconButton, "lg:hidden")} aria-label={labels.download}>
          <DownloadIcon aria-hidden="true" className="size-5" />
        </button>
        <button
          type="button"
          aria-haspopup="dialog"
          onClick={() => openLogin({ type: "stay" })}
          className={cn(iconButton, "hidden w-auto gap-2 px-5 font-semibold lg:flex")}
        >
          <DownloadIcon aria-hidden="true" className="size-[18px]" />
          {labels.download}
        </button>
      </>
    ) : (
      <>
        <a href={downloadHref} download={downloadName} aria-label={labels.download} className={cn(iconButton, "lg:hidden")}>
          <DownloadIcon aria-hidden="true" className="size-5" />
        </a>
        <a href={downloadHref} download={downloadName} className={cn(iconButton, "hidden w-auto gap-2 px-5 font-semibold lg:flex")}>
          <DownloadIcon aria-hidden="true" className="size-[18px]" />
          {labels.download}
        </a>
      </>
    );

  return (
    <div ref={rootRef} className="flex h-dvh flex-col bg-background">
      <FocusHeader {...header} titleAs="h1">
        {download}
      </FocusHeader>

      {/* পৃষ্ঠা: zoom বাড়ালে পাশে-নিচে scroll */}
      <div ref={viewerRef} className="flex-1 overflow-auto bg-muted px-3 py-6 lg:py-8">
        <article
          aria-label={labels.pageLabel[page - 1]}
          style={{ width: `calc(min(100%, 620px) * ${zoom / 100})`, fontSize: `${zoom / 100}rem` }}
          className="mx-auto flex aspect-[595/842] flex-col bg-white p-[8%] text-neutral-900 shadow-[0_6px_20px_rgb(0_0_0/0.18)]"
        >
          <h2 className="text-[1.25em] font-bold">
            {labels.pageLabel[page - 1]}
          </h2>
          <div aria-hidden="true" className="mt-[5%] flex flex-col gap-[2.2%]">
            {lineWidths.map((width, index) => (
              <span
                key={index}
                className="h-[0.7em] rounded-full bg-neutral-200"
                style={{ width: `${((width + page * 7 + index * 3) % 45) + 55}%` }}
              />
            ))}
          </div>
          <p className="mt-auto text-[0.75em] text-neutral-500">
            {labels.sampleNote}
          </p>
        </article>
      </div>

      <div className="flex items-center justify-center gap-2 border-t px-3 py-2.5 lg:gap-3">
        <div role="group" aria-label={labels.pageNav} className="flex items-center gap-2">
          <button type="button" onClick={() => goTo(page - 1)} disabled={page === 1} aria-label={labels.prevPage} className={iconButton}>
            <ChevronLeftIcon aria-hidden="true" className="size-5" />
          </button>
          <p aria-live="polite" className="min-w-[104px] text-center font-semibold whitespace-nowrap">
            {labels.pageOf[page - 1]}
          </p>
          <button
            type="button"
            onClick={() => goTo(page + 1)}
            disabled={page === totalPages}
            aria-label={labels.nextPage}
            className={iconButton}
          >
            <ChevronRightIcon aria-hidden="true" className="size-5" />
          </button>
        </div>
        {/* Zoom শুধু desktop-এ (phone-এ আঙুলে বড়-ছোট) */}
        <div className="ml-6 hidden items-center gap-2 lg:flex">
          <button
            type="button"
            onClick={() => setZoomIndex(zoomIndex - 1)}
            disabled={zoomIndex === 0}
            aria-label={labels.zoomOut}
            className={iconButton}
          >
            <MinusIcon aria-hidden="true" className="size-4" />
          </button>
          <span aria-hidden="true" className="min-w-14 text-center">
            {labels.zoom[zoomIndex]}
          </span>
          <span aria-live="polite" className="sr-only">
            {labels.zoomLevel[zoomIndex]}
          </span>
          <button
            type="button"
            onClick={() => setZoomIndex(zoomIndex + 1)}
            disabled={zoomIndex === EBOOK_ZOOM_STEPS.length - 1}
            aria-label={labels.zoomIn}
            className={iconButton}
          >
            <PlusIcon aria-hidden="true" className="size-4" />
          </button>
        </div>
        <button
          type="button"
          onClick={toggleFullscreen}
          aria-pressed={isFullscreen}
          aria-label={isFullscreen ? labels.exitFullscreen : labels.fullscreen}
          className={cn(iconButton, "ml-4 lg:ml-2")}
        >
          {isFullscreen ? (
            <MinimizeIcon aria-hidden="true" className="size-[18px]" />
          ) : (
            <MaximizeIcon aria-hidden="true" className="size-[18px]" />
          )}
        </button>
      </div>
    </div>
  );
}
