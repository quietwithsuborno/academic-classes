"use client";

import { DownloadIcon } from "lucide-react";
import { filledButton } from "@/components/common/buttons";
import { cn } from "@/lib/utils";

// মার্কশিটের "PDF ডাউনলোড" (RS-B06): এখন browser-এর print — "Save as PDF" বেছে নিলে এক page-এর মার্কশিট
// (print-এ portal-এর বার/menu লুকানো, উপরে logo ও প্রতিষ্ঠানের নাম)। Backend এলে সাজানো PDF-এর link (D-150)।
export function PrintButton({ text, label }: { text: string; label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={() => window.print()}
      className={cn(filledButton, "w-full px-3 md:w-auto")}
    >
      <DownloadIcon aria-hidden="true" className="size-[18px]" />
      {text}
    </button>
  );
}
