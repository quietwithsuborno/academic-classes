import type { ReactNode } from "react";
import Link from "next/link";
import { ClipboardCheckIcon, FileTextIcon, ListChecksIcon, MonitorIcon, PenLineIcon } from "lucide-react";
import { focusRing } from "@/components/common/buttons";
import type { Locale } from "@/i18n/config";
import { cn } from "@/lib/utils";
import { FilePreview, type PreviewFile, type PreviewLabels } from "./file-preview";

export type LectureFileItem = {
  key: string;
  icon: "slides" | "classNote" | "handNote" | "practice" | "homework";
  label: string;
  /** ডানের ছোট বিবরণ; admin বন্ধ রাখলে null (D-204) */
  meta: string | null;
} & (
  | { href: string; preview: null }
  /** PDF: page না বদলে সামনেই preview (L-4) */
  | { href: null; preview: PreviewFile }
);

const icons: Record<LectureFileItem["icon"], ReactNode> = {
  slides: <MonitorIcon aria-hidden="true" className="size-[18px]" />,
  classNote: <FileTextIcon aria-hidden="true" className="size-[18px]" />,
  handNote: <PenLineIcon aria-hidden="true" className="size-[18px]" />,
  practice: <ClipboardCheckIcon aria-hidden="true" className="size-[18px]" />,
  homework: <ListChecksIcon aria-hidden="true" className="size-[18px]" />,
};

const row = cn(
  "flex min-h-[52px] items-center gap-3 rounded-[10px] border-[1.5px] border-primary bg-card py-1.5 pr-4 pl-2 transition-colors hover:bg-accent",
  focusRing
);

/**
 * "অধ্যায়সমূহ"-এর নিচের পাঁচ button (spec: লেকচারের ৫টা বাটন): বাঁয়ে icon, নাম, ডানে ছোট বিবরণ, সব সমান চওড়া।
 * Mobile-এর "নোট ও পরীক্ষা" tab-এ একই জিনিস বড় সারিতে, বিবরণ নামের নিচে।
 */
export function LectureFiles({
  items,
  label,
  previewLabels,
  locale,
}: {
  items: LectureFileItem[];
  label: string;
  previewLabels: PreviewLabels;
  locale: Locale;
}) {
  return (
    <nav aria-label={label}>
      <ul className="flex flex-col gap-2.5">
        {items.map((item) => {
          const body = (
            <>
              <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-accent text-primary">
                {icons[item.icon]}
              </span>
              <span className="flex min-w-0 flex-1 flex-col lg:flex-row lg:items-center lg:gap-3">
                <span className="text-[15px] font-semibold lg:flex-1 lg:truncate">{item.label}</span>
                {item.meta && <span className="text-[13px] text-muted-foreground lg:shrink-0">{item.meta}</span>}
              </span>
            </>
          );
          return (
            <li key={item.key}>
              {item.preview ? (
                <FilePreview
                  file={item.preview}
                  labels={previewLabels}
                  locale={locale}
                  className={cn(row, "w-full cursor-pointer text-left")}
                >
                  {body}
                </FilePreview>
              ) : (
                <Link href={item.href} className={row}>
                  {body}
                </Link>
              )}
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
