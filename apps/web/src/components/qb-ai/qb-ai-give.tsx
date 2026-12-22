"use client";

import { useEffect, useId, useRef, useState, useTransition, type DragEvent, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangleIcon, FileTextIcon, ImageIcon, ImagePlusIcon, PencilLineIcon, ScanLineIcon, SheetIcon, SmartphoneIcon, SparklesIcon, XIcon } from "lucide-react";
import { filledButton, focusRing, outlineButton } from "@/components/common/buttons";
import { QbSelect, QbTick, qbInputClass } from "@/components/qb-papers/qb-paper-fields";
import { showQbToast } from "@/components/question-bank/qb-toast";
import type { Locale } from "@/i18n/config";
import { formatPercent } from "@/lib/format";
import { qbAiStart } from "@/lib/mock-data/question-bank-ai-actions";
import { qbAiPercent, qbAiPercentShown, qbParseNumber } from "@/lib/qb-ai";
import type { QbAiSource, QbCatalog } from "@/lib/types";
import { cn } from "@/lib/utils";
import { fillText, toDigits } from "./qb-ai-text";

export type QbAiGiveLabels = {
  methodsLabel: string;
  methods: Record<QbAiSource, string>;
  excel: string;
  write: string;
  start: string;
  startImages: string;
  startPages: string;
  starting: string;
  drop: string;
  dropHint: string;
  choose: string;
  imagesLabel: string;
  imageN: string;
  removeImage: string;
  tooMany: string;
  notImage: string;
  pdfPick: string;
  pdfPickHint: string;
  notPdf: string;
  pagesTotal: string;
  pagesUnknown: string;
  otherFile: string;
  rangeLabel: string;
  from: string;
  to: string;
  solutionPages: string;
  solutionPh: string;
  rangeHint: string;
  rangeError: string;
  rangeMax: string;
  readBefore: string;
  skipRead: string;
  and: string;
  qr: string;
  scanTitle: string;
  scanSteps: string[];
  fromPhone: string;
  phoneOn: string;
  phoneWait: string;
  pageN: string;
  removePage: string;
  known: { title: string; hint: string; class: string; subject: string; chapter: string; topic: string; auto: string };
  when: { title: string; relaxed: string; relaxedHint: string; now: string; nowHint: string };
  cost: { title: string; pages: string; pagesValue: string; need: string; needValue: string; left: string; usage: string };
  limit: { title: string; body: string };
};

type Picture = { id: number; url: string; name: string };
const MAX_PAGES = 500;

/** PDF-এর পাতা গোনা (package ছাড়া): ফাইলের ভেতরে `/Type /Page` কয়বার আছে। না পেলে null ("বোঝা যায়নি") */
async function countPdfPages(file: File): Promise<number | null> {
  try {
    const text = new TextDecoder("latin1").decode(await file.arrayBuffer());
    const count = text.match(/\/Type\s*\/Page(?![a-zA-Z])/g)?.length ?? 0;
    return count > 0 ? count : null;
  } catch {
    return null;
  }
}

/** পাতার তালিকা ছোট করে: [51, 52, 53, 60] → "৫১–৫৩ ও ৬০" */
function pageList(pages: number[], digits: string, and: string): string {
  const parts: string[] = [];
  let start = pages[0];
  let previous = pages[0];
  for (const page of [...pages.slice(1), Number.NaN]) {
    if (page === previous + 1) {
      previous = page;
      continue;
    }
    parts.push(start === previous ? toDigits(start, digits) : `${toDigits(start, digits)}–${toDigits(previous, digits)}`);
    start = page;
    previous = page;
  }
  return parts.length > 1 ? `${parts.slice(0, -1).join(", ")}${and}${parts[parts.length - 1]}` : parts[0];
}

// Q-06 পাতা দেওয়া (wireframe Q06-Give / PDF-Empty / Give-PDF / Give-Scan / Limit, spec §৮.১)।
// - উপরে চার কোণা তিন বোতাম (কীভাবে দেবেন), পাশে "Excel থেকে" আর "হাতে লিখুন"; ডানে "AI দিয়ে পড়ান (৩টি ছবি)"।
// - ছবি: পাতার যেকোনো জায়গায় Ctrl+V বা টেনে ছাড়া (ছবির object URL, server-এ যায় না — mock)।
// - PDF: বাছলে নাম আর পাতার সংখ্যা (ফাইল থেকে গোনা), এক সারিতে তিন ঘর; এই ফাইলের আগে পড়া পাতা থাকলে বাদ দেওয়ার টিক।
// - স্ক্যান: QR আর তিন ধাপ; mock-এ কয়েক সেকেন্ড পরপর "ফোন থেকে" নমুনা পাতা আসে (backend-এ socket দিয়ে আসল ছবি)।
// - কখন লাগবে আর সীমার কতটা (শুধু PDF-এ, ছবি অল্প); সীমায় না কুলালে উপরে সতর্কতা, বোতাম বন্ধ।
export function QbAiGive({
  labels: l,
  catalog,
  initialSource,
  remainingPercent,
  resetsOn,
  readPages,
  hrefs,
  settings,
  locale,
  digits,
  heading,
  steps,
}: {
  labels: QbAiGiveLabels;
  catalog: QbCatalog;
  initialSource: QbAiSource;
  /** এ মাসে সীমার কত % বাকি */
  remainingPercent: number;
  /** "১ জানুয়ারি" */
  resetsOn: string;
  /** কোন ফাইলের কোন পাতা আগে পড়া হয়েছে */
  readPages: Record<string, number[]>;
  hrefs: { excel: string; write: string; usage: string | null; job: string };
  settings: { showKnown: boolean; showUrgency: boolean; showEstimate: boolean; showScan: boolean; maxImages: number };
  locale: Locale;
  digits: string;
  heading: ReactNode;
  steps: ReactNode;
}) {
  const router = useRouter();
  const id = useId();
  const [source, setSource] = useState<QbAiSource>(initialSource === "scan" && !settings.showScan ? "images" : initialSource);
  const [pictures, setPictures] = useState<Picture[]>([]);
  const [scanPages, setScanPages] = useState<Picture[]>([]);
  const [pdf, setPdf] = useState<{ name: string; pages: number | null } | null>(null);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [solutionPages, setSolutionPages] = useState("");
  const [skipRead, setSkipRead] = useState(true);
  const [urgent, setUrgent] = useState(false);
  const [known, setKnown] = useState({ classId: "", subjectId: "", chapterId: "", topicId: "" });
  const [pending, startTransition] = useTransition();
  const imageInput = useRef<HTMLInputElement>(null);
  const pdfInput = useRef<HTMLInputElement>(null);
  const urls = useRef<string[]>([]);
  const nextPicture = useRef(1);

  const n = (value: number) => toDigits(value, digits);

  // ছবির object URL পাতা ছাড়ার সময় ছেড়ে দেওয়া
  useEffect(() => {
    const list = urls.current;
    return () => list.forEach((url) => URL.revokeObjectURL(url));
  }, []);

  const addPictures = (files: File[]) => {
    const images = files.filter((file) => file.type.startsWith("image/"));
    if (images.length < files.length) showQbToast(l.notImage);
    if (images.length === 0) return;
    const room = settings.maxImages - pictures.length;
    if (images.length > room) showQbToast(fillText(l.tooMany, { n: n(settings.maxImages) }));
    const added = images.slice(0, Math.max(0, room)).map((file) => {
      const url = URL.createObjectURL(file);
      urls.current.push(url);
      return { id: nextPicture.current++, url, name: file.name };
    });
    setPictures((list) => [...list, ...added]);
  };

  // ছবির ভাগে পাতার যেকোনো জায়গায় Ctrl+V (লেখার ঘরে পেস্ট বাদে)
  useEffect(() => {
    if (source !== "images") return;
    const onPaste = (event: ClipboardEvent) => {
      const files = Array.from(event.clipboardData?.files ?? []);
      if (files.length === 0) return;
      event.preventDefault();
      addPictures(files);
    };
    document.addEventListener("paste", onPaste);
    return () => document.removeEventListener("paste", onPaste);
  });

  // Mock: ফোন থেকে পাতা আসা (স্ক্যানের ভাগ খোলা থাকলে ৪ সেকেন্ড পরপর, তিনটা পর্যন্ত)
  useEffect(() => {
    if (source !== "scan") return;
    const timer = setInterval(() => {
      const page = { id: nextPicture.current++, url: "", name: "" };
      setScanPages((list) => (list.length >= 3 ? list : [...list, page]));
    }, 4000);
    return () => clearInterval(timer);
  }, [source]);

  const pickPdf = async (file: File | undefined) => {
    if (!file) return;
    if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
      showQbToast(l.notPdf);
      return;
    }
    const pages = await countPdfPages(file);
    setPdf({ name: file.name, pages });
    setFrom("");
    setTo("");
  };

  // ---------- পাতার হিসাব ----------
  const fromPage = qbParseNumber(from);
  const toPage = qbParseNumber(to);
  const maxPage = pdf?.pages ?? 5000;
  const rangeTyped = from.trim() !== "" && to.trim() !== "";
  const rangeOk = fromPage !== null && toPage !== null && fromPage >= 1 && toPage >= fromPage && toPage <= maxPage;
  const tooLong = rangeOk && toPage - fromPage + 1 > MAX_PAGES;
  const before = pdf && rangeOk ? (readPages[pdf.name] ?? []).filter((page) => page >= fromPage && page <= toPage).sort((a, b) => a - b) : [];
  const pdfPages = rangeOk && !tooLong ? toPage - fromPage + 1 - (skipRead ? before.length : 0) : 0;
  const pages = source === "images" ? pictures.length : source === "scan" ? scanPages.length : pdfPages;
  const isUrgent = source === "pdf" && settings.showUrgency && urgent;
  const percent = qbAiPercent(pages, isUrgent);
  const overLimit = pages > 0 && percent > remainingPercent;
  const ready = pages > 0 && !overLimit && !pending;
  const startText =
    pages === 0 ? l.start : source === "images" ? fillText(l.startImages, { n: n(pages) }) : fillText(l.startPages, { n: n(pages) });

  const start = () => {
    if (!ready) return;
    startTransition(async () => {
      const result = await qbAiStart({
        source,
        fileName: pdf?.name,
        from: fromPage,
        to: toPage,
        pages,
        urgent: isUrgent,
        skipRead,
        solutionPages,
        known: known.chapterId ? known : null,
      });
      if (!result.ok) {
        showQbToast(result.reason === "limit" ? l.limit.title : l.rangeError);
        return;
      }
      router.push(`${hrefs.job}${result.id}`);
    });
  };

  // ---------- জানা শ্রেণি-বিষয় ----------
  const subjects = catalog.subjects.filter((subject) => subject.classId === known.classId);
  const chapters = subjects.find((subject) => subject.id === known.subjectId)?.chapters ?? [];
  const topics = chapters.find((chapter) => chapter.id === known.chapterId)?.topics ?? [];
  const auto = { value: "", label: l.known.auto };

  const methodIcon = { images: ImageIcon, pdf: FileTextIcon, scan: SmartphoneIcon } as const;
  const methods = (["images", "pdf", "scan"] as const).filter((method) => method !== "scan" || settings.showScan);

  const tile = (picture: Picture, index: number, kind: "image" | "page") => (
    <li key={picture.id} className="relative">
      <span
        role="img"
        aria-label={fillText(kind === "image" ? l.imageN : l.pageN, { n: n(index + 1) })}
        className="flex aspect-[3/4] w-[88px] items-end justify-center overflow-hidden rounded-[10px] border bg-muted bg-cover bg-center pb-1 text-xs font-semibold"
        style={picture.url ? { backgroundImage: `url(${picture.url})` } : undefined}
      >
        <span className="rounded-full bg-background/90 px-2 py-0.5">{fillText(kind === "image" ? l.imageN : l.pageN, { n: n(index + 1) })}</span>
      </span>
      <button
        type="button"
        aria-label={fillText(kind === "image" ? l.removeImage : l.removePage, { n: n(index + 1) })}
        onClick={() => (kind === "image" ? setPictures : setScanPages)((list) => list.filter((item) => item.id !== picture.id))}
        className={cn("absolute -top-2 -right-2 flex size-8 items-center justify-center rounded-full border bg-background shadow-sm hover:bg-muted", focusRing)}
      >
        <XIcon aria-hidden="true" className="size-4" />
      </button>
    </li>
  );

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">{heading}</div>
        <button type="button" onClick={start} disabled={!ready} className={cn(filledButton, "max-sm:w-full")}>
          <SparklesIcon aria-hidden="true" className="size-[18px]" />
          {pending ? l.starting : startText}
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div role="group" aria-label={l.methodsLabel} className="grid flex-[1_1_420px] grid-cols-3 gap-2">
          {methods.map((method) => {
            const Icon = methodIcon[method];
            const on = source === method;
            return (
              <button
                key={method}
                type="button"
                aria-pressed={on}
                onClick={() => setSource(method)}
                className={cn(
                  "flex min-h-12 items-center justify-center gap-2 rounded-[10px] border px-3 text-[15px] font-semibold transition-colors motion-reduce:transition-none",
                  on ? "border-primary bg-primary/6 text-primary" : "bg-card hover:border-primary",
                  focusRing
                )}
              >
                <Icon aria-hidden="true" className="size-[18px] shrink-0" />
                <span className="min-w-0">{l.methods[method]}</span>
              </button>
            );
          })}
        </div>
        <div className="flex gap-2">
          <Link href={hrefs.excel} className={outlineButton}>
            <SheetIcon aria-hidden="true" className="size-[18px]" />
            {l.excel}
          </Link>
          <Link href={hrefs.write} className={outlineButton}>
            <PencilLineIcon aria-hidden="true" className="size-[18px]" />
            {l.write}
          </Link>
        </div>
      </div>

      {steps}

      {overLimit && (
        <div role="alert" className="flex items-start gap-3 rounded-[10px] border border-destructive/50 bg-destructive/6 px-4 py-3.5">
          <AlertTriangleIcon aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-destructive" />
          <div className="flex flex-col gap-1">
            <p className="font-bold">{l.limit.title}</p>
            <p className="text-[15px]">{fillText(l.limit.body, { date: resetsOn })}</p>
            <div className="mt-1 flex flex-wrap gap-2">
              <Link href={hrefs.write} className={outlineButton}>
                {l.write}
              </Link>
              <Link href={hrefs.excel} className={outlineButton}>
                {l.excel}
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* ---------- ছবি ---------- */}
      {source === "images" && (
        <section aria-label={l.methods.images} className="flex flex-col gap-3">
          <DropZone
            title={l.drop}
            hint={l.dropHint}
            icon={<ImagePlusIcon aria-hidden="true" className="size-6" />}
            onPick={() => imageInput.current?.click()}
            onFiles={addPictures}
          />
          <input
            ref={imageInput}
            type="file"
            accept="image/*"
            multiple
            hidden
            onChange={(event) => {
              addPictures(Array.from(event.target.files ?? []));
              event.target.value = "";
            }}
          />
          {pictures.length > 0 && (
            <ul aria-label={l.imagesLabel} className="flex flex-wrap gap-3 pt-2">
              {pictures.map((picture, index) => tile(picture, index, "image"))}
            </ul>
          )}
        </section>
      )}

      {/* ---------- PDF ---------- */}
      {source === "pdf" && (
        <section aria-label={l.methods.pdf} className="flex flex-col gap-3">
          <input ref={pdfInput} type="file" accept="application/pdf,.pdf" hidden onChange={(event) => void pickPdf(event.target.files?.[0])} />
          {!pdf ? (
            <DropZone
              title={l.pdfPick}
              hint={l.pdfPickHint}
              icon={<FileTextIcon aria-hidden="true" className="size-6" />}
              onPick={() => pdfInput.current?.click()}
              onFiles={(files) => void pickPdf(files[0])}
            />
          ) : (
            <div className="flex flex-col gap-4 rounded-[10px] border bg-card px-4 py-4 md:px-5">
              <div className="flex flex-wrap items-center gap-3">
                <span className="flex size-11 shrink-0 items-center justify-center rounded-[10px] bg-secondary text-primary">
                  <FileTextIcon aria-hidden="true" className="size-[22px]" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-bold">{pdf.name}</p>
                  <p className="text-sm text-muted-foreground">{pdf.pages ? fillText(l.pagesTotal, { n: n(pdf.pages) }) : l.pagesUnknown}</p>
                </div>
                <button type="button" onClick={() => pdfInput.current?.click()} className={outlineButton}>
                  {l.otherFile}
                </button>
              </div>
              <fieldset className="min-w-0">
                <legend className="sr-only">{l.rangeLabel}</legend>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  {[
                    { key: "from", label: l.from, value: from, set: setFrom, required: true, ph: "" },
                    { key: "to", label: l.to, value: to, set: setTo, required: true, ph: "" },
                    { key: "sol", label: l.solutionPages, value: solutionPages, set: setSolutionPages, required: false, ph: l.solutionPh },
                  ].map((field) => (
                    <label key={field.key} className="flex min-w-0 flex-col gap-1.5 text-sm font-semibold">
                      <span>
                        {field.label}
                        {field.required && <span className="text-destructive"> *</span>}
                      </span>
                      <input
                        value={field.value}
                        onChange={(event) => field.set(event.target.value)}
                        inputMode={field.key === "sol" ? "text" : "numeric"}
                        required={field.required}
                        placeholder={field.ph}
                        aria-invalid={field.required && rangeTyped && (!rangeOk || tooLong) ? true : undefined}
                        aria-describedby={`${id}-range`}
                        className={cn(qbInputClass, "font-normal", field.required && rangeTyped && (!rangeOk || tooLong) && "border-destructive")}
                      />
                    </label>
                  ))}
                </div>
              </fieldset>
              <p id={`${id}-range`} className={cn("text-[13px]", rangeTyped && (!rangeOk || tooLong) ? "text-destructive" : "text-muted-foreground")}>
                {rangeTyped && !rangeOk ? l.rangeError : tooLong ? fillText(l.rangeMax, { n: n(MAX_PAGES) }) : l.rangeHint}
              </p>
              {before.length > 0 && (
                <div className="flex flex-col gap-1 rounded-[10px] bg-muted/60 px-3.5 py-2.5 text-[15px]">
                  <p>{fillText(l.readBefore, { pages: pageList(before, digits, l.and) })}</p>
                  <QbTick checked={skipRead} onChange={setSkipRead}>
                    {l.skipRead}
                  </QbTick>
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* ---------- ফোনে স্ক্যান ---------- */}
      {source === "scan" && (
        <section aria-label={l.methods.scan} className="grid grid-cols-1 gap-4 rounded-[10px] border bg-card px-4 py-4 md:grid-cols-[auto_minmax(0,1fr)] md:px-5">
          <QrMock label={l.qr} />
          <div className="flex min-w-0 flex-col gap-3">
            <h2 className="text-lg font-bold">{l.scanTitle}</h2>
            <ol className="flex list-decimal flex-col gap-1 pl-5 text-[15px] marker:font-semibold">
              {l.scanSteps.map((text) => (
                <li key={text}>{text}</li>
              ))}
            </ol>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <h3 className="font-bold">{fillText(l.fromPhone, { n: n(scanPages.length) })}</h3>
              <span
                aria-live="polite"
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold",
                  scanPages.length > 0 ? "bg-success/12 text-success" : "bg-muted text-muted-foreground"
                )}
              >
                <ScanLineIcon aria-hidden="true" className="size-3.5" />
                {scanPages.length > 0 ? l.phoneOn : l.phoneWait}
              </span>
            </div>
            {scanPages.length > 0 && <ul className="flex flex-wrap gap-3 pt-2">{scanPages.map((page, index) => tile(page, index, "page"))}</ul>}
          </div>
        </section>
      )}

      {/* ---------- জানা থাকলে ---------- */}
      {settings.showKnown && (
        <section aria-labelledby={`${id}-known`} className="flex flex-col gap-3 rounded-[10px] border bg-card px-4 py-4 md:px-5">
          <div>
            <h2 id={`${id}-known`} className="font-bold">
              {l.known.title}
            </h2>
            <p className="text-sm text-muted-foreground">{l.known.hint}</p>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <QbSelect
              label={l.known.class}
              value={known.classId}
              onChange={(value) => setKnown({ classId: value, subjectId: "", chapterId: "", topicId: "" })}
              options={[auto, ...catalog.classes.map((item) => ({ value: item.id, label: item.name }))]}
            />
            <QbSelect
              label={l.known.subject}
              value={known.subjectId}
              onChange={(value) => setKnown((state) => ({ ...state, subjectId: value, chapterId: "", topicId: "" }))}
              options={[auto, ...subjects.map((item) => ({ value: item.id, label: item.name }))]}
            />
            <QbSelect
              label={l.known.chapter}
              value={known.chapterId}
              onChange={(value) => setKnown((state) => ({ ...state, chapterId: value, topicId: "" }))}
              options={[auto, ...chapters.map((item) => ({ value: item.id, label: item.name }))]}
            />
            <QbSelect
              label={l.known.topic}
              value={known.topicId}
              onChange={(value) => setKnown((state) => ({ ...state, topicId: value }))}
              options={[auto, ...topics.map((item) => ({ value: item.id, label: item.name }))]}
            />
          </div>
        </section>
      )}

      {source === "pdf" && pdf && (settings.showUrgency || settings.showEstimate) && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {settings.showUrgency && (
            <fieldset className="flex min-w-0 flex-col gap-2 rounded-[10px] border bg-card px-4 py-4 md:px-5">
              <legend className="float-left mb-1 font-bold">{l.when.title}</legend>
              {[
                { value: false, title: l.when.relaxed, hint: l.when.relaxedHint },
                { value: true, title: l.when.now, hint: l.when.nowHint },
              ].map((option) => (
                <label
                  key={String(option.value)}
                  className="flex min-h-11 cursor-pointer items-start gap-3 rounded-[10px] border px-3 py-2.5 has-checked:border-primary has-checked:bg-primary/4"
                >
                  <input
                    type="radio"
                    name={`${id}-when`}
                    checked={urgent === option.value}
                    onChange={() => setUrgent(option.value)}
                    className="mt-1 size-[18px] shrink-0 accent-primary"
                  />
                  <span className="flex flex-col">
                    <b>{option.title}</b>
                    <span className="text-sm text-muted-foreground">{option.hint}</span>
                  </span>
                </label>
              ))}
            </fieldset>
          )}
          {settings.showEstimate && (
            <section aria-labelledby={`${id}-cost`} className="flex flex-col gap-3 rounded-[10px] border bg-card px-4 py-4 md:px-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 id={`${id}-cost`} className="font-bold">
                  {l.cost.title}
                </h2>
                {hrefs.usage && (
                  <Link href={hrefs.usage} className={cn("inline-flex min-h-11 items-center text-sm font-semibold text-primary hover:underline", focusRing)}>
                    {l.cost.usage}
                  </Link>
                )}
              </div>
              <dl className="grid grid-cols-3 gap-3 text-[15px]">
                <div className="flex flex-col">
                  <dt className="text-[13px] font-semibold text-muted-foreground">{l.cost.pages}</dt>
                  <dd className="font-bold">{fillText(l.cost.pagesValue, { n: n(pages) })}</dd>
                </div>
                <div className="flex flex-col">
                  <dt className="text-[13px] font-semibold text-muted-foreground">{l.cost.need}</dt>
                  <dd className={cn("font-bold", overLimit && "text-destructive")}>
                    {fillText(l.cost.needValue, { p: formatPercent(qbAiPercentShown(percent), locale) })}
                  </dd>
                </div>
                <div className="flex flex-col">
                  <dt className="text-[13px] font-semibold text-muted-foreground">{l.cost.left}</dt>
                  <dd className="font-bold">{formatPercent(Math.floor(remainingPercent), locale)}</dd>
                </div>
              </dl>
            </section>
          )}
        </div>
      )}
    </div>
  );
}

/** টেনে ছাড়া বা চেপে ফাইল বাছার বড় ঘর */
function DropZone({ title, hint, icon, onPick, onFiles }: { title: string; hint: string; icon: ReactNode; onPick: () => void; onFiles: (files: File[]) => void }) {
  const [dragging, setDragging] = useState(false);
  return (
    <button
      type="button"
      onClick={onPick}
      onDragOver={(event) => {
        event.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(event: DragEvent<HTMLElement>) => {
        event.preventDefault();
        setDragging(false);
        onFiles(Array.from(event.dataTransfer.files));
      }}
      className={cn(
        "flex min-h-[180px] w-full flex-col items-center justify-center gap-2 rounded-[10px] border-2 border-dashed bg-card px-5 py-8 text-center transition-colors motion-reduce:transition-none",
        dragging ? "border-primary bg-primary/5" : "hover:border-primary",
        focusRing
      )}
    >
      <span className="flex size-12 items-center justify-center rounded-full bg-secondary text-primary">{icon}</span>
      <b className="text-[17px]">{title}</b>
      <span className="max-w-[560px] text-sm text-muted-foreground">{hint}</span>
    </button>
  );
}

/** QR code-এর ছবি (mock: সাজানো খোপ; backend এলে এই কাজের আসল link-এর QR) */
function QrMock({ label }: { label: string }) {
  const size = 21;
  const cells: { x: number; y: number }[] = [];
  const finder = (x: number, y: number) => (x < 7 && y < 7) || (x >= size - 7 && y < 7) || (x < 7 && y >= size - 7);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      if (finder(x, y)) continue;
      if ((x * 7 + y * 13 + x * y) % 5 < 2) cells.push({ x, y });
    }
  }
  const eye = (x: number, y: number) => (
    <g key={`${x}-${y}`}>
      <rect x={x} y={y} width="7" height="7" className="fill-foreground" />
      <rect x={x + 1} y={y + 1} width="5" height="5" className="fill-background" />
      <rect x={x + 2} y={y + 2} width="3" height="3" className="fill-foreground" />
    </g>
  );
  return (
    <svg role="img" aria-label={label} viewBox={`-1 -1 ${size + 2} ${size + 2}`} className="size-[168px] shrink-0 self-center rounded-[10px] border bg-background p-1.5 md:self-start">
      <rect x="-1" y="-1" width={size + 2} height={size + 2} className="fill-background" />
      {cells.map((cell) => (
        <rect key={`${cell.x}-${cell.y}`} x={cell.x} y={cell.y} width="1" height="1" className="fill-foreground" />
      ))}
      {eye(0, 0)}
      {eye(size - 7, 0)}
      {eye(0, size - 7)}
    </svg>
  );
}
