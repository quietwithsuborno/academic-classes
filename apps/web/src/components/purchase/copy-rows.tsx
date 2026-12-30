"use client";

import { useState } from "react";
import { CheckIcon, CopyIcon } from "lucide-react";
import { focusRing } from "@/components/common/buttons";
import { cn } from "@/lib/utils";

/** লেবেল, দেখানোর লেখা, কপি হওয়া লেখা */
export type CopyRow = { label: string; display: string; value: string };

/** "কপি" করার লাইন (PU-B08): নম্বর আর টাকা */
export function CopyRows({ rows, labels }: { rows: CopyRow[]; labels: { copy: string; copied: string } }) {
  const [copiedRow, setCopiedRow] = useState<string | null>(null);

  const copy = async (row: CopyRow) => {
    try {
      await navigator.clipboard.writeText(row.value);
      setCopiedRow(row.label);
      window.setTimeout(() => setCopiedRow((label) => (label === row.label ? null : label)), 2000);
    } catch {
      // Clipboard বন্ধ থাকলে লেখা দেখা যায়, নিজে লিখে নিতে পারে
    }
  };

  return (
    <>
      <ul className="mt-3 flex flex-col gap-2">
        {rows.map((row) => (
          <li key={row.label} className="flex items-center gap-3 rounded-lg bg-muted px-3 py-2">
            <span className="min-w-0 flex-1">
              <span className="block text-xs text-muted-foreground">{row.label}</span>
              <span className="text-lg font-bold tracking-wide">{row.display}</span>
            </span>
            <button
              type="button"
              onClick={() => copy(row)}
              className={cn(
                "inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border bg-card px-3 text-sm font-semibold hover:border-primary hover:text-primary",
                focusRing
              )}
            >
              {copiedRow === row.label ? (
                <CheckIcon aria-hidden="true" className="size-4" />
              ) : (
                <CopyIcon aria-hidden="true" className="size-4" />
              )}
              {copiedRow === row.label ? labels.copied : labels.copy}
              <span className="sr-only">: {row.label}</span>
            </button>
          </li>
        ))}
      </ul>
      <p aria-live="polite" className="sr-only">
        {copiedRow ? `${copiedRow} ${labels.copied}` : ""}
      </p>
    </>
  );
}
