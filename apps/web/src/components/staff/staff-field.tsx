import type { ReactNode } from "react";
import { qbInputClass } from "@/components/qb-papers/qb-paper-fields";
import { cn } from "@/lib/utils";

// Staff-এর form-এর একটা ঘর: নাম, লেখার জায়গা, নিচে ছোট কথা বা সমস্যা। সমস্যা থাকলে ছোট কথার জায়গায় সেটা।

type Shared = {
  label: string;
  value: string;
  onChange: (value: string) => void;
  hint?: ReactNode;
  error?: string | null;
  placeholder?: string;
  className?: string;
  lang?: string;
  autoFocus?: boolean;
  onBlur?: () => void;
};

function Frame({ label, hint, error, className, children }: Pick<Shared, "label" | "hint" | "error" | "className"> & { children: ReactNode }) {
  return (
    <label className={cn("flex min-w-0 flex-col gap-1.5 text-sm font-semibold", className)}>
      {label}
      {children}
      {error ? (
        <span className="font-medium text-destructive">{error}</span>
      ) : (
        hint && <span className="font-normal text-muted-foreground">{hint}</span>
      )}
    </label>
  );
}

const control = (error: Shared["error"]) => cn(qbInputClass, "font-normal", error && "border-destructive");

export function StaffTextField({ value, onChange, placeholder, lang, autoFocus, onBlur, inputMode, ...frame }: Shared & { inputMode?: "numeric" | "url" | "email" | "tel" }) {
  return (
    <Frame {...frame}>
      <input
        type="text"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onBlur={onBlur}
        placeholder={placeholder}
        lang={lang}
        autoFocus={autoFocus}
        inputMode={inputMode}
        autoComplete="off"
        aria-invalid={Boolean(frame.error)}
        className={control(frame.error)}
      />
    </Frame>
  );
}

export function StaffTextArea({ value, onChange, placeholder, lang, autoFocus, onBlur, rows = 4, ...frame }: Shared & { rows?: number }) {
  return (
    <Frame {...frame}>
      <textarea
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onBlur={onBlur}
        placeholder={placeholder}
        lang={lang}
        autoFocus={autoFocus}
        rows={rows}
        aria-invalid={Boolean(frame.error)}
        className={cn(control(frame.error), "field-sizing-content h-auto max-h-[60vh] min-h-[110px] resize-y py-2.5 leading-normal")}
      />
    </Frame>
  );
}
