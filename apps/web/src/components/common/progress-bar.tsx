import { cn } from "@/lib/utils";

// অগ্রগতির দাগ (Dashboard-এর "চালিয়ে যাও", আমার কোর্স-এর card): ধূসর পথ, pink (বা `tone="success"`-এ সবুজ) ভরাট।
// role="progressbar" + মান, তাই screen reader শতাংশ পড়ে (wireframe D-02-এর মতো)। উচ্চতা `className`-এ।
export function ProgressBar({
  value,
  label,
  tone = "primary",
  className,
}: {
  value: number;
  label: string;
  tone?: "primary" | "success";
  className?: string;
}) {
  const percent = Math.min(100, Math.max(0, value));
  return (
    <span
      role="progressbar"
      aria-label={label}
      aria-valuenow={percent}
      aria-valuemin={0}
      aria-valuemax={100}
      className={cn("relative block h-2 overflow-hidden rounded-full", tone === "success" ? "bg-success/16" : "bg-foreground/10", className)}
    >
      <span className={cn("absolute inset-y-0 left-0 origin-left rounded-full motion-safe:animate-bar-grow", tone === "success" ? "bg-success" : "bg-primary")} style={{ width: `${percent}%` }} />
    </span>
  );
}
