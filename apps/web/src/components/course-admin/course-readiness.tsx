"use client";

import { CheckIcon, CircleIcon } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import type { Locale } from "@/i18n/config";
import { formatPrice } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Editor } from "./editor-context";
import { useEditor } from "./editor-context";

/** প্রকাশের জন্য কী আছে আর কী নেই, শেষ লেখা ধরে (জমা হওয়া পর্যন্ত অপেক্ষা না করে) */
export function readinessOf({ state, view }: Editor) {
  const lectures = state.outline.subjects.flatMap(({ chapters }) => chapters.flatMap((chapter) => chapter.lectures));
  const { content, listing } = view.parts;
  const has = {
    image: listing.imageFileId !== null,
    description: content.description !== null,
    price: listing.priceTaka !== null,
  };
  return {
    has,
    isReady: has.image && has.description && has.price,
    lectureCount: lectures.length,
    noVideo: lectures.filter(({ parts }) => parts.length === 0).length,
    noFree: !lectures.some(({ isFree }) => isFree),
    // শুধু তারিখ ধরে খোলা কোর্সে
    noDate: state.outline.layout === 3 ? lectures.filter(({ opensAt }) => !opensAt).length : 0,
  };
}

/** দামের লেখা: "ফ্রি", "৳ ২,৫০০" বা "ঠিক হয়নি" */
export function usePriceText() {
  const t = useTranslations("CourseAdmin");
  const locale = useLocale() as Locale;
  return (price: number | null) => (price === null ? t("noPrice") : price === 0 ? t("free") : formatPrice(price, locale));
}

export function ReadinessList({ withLectures }: { withLectures: boolean }) {
  const t = useTranslations("CourseAdmin.checks");
  const priceText = usePriceText();
  const editor = useEditor();
  const { has, lectureCount } = readinessOf(editor);
  const items = [
    { key: "image", done: has.image, text: t(has.image ? "imageOk" : "imageNo") },
    { key: "description", done: has.description, text: t(has.description ? "descriptionOk" : "descriptionNo") },
    ...(withLectures
      ? [{ key: "lectures", done: lectureCount > 0, text: lectureCount > 0 ? t("lectures", { count: lectureCount }) : t("noLectures") }]
      : []),
    {
      key: "price",
      done: has.price,
      text: has.price ? t("priceOk", { price: priceText(editor.view.parts.listing.priceTaka) }) : t("priceNo"),
    },
  ];
  return (
    <ul className="flex flex-col text-[15px]">
      {items.map(({ key, done, text }) => (
        <li key={key} className="flex min-h-9 items-center gap-2.5">
          {done ? (
            <CheckIcon aria-hidden="true" className="size-[18px] shrink-0 text-success" />
          ) : (
            <CircleIcon aria-hidden="true" className="size-[18px] shrink-0 text-muted-foreground" />
          )}
          <span className={cn(!done && "font-semibold")}>{text}</span>
          <span className="sr-only">({t(done ? "done" : "todo")})</span>
        </li>
      ))}
    </ul>
  );
}
