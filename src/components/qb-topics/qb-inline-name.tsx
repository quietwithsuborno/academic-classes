"use client";

import { useId, useState, useTransition } from "react";
import { cn } from "@/lib/utils";

// Q-08-এর জায়গায় লেখার ঘর (wireframe Q08-Topics: "ভেক্টরের লব্ধি"-র সারি): নাম বদল আর নতুন অধ্যায়/টপিক যোগ।
// Enter = সেভ, Esc = বাতিল (spec §১০)। ঘর থেকে বেরিয়ে গেলে (blur) বদল থাকলে সেভ, না থাকলে বাতিল — হাতে লেখা হারায় না।
// ভুল হলে (খালি, একই নাম) ঘর খোলা থাকে, নিচে লাল লেখা।
export function QbInlineName({
  initial = "",
  label,
  hint,
  onSave,
  onCancel,
  className,
}: {
  initial?: string;
  /** ঘরের নাম (screen reader) */
  label: string;
  /** "Enter চাপলে সেভ, Esc চাপলে বাতিল" */
  hint: string;
  /** সেভ: ভুল হলে তার লেখা, ঠিক হলে null */
  onSave: (name: string) => Promise<string | null>;
  onCancel: () => void;
  className?: string;
}) {
  const [value, setValue] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const hintId = useId();

  const submit = () => {
    if (isPending) return;
    if (value.trim() === initial.trim() && initial) {
      onCancel();
      return;
    }
    startTransition(async () => {
      const problem = await onSave(value);
      if (problem) setError(problem);
    });
  };

  return (
    <div className={cn("flex min-w-0 flex-1 flex-col gap-1", className)}>
      <input
        // খোলার সাথে সাথেই লেখা যায় (দুবার চাপা বা "যোগ করুন"-এর পরে)
        autoFocus
        value={value}
        aria-label={label}
        aria-describedby={hintId}
        aria-invalid={error ? true : undefined}
        disabled={isPending}
        maxLength={120}
        onChange={(event) => {
          setValue(event.target.value);
          setError(null);
        }}
        onFocus={(event) => event.currentTarget.select()}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            submit();
          } else if (event.key === "Escape") {
            event.preventDefault();
            event.stopPropagation();
            onCancel();
          }
        }}
        onBlur={() => {
          if (!error && value.trim() && value.trim() !== initial.trim()) submit();
          else if (!error) onCancel();
        }}
        className="min-h-11 w-full min-w-0 rounded-[10px] border-2 border-primary bg-background px-3 text-[15px] outline-none aria-invalid:border-destructive disabled:opacity-60"
      />
      <p id={hintId} className={cn("text-[13px]", error ? "text-destructive" : "text-muted-foreground")} role={error ? "alert" : undefined}>
        {error ?? hint}
      </p>
    </div>
  );
}
